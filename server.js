#!/usr/bin/env node
/*
 * Adil Express v2 — WEB version (local webserver).
 *
 * One command runs the WHOLE online ticketing system in the browser:
 *     node server.js [port]        (default port 8734)
 *
 * Then open in any browser (Chrome/Edge/Firefox) on the PC:
 *     http://localhost:8734/         -> Public website (home page)
 *     http://localhost:8734/booking  -> Online booking
 *     http://localhost:8734/fares    -> Fare tables
 *     http://localhost:8734/cargo    -> Cargo booking + tracking
 *     http://localhost:8734/contact  -> Terminals + helpline
 *     http://localhost:8734/track    -> Track a ticket by reference
 *     http://localhost:8734/client   -> Client app (adda / booking)
 *     http://localhost:8734/master   -> Master app (owner dashboard)
 *
 * Phones on the SAME Wi-Fi can open it too:
 *     http://<PC-LAN-IP>:8734/  and  http://<PC-LAN-IP>:8734/master
 * (find the PC's LAN IP with `ipconfig` on Windows — IPv4 Address,
 *  e.g. 192.168.1.5)
 *
 * With a static public IP (or a Cloudflare Tunnel URL) the same
 * addresses work from anywhere on the internet — no new build needed.
 *
 * What this server does:
 *   - Serves the Client + Master web apps (same code as the v2.0 APKs).
 *   - Sync API: POST /api/sync merges bookings/cargo/addas
 *     (last-write-wins by updatedAt), GET /api/bookings|cargo|addas,
 *     GET /api/health. Data is stored in data.json next to this file.
 *
 * In the app, go to Online Settings and type the server address
 * (the same address you opened in the browser, e.g.
 * http://localhost:8734), then switch Online ON and tap Sync Now.
 *
 * Browser notes (vs the phone app):
 *   - Key gate + 4-digit PIN work in the browser. The Phone ID is a
 *     stable per-browser ID (saved in localStorage); make its monthly
 *     key from the Jhatla Key Generator exactly like a phone.
 *   - Fingerprint/face unlock is NOT available in the browser — PIN
 *     unlock is used instead.
 *   - Ticket / bilty / voucher printing uses the browser's own print
 *     (window.print) — works with any printer.
 *   - QR tickets are generated in the browser. QR SCANNING needs the
 *     camera, which browsers only allow on localhost or https — so
 *     scanning works on the PC itself (localhost) but may be blocked
 *     when opening the site over plain http://<LAN-IP>.
 *   - Booking SMS stays QUEUED in the browser (there is no SIM in a
 *     browser). SMS is only actually sent by the Master PHONE app.
 *   - Each browser keeps its own local data (localStorage). The sync
 *     server is what keeps all browsers/phones in step.
 *
 * SECURITY NOTE: this server has no login. On a home/office network
 * that is fine. Before exposing it to the open internet, put it
 * behind a VPN (Tailscale/WireGuard) or a reverse proxy with HTTPS
 * + password. Never share the public address openly.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.argv[2] || '8734', 10);
const DATA_FILE = path.join(__dirname, 'data.json');
const CLIENT_DIR = path.join(__dirname, 'www-client');
const MASTER_DIR = path.join(__dirname, 'www-master');
const PUBLIC_DIR = path.join(__dirname, 'www-public');

/* ================= sync data (same as the v2.0 sync server) ================= */

function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const d = JSON.parse(raw);
    return {
      bookings: Array.isArray(d.bookings) ? d.bookings : [],
      cargo: Array.isArray(d.cargo) ? d.cargo : [],
      addas: Array.isArray(d.addas) ? d.addas : []
    };
  } catch (e) {
    return { bookings: [], cargo: [], addas: [] };
  }
}

