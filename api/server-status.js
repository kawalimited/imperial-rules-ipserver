import { queryMinecraftStatus } from './_lib/minecraft.js';

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
  }

  res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=10');

  try {
    const status = await queryMinecraftStatus();
    return sendJson(res, 200, status);
  } catch (err) {
    console.error('Server status error:', err);
    return sendJson(res, 200, {
      ok: true,
      online: false,
      players: null,
      error: 'Status server sementara tidak tersedia.'
    });
  }
}
