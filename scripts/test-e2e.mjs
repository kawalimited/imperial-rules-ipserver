import assert from 'node:assert/strict';
import net from 'node:net';
import { createAppServer } from '../server.mjs';
import { clearMinecraftStatusCache } from '../api/_lib/minecraft.js';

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

function createMockMinecraftSlpServer(responsePayload) {
  return net.createServer((socket) => {
    socket.once('data', () => {
      const jsonBuf = Buffer.from(JSON.stringify(responsePayload), 'utf8');
      const packetBody = Buffer.concat([
        encodeVarInt(0x00),
        encodeVarInt(jsonBuf.length),
        jsonBuf
      ]);
      const fullPacket = Buffer.concat([encodeVarInt(packetBody.length), packetBody]);
      socket.write(fullPacket);
      socket.end();
    });
  });
}

async function startAppServer() {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, base: `http://127.0.0.1:${addr.port}` };
}

const mockMc = createMockMinecraftSlpServer({
  version: { name: 'Paper 26.3', protocol: 769 },
  players: {
    max: 99,
    online: 2,
    sample: [
      { name: 'PlayerNickname1', id: '00000000-0000-0000-0000-000000000001' },
      { name: 'PlayerNickname2', id: '00000000-0000-0000-0000-000000000002' }
    ]
  },
  description: { text: 'Imperial Hardcore | Java Edition' }
});

await new Promise((resolve) => mockMc.listen(0, '127.0.0.1', resolve));
const mcPort = mockMc.address().port;

process.env.MINECRAFT_SERVER_IP = '127.0.0.1';
process.env.MINECRAFT_SERVER_PORT = String(mcPort);
process.env.MINECRAFT_STATUS_FALLBACK = 'false';

const { server, base } = await startAppServer();

try {
  // 1. Frontend page & all modular CSS/JS/assets load cleanly
  const homeRes = await fetch(`${base}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('Imperial Hardcore | Java Edition'));
  assert.ok(homeHtml.includes('Paper 1.20 – 26.3'));
  assert.ok(homeHtml.includes('Cara Bergabung ke Server'));
  assert.ok(homeHtml.includes('Player Online'));
  assert.ok(homeHtml.includes('pl_toggle'));
  assert.ok(homeHtml.includes('pl_panel'));
  assert.ok(homeHtml.includes('Copy IP Server'));
  assert.ok(!homeHtml.includes('Daftar &amp; Interview'));
  assert.ok(!homeHtml.includes('Cek Status Pendaftaran'));
  assert.ok(!homeHtml.includes('Panel Pengurus'));

  const staticAssets = [
    ['/css/variables.css', 'text/css'],
    ['/css/style.css', 'text/css'],
    ['/css/components.css', 'text/css'],
    ['/css/animations.css', 'text/css'],
    ['/css/responsive.css', 'text/css'],
    ['/js/main.js', 'application/javascript'],
    ['/js/config.js', 'application/javascript'],
    ['/js/utils.js', 'application/javascript'],
    ['/js/services/api.js', 'application/javascript'],
    ['/js/modules/navigation.js', 'application/javascript'],
    ['/js/modules/animations.js', 'application/javascript'],
    ['/js/modules/rules.js', 'application/javascript'],
    ['/js/modules/faq.js', 'application/javascript'],
    ['/assets/logos/imperial-hardcore-logo.jpg', 'image/jpeg']
  ];
  for (const [assetPath, expectedType] of staticAssets) {
    const r = await fetch(`${base}${assetPath}`);
    assert.equal(r.status, 200, `Expected 200 for ${assetPath}`);
    assert.ok(
      (r.headers.get('content-type') || '').includes(expectedType),
      `Expected ${expectedType} for ${assetPath}`
    );
  }

  // 2. Old private endpoints must not exist
  for (const oldPath of ['/api/register', '/api/status', '/api/admin/login', '/api/admin/submissions']) {
    const r = await fetch(`${base}${oldPath}`);
    assert.equal(r.status, 404, `Expected 404 for removed route ${oldPath}`);
  }

  // 3. /api/server-status returns real ONLINE player count (2 / 99) and nickname list
  clearMinecraftStatusCache();
  const onlineRes = await fetch(`${base}/api/server-status`);
  assert.equal(onlineRes.status, 200);
  const onlineJson = await onlineRes.json();
  assert.equal(onlineJson.ok, true);
  assert.equal(onlineJson.online, true);
  assert.equal(onlineJson.players.online, 2);
  assert.equal(onlineJson.players.max, 99);
  assert.deepEqual(onlineJson.players.list, ['PlayerNickname1', 'PlayerNickname2']);
  assert.equal(onlineJson.version, 'Paper 26.3');
  assert.equal(onlineJson.source, 'mc-slp');

  // 4. When MC server is offline, /api/server-status returns online: false and players: null (no stale nicknames, no HTTP 500)
  await new Promise((resolve) => mockMc.close(resolve));
  clearMinecraftStatusCache();
  const offlineRes = await fetch(`${base}/api/server-status`);
  assert.equal(offlineRes.status, 200);
  const offlineJson = await offlineRes.json();
  assert.equal(offlineJson.ok, true);
  assert.equal(offlineJson.online, false);
  assert.equal(offlineJson.players, null);

  console.log('ALL PUBLIC WEBSITE, VERSION RANGE & PLAYER LIST E2E TESTS PASSED!');
} finally {
  await new Promise((resolve) => server.close(resolve));
  if (mockMc.listening) {
    await new Promise((resolve) => mockMc.close(resolve));
  }
}