function saveData(data) {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function newer(a, b) {
  const ta = String((a && a.updatedAt) || (a && a.createdAt) || '');
  const tb = String((b && b.updatedAt) || (b && b.createdAt) || '');
  return ta >= tb;
}

function mergeByKey(existing, incoming, keyFn) {
  const map = new Map();
  (existing || []).forEach(function (item) { map.set(keyFn(item), item); });
  (incoming || []).forEach(function (item) {
    const k = keyFn(item);
    if (!k) return;
    const cur = map.get(k);
    if (!cur || newer(item, cur)) map.set(k, item);
  });
  return Array.from(map.values());
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

/* ================= static file serving (the web apps) ================= */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  fs.readFile(filePath, function (err, data) {
    if (err) { sendJson(res, 404, { ok: false, error: 'not found' }); return; }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      // Never cache the app files: the browser must always load the
      // current version, otherwise a stale login screen can reappear
      // after the folder is replaced (seen on v2.0.2 /master).
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    res.end(data);
  });
}

// Resolve a URL path safely inside one of the www folders.
function serveStatic(res, urlPath) {
  let baseDir = CLIENT_DIR;
  let rel = urlPath;

  // Public website (v2.0.9): the home page is now the front door, and
  // the Terminal Login moved to /client. The Master app is unchanged.
  var publicPages = {
    '/': 'index.html', '/home': 'index.html', '/home/': 'index.html',
    '/booking': 'booking.html', '/booking/': 'booking.html',
    '/fares': 'fares.html', '/fares/': 'fares.html',
    '/cargo': 'cargo.html', '/cargo/': 'cargo.html',
    '/contact': 'contact.html', '/contact/': 'contact.html',
    '/track': 'track.html', '/track/': 'track.html'
  };
  if (Object.prototype.hasOwnProperty.call(publicPages, urlPath)) {
    serveFile(res, path.join(PUBLIC_DIR, publicPages[urlPath]));
    return;
  }
  if (urlPath.startsWith('/assets/')) {
    const full = path.normalize(path.join(PUBLIC_DIR, urlPath.slice(1)));
    if (full !== PUBLIC_DIR && !full.startsWith(PUBLIC_DIR + path.sep)) {
      sendJson(res, 403, { ok: false, error: 'forbidden' });
      return;
    }
    fs.stat(full, function (err, st) {
      if (err || !st.isFile()) { sendJson(res, 404, { ok: false, error: 'not found' }); return; }
      serveFile(res, full);
    });
    return;
  }

  if (urlPath === '/client' || urlPath === '/client/') {
    serveFile(res, path.join(CLIENT_DIR, 'index.html'));
    return;
  }
  // Without the trailing slash the browser resolves the page's relative
  // files (app-mode.js, app.js, styles.css, logo) against "/" instead of
  // "/master/", so /master silently loads the CLIENT's app-mode.js and
  // shows the Terminal Login. Redirect to the slashed URL so the
  // Master page always loads the Master's files (seen on v2.0.3).
  if (urlPath === '/master') {
    res.writeHead(301, { 'Location': '/master/', 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (urlPath === '/master/') {
    serveFile(res, path.join(MASTER_DIR, 'index.html'));
    return;
  }
  if (urlPath.startsWith('/master/')) {
    baseDir = MASTER_DIR;
    rel = urlPath.slice('/master/'.length);
  } else if (urlPath.startsWith('/client/')) {
    baseDir = CLIENT_DIR;
    rel = urlPath.slice('/client/'.length);
  } else {
    rel = urlPath.replace(/^\//, '');
  }
  if (!rel) { serveFile(res, path.join(baseDir, 'index.html')); return; }

  const decoded = decodeURIComponent(rel);
  const full = path.normalize(path.join(baseDir, decoded));
  if (full !== baseDir && !full.startsWith(baseDir + path.sep)) {
    sendJson(res, 403, { ok: false, error: 'forbidden' });
    return;
  }
  fs.stat(full, function (err, st) {
    if (err || !st.isFile()) { sendJson(res, 404, { ok: false, error: 'not found' }); return; }
    serveFile(res, full);
  });
}

/* ================= server ================= */

const server = http.createServer(function (req, res) {
  const url = req.url.split('?')[0];

  if (req.method === 'OPTIONS') { sendJson(res, 204, {}); return; }

  if (req.method === 'GET' && url === '/api/health') {
    sendJson(res, 200, { ok: true, app: 'Adil Express Web', time: new Date().toISOString() });
    return;
  }

  if (req.method === 'GET' && (url === '/api/bookings' || url === '/api/cargo' || url === '/api/addas')) {
    const data = loadData();
    const key = url.slice('/api/'.length);
    sendJson(res, 200, { [key]: data[key] });
    return;
  }

  if (req.method === 'POST' && url === '/api/sync') {
    let body = '';
    req.on('data', function (chunk) {
      body += chunk;
      if (body.length > 25 * 1024 * 1024) req.destroy(); // 25MB guard
    });
    req.on('end', function () {
      let payload;
      try { payload = JSON.parse(body || '{}'); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'bad json' });
        return;
      }
      const data = loadData();
      data.bookings = mergeByKey(data.bookings, payload.bookings, function (b) { return b && b.ref; });
      data.cargo = mergeByKey(data.cargo, payload.cargo, function (c) { return c && c.bilty; });
      data.addas = mergeByKey(data.addas, payload.addas, function (a) { return a && a.id; });
      saveData(data);
      sendJson(res, 200, { ok: true, bookings: data.bookings, cargo: data.cargo, addas: data.addas });
    });
    return;
  }

  if (req.method === 'GET') { serveStatic(res, url); return; }

  sendJson(res, 404, { ok: false, error: 'not found' });
});

server.listen(PORT, function () {
  console.log('Adil Express WEB running on port ' + PORT);
  console.log('  Website    : http://localhost:' + PORT + '/');
  console.log('  Client app : http://localhost:' + PORT + '/client');
  console.log('  Master app : http://localhost:' + PORT + '/master');
  console.log('  Sync API   : http://localhost:' + PORT + '/api/health');
  console.log('Data file: ' + DATA_FILE);
});
