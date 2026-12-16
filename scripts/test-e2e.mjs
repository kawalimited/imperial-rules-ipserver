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

const samplePlayers = [
  'ZakaKerenBanget',
  'budi',
  'Alex',
  'Evelyn_2937',
  'Candra',
  'Jeje',
  'Anonymous Player',
  'Player10',
  'Player2',
  ...Array.from({ length: 16 }, (_, i) => `Member_${i + 1}`)
];

const mockMc = createMockMinecraftSlpServer({
  version: { name: 'Paper 26.3', protocol: 769 },
  players: {
    max: 99,
    online: samplePlayers.length,
    sample: samplePlayers.map((name, idx) => ({
      name,
      id: `00000000-0000-0000-0000-${String(idx + 1).padStart(12, '0')}`
    }))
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

  // 1b. Verify WhatsApp Community card is positioned ABOVE Discord card with exact links
  const waIdx = homeHtml.indexOf('WHATSAPP COMMUNITY');
  const dcIdx = homeHtml.indexOf('Discord Resmi Imperial Hardcore');
  assert.ok(waIdx !== -1, 'WhatsApp Community card should exist');
  assert.ok(dcIdx !== -1, 'Discord card should exist');
  assert.ok(waIdx < dcIdx, 'WhatsApp Community card must appear above Discord card');
  assert.ok(homeHtml.includes('https://chat.whatsapp.com/Cerg9pSk78M25Gxi8EqZso?s=cl&amp;p=a&amp;iam=2'));
  assert.ok(homeHtml.includes('https://discord.gg/Vg2wxqcYMR'));

  // 2. Verify CSS scroll container and JS sorting rules exist
  const cssRes = await fetch(`${base}/css/components.css`);
  assert.equal(cssRes.status, 200);
  const cssText = await cssRes.text();
  assert.ok(cssText.includes('max-height: 270px'));
  assert.ok(cssText.includes('overflow-y: auto'));
  assert.ok(cssText.includes('overflow-x: hidden'));

  const navRes = await fetch(`${base}/js/modules/navigation.js`);
  assert.equal(navRes.status, 200);
  const navText = await navRes.text();
  assert.ok(navText.includes('localeCompare'));
  assert.ok(navText.includes('numeric: true'));

  // 3. /api/server-status returns ALL 25 nicknames without truncation
  clearMinecraftStatusCache();
  const onlineRes = await fetch(`${base}/api/server-status`);
  assert.equal(onlineRes.status, 200);
  const onlineJson = await onlineRes.json();
  assert.equal(onlineJson.ok, true);
  assert.equal(onlineJson.online, true);
  assert.equal(onlineJson.players.online, 25);
  assert.equal(onlineJson.players.max, 99);
  assert.equal(onlineJson.players.list.length, 25);

  // 4. Verify frontend natural A-Z sorting logic
  const sorted = [...onlineJson.players.list].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
  );
  assert.equal(sorted[0], 'Alex');
  assert.equal(sorted[1], 'Anonymous Player');
  assert.equal(sorted[2], 'budi');
  assert.ok(sorted.indexOf('Player2') < sorted.indexOf('Player10'));
  assert.equal(sorted[sorted.length - 1], 'ZakaKerenBanget');

  // 5. When MC server is offline, /api/server-status returns online: false and players: null
  await new Promise((resolve) => mockMc.close(resolve));
  clearMinecraftStatusCache();
  const offlineRes = await fetch(`${base}/api/server-status`);
  assert.equal(offlineRes.status, 200);
  const offlineJson = await offlineRes.json();
  assert.equal(offlineJson.ok, true);
  assert.equal(offlineJson.online, false);
  assert.equal(offlineJson.players, null);

  console.log('ALL PUBLIC WEBSITE, WHATSAPP COMMUNITY & PLAYER LIST E2E TESTS PASSED!');
} finally {
  await new Promise((resolve) => server.close(resolve));
  if (mockMc.listening) {
    await new Promise((resolve) => mockMc.close(resolve));
  }
}
