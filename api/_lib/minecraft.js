import net from 'node:net';

const CACHE_TTL_MS = 20_000;
const TCP_TIMEOUT_MS = 3500;
const FALLBACK_TIMEOUT_MS = 4000;

const statusCache = new Map();

export function getMinecraftConfig() {
  const rawIp = (process.env.MINECRAFT_SERVER_IP || 'basic.raehost.com').trim();
  const [parsedHost, parsedPort] = rawIp.includes(':') ? rawIp.split(':') : [rawIp, ''];
  const host = parsedHost || 'basic.raehost.com';
  const portNum = Number.parseInt(process.env.MINECRAFT_SERVER_PORT || parsedPort || '19209', 10);
  const port = Number.isInteger(portNum) && portNum > 0 && portNum <= 65535 ? portNum : 19209;
  const version = (process.env.MINECRAFT_SERVER_VERSION || 'Paper 1.20 – 26.3').trim();

  return {
    host,
    port,
    address: port === 25565 ? host : `${host}:${port}`,
    version
  };
}

function cleanPlayerNames(rawList) {
  if (!Array.isArray(rawList)) return [];
  const names = [];
  for (const item of rawList) {
    const raw =
      typeof item === 'string'
        ? item
        : typeof item?.name_clean === 'string'
          ? item.name_clean
          : typeof item?.name === 'string'
            ? item.name
            : typeof item?.name_raw === 'string'
              ? item.name_raw
              : '';
    const cleaned = raw.replace(/§[0-9a-fk-or]/gi, '').trim();
    if (cleaned) names.push(cleaned);
  }
  return names;
}

function encodeVarInt(value) {
  const bytes = [];
  let v = value >>> 0;
  while (true) {
    if ((v & ~0x7f) === 0) {
      bytes.push(v);
      break;
    }
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return Buffer.from(bytes);
}

function readVarInt(buffer, offset = 0) {
  let numRead = 0;
  let result = 0;
  let byte = 0;

  do {
    if (offset + numRead >= buffer.length) return null;
    byte = buffer[offset + numRead];
    result |= (byte & 0x7f) << (7 * numRead);
    numRead += 1;
    if (numRead > 5) throw new Error('VarInt too big');
  } while ((byte & 0x80) !== 0);

  return { value: result, length: numRead };
}

function buildPacket(packetId, payload) {
  const idBuf = encodeVarInt(packetId);
  const data = Buffer.concat([idBuf, payload]);
  return Buffer.concat([encodeVarInt(data.length), data]);
}

export function pingJavaServerTcp(host, port, timeoutMs = TCP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    let chunks = Buffer.alloc(0);

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(data);
    };

    socket.setTimeout(timeoutMs);

    socket.on('timeout', () => finish(new Error('TCP ping timeout')));
    socket.on('error', (err) => finish(err));

    socket.on('connect', () => {
      try {
        const hostBuf = Buffer.from(host, 'utf8');
        const hostLenBuf = encodeVarInt(hostBuf.length);
        const portBuf = Buffer.allocUnsafe(2);
        portBuf.writeUInt16BE(port, 0);
        const nextStateBuf = encodeVarInt(1); // 1 = Status

        const handshakePayload = Buffer.concat([
          encodeVarInt(767), // Protocol version (modern MC Java SLP compatible)
          hostLenBuf,
          hostBuf,
          portBuf,
          nextStateBuf
        ]);

        const handshakePacket = buildPacket(0x00, handshakePayload);
        const statusRequestPacket = buildPacket(0x00, Buffer.alloc(0));

        socket.write(Buffer.concat([handshakePacket, statusRequestPacket]));
      } catch (err) {
        finish(err);
      }
    });

    socket.on('data', (chunk) => {
      chunks = Buffer.concat([chunks, chunk]);
      try {
        const packetLen = readVarInt(chunks, 0);
        if (!packetLen) return;
        const totalExpected = packetLen.length + packetLen.value;
        if (chunks.length < totalExpected) return;

        let offset = packetLen.length;
        const packetId = readVarInt(chunks, offset);
        if (!packetId || packetId.value !== 0x00) {
          return finish(new Error('Invalid SLP packet ID'));
        }
        offset += packetId.length;

        const strLen = readVarInt(chunks, offset);
        if (!strLen) return;
        offset += strLen.length;

        if (chunks.length < offset + strLen.value) return;
        const jsonStr = chunks.subarray(offset, offset + strLen.value).toString('utf8');
        const parsed = JSON.parse(jsonStr);

        const onlineCount = Number(parsed?.players?.online);
        const maxCount = Number(parsed?.players?.max);
        const playerList = cleanPlayerNames(parsed?.players?.sample);
        const versionName = typeof parsed?.version?.name === 'string' ? parsed.version.name.trim() : '';

        finish(null, {
          online: true,
          players:
            Number.isFinite(onlineCount) && Number.isFinite(maxCount)
              ? { online: onlineCount, max: maxCount, list: playerList }
              : null,
          version: versionName || null,
          source: 'mc-slp'
        });
      } catch (err) {
        finish(err);
      }
    });

    socket.connect(port, host);
  });
}

async function pingViaFallbackApi(host, port) {
  if (process.env.MINECRAFT_STATUS_FALLBACK === 'false') {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FALLBACK_TIMEOUT_MS);

  try {
    const url = `https://api.mcstatus.io/v2/status/java/${encodeURIComponent(host)}:${port}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.online !== 'boolean') return null;

    if (!data.online) {
      return {
        online: false,
        players: null,
        version: null,
        source: 'mcstatus-fallback'
      };
    }

    const onlineCount = Number(data?.players?.online);
    const maxCount = Number(data?.players?.max);
    const playerList = cleanPlayerNames(data?.players?.list);
    const versionName =
      typeof data?.version?.name_clean === 'string'
        ? data.version.name_clean.trim()
        : typeof data?.version?.name_raw === 'string'
          ? data.version.name_raw.trim()
          : '';

    return {
      online: true,
      players:
        Number.isFinite(onlineCount) && Number.isFinite(maxCount)
          ? { online: onlineCount, max: maxCount, list: playerList }
          : null,
      version: versionName || null,
      source: 'mcstatus-fallback'
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function queryMinecraftStatus({ bypassCache = false } = {}) {
  const cfg = getMinecraftConfig();
  const cacheKey = `${cfg.host}:${cfg.port}`;
  const now = Date.now();

  if (!bypassCache) {
    const cached = statusCache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      return cached.payload;
    }
  }

  let result = null;
  try {
    result = await pingJavaServerTcp(cfg.host, cfg.port);
  } catch {
    result = await pingViaFallbackApi(cfg.host, cfg.port);
  }

  const payload = {
    ok: true,
    online: Boolean(result?.online),
    ip: cfg.host,
    port: cfg.port,
    address: cfg.address,
    version: result?.version || cfg.version,
    players: result?.online && result?.players ? result.players : null,
    source: result?.source || 'mc-slp',
    checkedAt: new Date(now).toISOString()
  };

  statusCache.set(cacheKey, { timestamp: now, payload });
  return payload;
}

export function clearMinecraftStatusCache() {
  statusCache.clear();
}
