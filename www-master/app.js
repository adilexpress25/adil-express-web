/* Adil Express v1.0.0 — counter e-ticketing (Capacitor, Android).
 *
 * Local counter app: bookings, fares and e-tickets are stored ON THIS
 * PHONE ONLY. This build is NOT connected to any live system — no live seat
 * availability, no real payments (counter cash, as in the POS). Nothing
 * in the app claims a live connection.
 *
 * Data comes from ~/workspace/adil-express-ticketing/POS_STUDY.md
 * (counter, 27 Nov 2026) and the five approved design samples.
 * Only the fares verified in that study are marked verified; every other
 * fare is provisional (see FARES) and the UI says so.
 *
 * SECURITY (same as NetKhata / Jhatla apps):
 * - Monthly registration key gate, formulas identical to NetKhata
 *   (REG_SECRET GL-JHATLA-REG-2026; month keys + trial keys; activation-
 *   based expiry, clamped; key-matching window up to 12 months back;
 *   trial keys free DAYS, start dates today back 30 days). A key made by
 *   the Jhatla Key Generator for this phone verifies here too.
 * - Stable Phone ID via @capacitor/device Device.getId() (ANDROID_ID),
 *   cached under gl_device_id_native, Copy wherever the ID appears.
 * - 4-digit app PIN (hashed, no default) + fingerprint/face with PIN
 *   fallback, 5-wrong 60s lockout, ~30s background auto-lock.
 * - FLAG_SECURE (no screenshots / screen recording) in MainActivity.
 * - Local record encryption: WebCrypto PBKDF2-SHA256 100k -> AES-GCM-256,
 *   envelope {v:1, salt, iv, data}, PIN-derived key, memory only.
 */
(function () {
  'use strict';

  /* ================= App variant (Master / Client) =================
   * Set by app-mode.js (written by the build script):
   * 'master' = owner dashboard app (NO monthly key),
   * 'client' = adda terminal app (monthly key required). */
  var APP_MODE = (window.ADIL_APP_MODE === 'master') ? 'master' : 'client';
  // The browser tab shows which app this is, so a Master tab can never
  // be mistaken for a Client tab (and vice versa).
  try { document.title = 'Adil Express — ' + (APP_MODE === 'master' ? 'Master' : 'Client'); } catch (e) { /* ignore */ }

  /* ================= SHA-256 (sync, for PIN hashing) ================= */
  function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var maxWord = Math.pow(2, 32), result = '';
    var words = [], bitLen = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], k = sha256.k = sha256.k || [];
    var primeCounter = k.length, isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (var i = 0; i < ascii.length; i++) {
      var j = ascii.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((bitLen / maxWord) | 0);
    words[words.length] = (bitLen);
    for (var j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (var i2 = 0; i2 < 64; i2++) {
        var w15 = w[i2 - 15], w2 = w[i2 - 2], a = hash[0], e = hash[4];
        var temp1 = hash[7]
          + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i2]
          + (w[i2] = (i2 < 16) ? w[i2] : (w[i2 - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i2 - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (var i3 = 0; i3 < 8; i3++) hash[i3] = (hash[i3] + oldHash[i3]) | 0;
    }
    for (var i4 = 0; i4 < 8; i4++) {
      for (var j2 = 3; j2 + 1; j2--) {
        var b = (hash[i4] >> (j2 * 8)) & 255;
        result += ((b < 16) ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  /* ================= Small helpers ================= */
  function $(id) { return document.getElementById(id); }
  function rs(n) { return 'Rs ' + Number(n || 0).toLocaleString('en-US'); }
  function rs1(n) { return 'Rs ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function num(v, def) {
    var n = parseFloat(v);
    return isNaN(n) ? (def || 0) : n;
  }
  function show(el) { if (el) el.hidden = false; }
  function hide(el) { if (el) el.hidden = true; }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    show(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { hide(t); }, 3500);
  }
  function showModal(text, buttons) {
    var backdrop = $('modal-backdrop');
    $('modal-text').textContent = text;
    $('modal-input').hidden = true;
    var box = $('modal-actions');
    box.innerHTML = '';
    buttons.forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'btn ' + (b.cls || '');
      btn.textContent = b.label;
      btn.addEventListener('click', function () { hide(backdrop); if (b.onClick) b.onClick(); });
      box.appendChild(btn);
    });
    show(backdrop);
  }
  // PIN-entry modal (used for the admin Kiraya Change gate).
  function askPinModal(title, onOk) {
    var backdrop = $('modal-backdrop');
    $('modal-text').textContent = title;
    var input = $('modal-input');
    input.hidden = false;
    input.type = 'password';
    input.inputMode = 'numeric';
    input.maxLength = 4;
    input.value = '';
    input.placeholder = '••••';
    var box = $('modal-actions');
    box.innerHTML = '';
    var okBtn = document.createElement('button');
    okBtn.className = 'btn primary';
    okBtn.textContent = 'Open';
    okBtn.addEventListener('click', function () {
      var v = input.value.trim();
      hide(backdrop);
      input.hidden = true;
      onOk(v);
    });
    box.appendChild(okBtn);
    var cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', function () { hide(backdrop); input.hidden = true; });
    box.appendChild(cancel);
    show(backdrop);
    try { input.focus(); } catch (e) { /* ignore */ }
  }
  // Password-entry modal (web Master: Kiraya Change asks the Admin Password).
  function askAdminPasswordModal(title, onOk) {
    var backdrop = $('modal-backdrop');
    $('modal-text').textContent = title;
    var input = $('modal-input');
    input.hidden = false;
    input.type = 'password';
    input.inputMode = '';
    input.maxLength = 0;
    input.value = '';
    input.placeholder = '••••••••';
    var box = $('modal-actions');
    box.innerHTML = '';
    var okBtn = document.createElement('button');
    okBtn.className = 'btn primary';
    okBtn.textContent = 'Open';
    okBtn.addEventListener('click', function () {
      var v = input.value;
      hide(backdrop);
      input.hidden = true;
      onOk(v);
    });
    box.appendChild(okBtn);
    var cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', function () { hide(backdrop); input.hidden = true; });
    box.appendChild(cancel);
    show(backdrop);
    try { input.focus(); } catch (e) { /* ignore */ }
  }
  function copyText(text, doneMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(doneMsg); }, function () { fallbackCopy(text); toast(doneMsg); });
    } else { fallbackCopy(text); toast(doneMsg); }
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { /* ignore */ }
  }

  /* ================= Monthly registration (NetKhata hard gate) =================
   * IDENTICAL formulas to NetKhata, so a key from the Jhatla Key
   * Generator verifies here too. The app does NOT run without a valid,
   * unexpired monthly key. First install opens straight to the
   * registration screen; every feature stays locked until a key is
   * verified. On expiry lockApp() shows the registration screen again.
   * The record is NEVER touched by expiry; a new key re-opens it.
   * NEW key formula:
   *   sha256(deviceId + '|GL-REG|' + YYYY-MM + '|' + N + '|' + REG_SECRET)
   * first 12 hex chars, upper-cased, XXXX-XXXX-XXXX; YYYY-MM is the start
   * month and N is the duration in months (1/3/6/12). The verifier tries
   * (startMonth, duration) combos: startMonth up to 12 months back through
   * the current month, duration in (1,3,6,12); it accepts when the key
   * matches AND today falls inside [startMonth, startMonth + N).
   * OLD single-month keys still work as a fallback:
   *   sha256(deviceId + '|GL-REG|' + YYYY-MM + '|' + REG_SECRET)
   * accepted for the current OR next calendar month.
   * Trial keys: sha256(deviceId + '|GL-TRIAL|' + YYYY-MM-DD + '|' + days
   * + '|' + REG_SECRET), start dates today back 30 days x days 1..90. */
  var REG_SECRET = 'GL-JHATLA-REG-2026';
  // Master app has NO key gate; the Client app keeps the identical
  // monthly key gate (same formulas, same REG_SECRET).
  var REG_MODE = (APP_MODE !== 'master');
  var REG_DEVICE_KEY = 'gl_device_id';
  var REG_UNTIL_KEY = 'gl_reg_until';
  var NATIVE_DEVICE_KEY = 'gl_device_id_native';
  function regIdIsNative() {
    try { return !!localStorage.getItem(NATIVE_DEVICE_KEY); } catch (e) { return false; }
  }
  function fetchNativeDeviceId(pluginOverride) {
    var plugin = pluginOverride || null;
    if (!plugin) {
      try { plugin = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Device) || null; } catch (e) { plugin = null; }
    }
    if (!plugin || typeof plugin.getId !== 'function') return Promise.resolve(null);
    return plugin.getId().then(function (res) {
      var id = res && (res.identifier || res.uuid || res.id);
      if (!id) return null;
      try { localStorage.setItem(NATIVE_DEVICE_KEY, String(id)); } catch (e) { /* keep in memory */ }
      return String(id);
    }).catch(function () { return null; });
  }
  function regDeviceId() {
    try {
      var nid = localStorage.getItem(NATIVE_DEVICE_KEY);
      if (nid) return nid;
    } catch (e) { /* fall through to the stored UUID */ }
    var id = null;
    try { id = localStorage.getItem(REG_DEVICE_KEY); } catch (e) { id = null; }
    if (!id) {
      id = 'GL-' + Math.random().toString(16).slice(2, 10).toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
      try { localStorage.setItem(REG_DEVICE_KEY, id); } catch (e) { /* keep in memory only */ }
    }
    return id;
  }
  var regTodayOverride = null;
  function _setRegToday(s) { regTodayOverride = s || null; }
  function regTodayStr() {
    if (regTodayOverride) return regTodayOverride;
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function regMonthOf(dateStr) { return dateStr.slice(0, 7); }
  function regNextMonth(ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1] + 1;
    if (m === 13) { y += 1; m = 1; }
    return y + '-' + ('0' + m).slice(-2);
  }
  function regShiftMonth(ym, delta) {
    var p = ym.split('-'), y = +p[0], m = +p[1] + delta;
    while (m > 12) { y++; m -= 12; }
    while (m < 1) { y--; m += 12; }
    return y + '-' + ('0' + m).slice(-2);
  }
  function regLastDayOf(ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1];
    var d = new Date(y, m, 0);
    return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  // Calendar-month addition with month-end clamping (31 Jan + 1 -> 28 Feb,
  // 31 Jan + 3 -> 30 Apr). Computed from the target month directly, so
  // an intermediate clamp never drags later months down.
  function addMonths(dateStr, n) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return '';
    var y = parseInt(p[0], 10), m = parseInt(p[1], 10) + (n || 0), d = parseInt(p[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return '';
    while (m > 12) { y++; m -= 12; }
    var lastDay = new Date(y, m, 0).getDate();
    var td = Math.min(d, lastDay);
    return y + '-' + String(m).padStart(2, '0') + '-' + String(td).padStart(2, '0');
  }
  function addOneMonth(dateStr) { return addMonths(dateStr, 1); }
  function addDays(dateStr, n) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return '';
    var ms = Date.UTC(+p[0], +p[1] - 1, +p[2]) + (n || 0) * 86400000;
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  function regTrialKey(deviceId, ymd, days) {
    var raw = sha256(deviceId + '|GL-TRIAL|' + ymd + '|' + days + '|' + REG_SECRET).slice(0, 12).toUpperCase();
    return raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8, 12);
  }
  function regMonthKey(deviceId, ym) {
    var raw = sha256(deviceId + '|GL-REG|' + ym + '|' + REG_SECRET).slice(0, 12).toUpperCase();
    return raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8, 12);
  }
  function regNewKey(deviceId, ym, months) {
    var raw = sha256(deviceId + '|GL-REG|' + ym + '|' + months + '|' + REG_SECRET).slice(0, 12).toUpperCase();
    return raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8, 12);
  }
  // Verify a key. Returns { until, isTrial, days, months } or null.
  // Expiry = ACTIVATION date (today) + N calendar months, month-end
  // clamped. The key-matching window is start months up to 12 back; a key
  // is not usable before its start month. Old single-month keys still
  // work as a fallback, now valid activation + 1 month. Trial keys: start
  // dates from today back 30 days (inclusive) x 1..90 days; expiry =
  // activation + N days.
  function verifyRegKeyInfo(key) {
    var k = String(key || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (k.length !== 12) return null;
    var id = regDeviceId();
    var today = regTodayStr();
    var cur = regMonthOf(today);
    for (var back = 12; back >= 0; back--) {
      var start = regShiftMonth(cur, -back);
      var durations = [1, 3, 6, 12];
      for (var di = 0; di < durations.length; di++) {
        var n = durations[di];
        if (regNewKey(id, start, n).replace(/-/g, '') === k) {
          var windowEnd = regShiftMonth(start, n) + '-01';
          if (today >= start + '-01' && today < windowEnd) return { until: addMonths(today, n), isTrial: false, days: 0, months: n };
          return null;
        }
      }
    }
    var months = [cur, regNextMonth(cur)];
    for (var i = 0; i < months.length; i++) {
      if (regMonthKey(id, months[i]).replace(/-/g, '') === k) return { until: addOneMonth(today), isTrial: false, days: 0, months: 1 };
    }
    for (var tb = 0; tb <= 30; tb++) {
      var tstart = addDays(today, -tb);
      for (var td = 1; td <= 90; td++) {
        if (regTrialKey(id, tstart, td).replace(/-/g, '') === k) {
          return { until: addDays(today, td), isTrial: true, days: td, months: 0 };
        }
      }
    }
    return null;
  }
  function verifyRegKey(key) {
    var info = verifyRegKeyInfo(key);
    return info ? info.until : '';
  }
  function isTrialReg() {
    try { return !!localStorage.getItem('gl_trial_used'); } catch (e) { return false; }
  }
  function regUntil() { try { return localStorage.getItem(REG_UNTIL_KEY) || ''; } catch (e) { return ''; } }
  function regValid() {
    var u = regUntil();
    return !!u && regTodayStr() <= u;
  }

  /* ================= WEB VERSION: per-adda User ID + Password login =================
   * On the web (no native device ID) the monthly key screen is replaced by an
   * adda login: each adda has its own User ID (the adda id) + Password, set by
   * the Master in Adda Management. The password is stored only as a SHA-256
   * hash on the adda record, and syncs to every browser/phone like any
   * other adda field. The login sets settings.myAddaId, so bookings, seat
   * locks and hisab are all tagged to that adda. Phone apps are untouched
   * (they keep the monthly key + PIN).
   * The web Master has its own Admin Login (User ID + Password, set by the
   * owner on first use) instead of the app PIN. The admin password also
   * derives the record-encryption key; a Master PIN set earlier is migrated
   * once at admin setup. Both login screens are in English and centered.
   */
  var WEB_SESSION_KEY = 'ax_web_session';
  function isWebClient() {
    return APP_MODE === 'client' && !regIdIsNative();
  }
  function webSession() {
    try { return JSON.parse(localStorage.getItem(WEB_SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function setWebSession(userId, addaId) {
    try {
      if (!userId) localStorage.removeItem(WEB_SESSION_KEY);
      else localStorage.setItem(WEB_SESSION_KEY, JSON.stringify({ userId: userId, addaId: addaId, at: new Date().toISOString() }));
    } catch (e) { /* keep in memory only */ }
  }
  function showWebLogin() {
    hide($('lock-screen'));
    hide($('reg-screen'));
    hide($('app'));
    var s = webSession();
    var u = $('wl-user'); if (u) u.value = (s && s.userId) || '';
    var p = $('wl-pass'); if (p) p.value = '';
    hide($('wl-error'));
    show($('web-login-screen'));
    setTimeout(function () {
      try { var t = (s && s.userId) ? $('wl-pass') : $('wl-user'); if (t) t.focus(); } catch (e) { /* ignore */ }
    }, 100);
  }
  // Pull the latest adda list (with password hashes) from the sync server.
  // Same server serves this page, so its address is the default.
  function refreshAddasFromServer() {
    var url = '';
    try { url = normalizeServerUrl(appSettings().online.serverUrl) || window.location.origin; } catch (e) { url = ''; }
    if (!url || url === 'null') return Promise.resolve(false);
    return fetchWithTimeout(url + '/api/addas', {}, 10000).then(function (r) {
      if (!r || !r.ok) return false;
      return r.json();
    }).then(function (res) {
      if (!res || !Array.isArray(res.addas)) return false;
      var changed = false;
      res.addas.forEach(function (sa) {
        if (!sa || !sa.id) return;
        var cur = addaById(sa.id);
        if (!cur) { store.data.addas.push(sa); changed = true; }
        else if (String(sa.updatedAt || '') >= String(cur.updatedAt || '')) {
          store.data.addas[store.data.addas.indexOf(cur)] = sa; changed = true;
        }
      });
      if (changed) store.save();
      return true;
    }).catch(function () { return false; });
  }
  // The Client tab may have loaded BEFORE the Master set an adda's
  // password, so its in-memory addas are stale even though localStorage
  // (same browser) already has the new password. Re-read the addas
  // from localStorage before every web login, newest wins by updatedAt.
  function reloadAddasFromStorage() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    if (!raw || isRecordEnvelope(raw)) return;
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (!parsed || !Array.isArray(parsed.addas)) return;
    parsed.addas.forEach(function (sa) {
      if (!sa || !sa.id) return;
      var cur = addaById(sa.id);
      if (!cur) { store.data.addas.push(sa); }
      else if (String(sa.updatedAt || '') >= String(cur.updatedAt || '')) {
        store.data.addas[store.data.addas.indexOf(cur)] = sa;
      }
    });
  }
  function tryWebLogin() {
    var err = $('wl-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    var userId = ($('wl-user').value || '').trim().toLowerCase();
    var pass = $('wl-pass').value || '';
    if (!userId) { fail('Enter your User ID.'); return; }
    if (!pass) { fail('Enter your Password.'); return; }
    // The admin never logs in here: typing "admin" on the Terminal
    // login means the Master page was meant — point at it directly.
    if (userId === 'admin') { fail('Admin login is on the Master page — open http://localhost:8734/master.'); return; }
    hide(err);
    reloadAddasFromStorage();
    refreshAddasFromServer().then(function () {
      var a = addaById(userId);
      if (!a) { fail('This User ID was not found. Contact the Master.'); return; }
      if (a.active === false) { fail('This adda is inactive. Contact the Master.'); return; }
      if (!a.passHash) { fail('No password is set for this adda. Contact the Master.'); return; }
      if (sha256(pass) !== a.passHash) { fail('Wrong password. Try again.'); return; }
      var s = appSettings();
      s.myAddaId = a.id;
      store.save();
      setWebSession(userId, a.id);
      hide($('web-login-screen'));
      unlockApp();
      toast('Welcome, ' + a.name);
    });
  }
  function webLogout() {
    setWebSession(null);
    try { var s = appSettings(); s.myAddaId = ''; store.save(); } catch (e) { /* ignore */ }
    toast('Logged out.');
    lockApp();
  }

  /* ================= ADMIN LOGIN (Master — web version only) ===============
   * The web Master opens with an Admin Login (User ID + Password) instead
   * of the 4-digit PIN. The admin sets his own User ID + Password on first
   * use; the password is stored only as a SHA-256 hash and ALSO derives
   * the record-encryption key, exactly like the PIN did — so the record
   * stays encrypted under the admin password.
   * Migration: if this browser already has a Master PIN and a
   * PIN-encrypted record, setup asks for the current PIN once and
   * re-keys the record to the admin password. Phone apps are untouched
   * (they keep the monthly key + PIN).
   */
  var ADMIN_USER_KEY = 'ax_admin_user';
  var ADMIN_PASS_KEY = 'ax_admin_pass_hash';
  var ADMIN_SESSION_KEY = 'ax_admin_session';
  var ADMIN_FAILS_KEY = 'ax_admin_fails';
  var ADMIN_LOCK_KEY = 'ax_admin_lock_until';
  function isWebMaster() {
    return APP_MODE === 'master' && !regIdIsNative();
  }
  // True when the app runs in a browser (no native device ID). On the web
  // the local record is never encrypted (see migrateStoredRecord): the
  // Client login in this browser must always be able to read the addas,
  // and the sync server already stores the same record in plaintext.
  function isWebApp() {
    return !regIdIsNative();
  }
  function adminUser() { try { return localStorage.getItem(ADMIN_USER_KEY) || ''; } catch (e) { return ''; } }
  function adminPassHash() { try { return localStorage.getItem(ADMIN_PASS_KEY) || ''; } catch (e) { return ''; } }
  function adminSession() { try { return JSON.parse(localStorage.getItem(ADMIN_SESSION_KEY) || 'null'); } catch (e) { return null; } }
  function setAdminSession(user) {
    try {
      if (!user) localStorage.removeItem(ADMIN_SESSION_KEY);
      else localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ user: user, at: new Date().toISOString() }));
    } catch (e) { /* keep in memory only */ }
  }
  function adminFails() { try { return parseInt(localStorage.getItem(ADMIN_FAILS_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function setAdminFails(n) { try { localStorage.setItem(ADMIN_FAILS_KEY, String(n)); } catch (e) { /* ignore */ } }
  function adminLockUntil() { try { return parseInt(localStorage.getItem(ADMIN_LOCK_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function adminNeedsMigration() {
    if (!pinHash()) return false;
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    return !!raw && isRecordEnvelope(raw);
  }
  function showAdminLogin() {
    hide($('lock-screen'));
    hide($('reg-screen'));
    hide($('app'));
    var hasAdmin = !!adminPassHash();
    var s = adminSession();
    $('adm-title').textContent = hasAdmin ? 'Admin Login' : 'Create Admin Login';
    $('adm-hint').textContent = hasAdmin ? 'Enter your Admin User ID and Password. This opens the Master — addas and their passwords are managed here.' : 'Set your own Admin User ID and Password. This login opens the Master, where you set the addas\u2019 passwords.';
    var u = $('adm-user'); if (u) u.value = hasAdmin ? ((s && s.user) || adminUser()) : 'admin';
    var p = $('adm-pass'); if (p) p.value = '';
    var p2 = $('adm-pass2'); if (p2) p2.value = '';
    var op = $('adm-old-pin'); if (op) op.value = '';
    if ($('adm-pass2-row')) { if (hasAdmin) hide($('adm-pass2-row')); else show($('adm-pass2-row')); }
    if ($('adm-oldpin-row')) { if (!hasAdmin && adminNeedsMigration()) show($('adm-oldpin-row')); else hide($('adm-oldpin-row')); }
    $('adm-login-btn').textContent = hasAdmin ? 'Login' : 'Create Admin Login';
    hide($('adm-error')); hide($('adm-locked'));
    updateAdminLockState();
    show($('admin-login-screen'));
    setTimeout(function () {
      try { var t = (hasAdmin && s && s.user) ? $('adm-pass') : $('adm-user'); if (t) t.focus(); } catch (e) { /* ignore */ }
    }, 100);
  }
  function updateAdminLockState() {
    var rem = Math.max(0, adminLockUntil() - Date.now());
    var btn = $('adm-login-btn'), input = $('adm-pass');
    if (!btn || !input) return;
    if (rem > 0) {
      btn.disabled = true; input.disabled = true;
      hide($('adm-error'));
      show($('adm-locked'));
      var secs = Math.ceil(rem / 1000);
      $('adm-locked').textContent = 'Too many wrong passwords. Try again in ' + secs + ' second' + (secs === 1 ? '' : 's') + '.';
      setTimeout(updateAdminLockState, 1000);
    } else {
      btn.disabled = false; input.disabled = false;
      hide($('adm-locked'));
    }
  }
  function tryAdminLogin() {
    var err = $('adm-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    if (adminLockUntil() > Date.now()) { updateAdminLockState(); return; }
    var user = ($('adm-user').value || '').trim().toLowerCase();
    var pass = $('adm-pass').value || '';
    var hasAdmin = !!adminPassHash();
    if (!user) { fail('Enter your User ID.'); return; }
    if (!pass) { fail('Enter your Password.'); return; }
    if (pass.length < 4) { fail('Password must be at least 4 characters.'); return; }
    hide(err);
    if (!hasAdmin) {
      var p2 = $('adm-pass2').value || '';
      if (pass !== p2) { fail('The two passwords do not match.'); return; }
      var oldPin = '';
      if (adminNeedsMigration()) {
        oldPin = ($('adm-old-pin').value || '').trim();
        if (!/^\d{4}$/.test(oldPin)) { fail('Enter the current app PIN (4 digits) — it unlocks the saved record.'); return; }
        if (sha256(oldPin) !== pinHash()) { fail('The current app PIN is wrong.'); return; }
      }
      var done = function () {
        try {
          localStorage.setItem(ADMIN_USER_KEY, user);
          localStorage.setItem(ADMIN_PASS_KEY, sha256(pass));
          localStorage.removeItem(ADMIN_FAILS_KEY);
          localStorage.removeItem(ADMIN_LOCK_KEY);
          localStorage.removeItem(PIN_HASH_KEY);
        } catch (e) { /* ignore */ }
        setAdminSession(user);
        hide($('admin-login-screen'));
        toast('Admin login created. Welcome, ' + user);
        unlockApp(pass, true);
      };
      if (oldPin) {
        rekeyStoredRecord(STORE_KEY, oldPin, pass).then(function (ok) {
          if (ok) done();
          else fail('The record could not be moved. Check the current PIN and try again.');
        });
      } else done();
      return;
    }
    if (user !== adminUser().toLowerCase() || sha256(pass) !== adminPassHash()) {
      var fails = adminFails() + 1;
      setAdminFails(fails);
      if (fails >= MAX_FAILS) {
        try { localStorage.setItem(ADMIN_LOCK_KEY, String(Date.now() + LOCK_MS)); } catch (e) { /* ignore */ }
        updateAdminLockState();
      } else {
        fail('Wrong User ID or Password. ' + (MAX_FAILS - fails) + ' attempt' + ((MAX_FAILS - fails) === 1 ? '' : 's') + ' left.');
      }
      return;
    }
    setAdminFails(0);
    try { localStorage.removeItem(ADMIN_LOCK_KEY); } catch (e) { /* ignore */ }
    setAdminSession(user);
    hide($('admin-login-screen'));
    unlockApp(pass, true);
    toast('Welcome, ' + user);
  }
  function adminLogout() {
    setAdminSession(null);
    toast('Logged out.');
    lockApp();
  }
  function changeAdminPassword() {
    var oldPass = $('s-ad-old-pass').value || '';
    var p1 = $('s-ad-new-pass').value || '';
    var p2 = $('s-ad-new-pass2').value || '';
    var err = $('settings-error');
    function fail(msg) { err.textContent = msg; show(err); }
    if (sha256(oldPass) !== adminPassHash()) { fail('Current admin password is wrong.'); return; }
    if (p1.length < 4) { fail('The new password must be at least 4 characters.'); return; }
    if (p1 !== p2) { fail('The new passwords do not match.'); return; }
    hide(err);
    rekeyStoredRecord(STORE_KEY, oldPass, p1).then(function () {
      try { localStorage.setItem(ADMIN_PASS_KEY, sha256(p1)); } catch (e) { /* ignore */ }
      $('s-ad-old-pass').value = ''; $('s-ad-new-pass').value = ''; $('s-ad-new-pass2').value = '';
      toast('Admin password changed.');
    });
  }
  function regDateText(dateStr) {
    var p = String(dateStr || '').split('-');
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return (+p[2]) + ' ' + months[+p[1] - 1] + ' ' + p[0];
  }
  function regDaysLeft() {
    var u = regUntil();
    if (!u) return -1;
    var p = u.split('-');
    var untilMs = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    var t = regTodayStr().split('-');
    var todayMs = Date.UTC(+t[0], +t[1] - 1, +t[2]);
    return Math.round((untilMs - todayMs) / 86400000);
  }
  function renderKeyLine() {
    var el = $('key-line');
    if (!el) return;
    // WEB VERSION: show the logged-in adda instead of a key line.
    if (isWebClient()) {
      var ws = webSession();
      var ma = myAdda();
      if (ws && ma) { el.innerHTML = 'Logged in as: <b>' + esc(ma.name) + '</b> (' + esc(ws.userId) + ')'; return; }
      el.innerHTML = ''; return;
    }
    // WEB MASTER: show the logged-in admin instead of a key line.
    if (isWebMaster()) {
      var as = adminSession();
      if (as) { el.innerHTML = 'Admin logged in: <b>' + esc(as.user) + '</b>'; return; }
      el.innerHTML = ''; return;
    }
    if (!regValid()) { el.innerHTML = ''; return; }
    var days = regDaysLeft();
    var dayText = days <= 0 ? 'aaj aakhri din' : days === 1 ? '1 din baqi' : days + ' din baqi';
    var label = isTrialReg() ? 'Trial key valid until' : 'Key valid until';
    el.innerHTML = label + ': <b>' + esc(regDateText(regUntil())) + '</b> (' + dayText + ') — Nayi key ke liye rabta karein: INTECH SOLUTIONS · <a href="tel:03331975504">03331975504</a> · <a href="https://wa.me/923331975504">WhatsApp</a>';
  }
  function showRegScreen() {
    hide($('app')); hide($('lock-screen'));
    $('reg-phone-id').textContent = regDeviceId();
    var regIdNote = $('reg-id-note');
    if (regIdNote) {
      if (regIdIsNative()) { regIdNote.textContent = ''; hide(regIdNote); }
      else { regIdNote.textContent = 'Temporary Phone ID hai — asli device ID available nahi hai.'; show(regIdNote); }
    }
    $('reg-key').value = '';
    hide($('reg-error'));
    var expLine = $('reg-expired-line');
    if (expLine) {
      var u = regUntil();
      if (u && !regValid()) { expLine.textContent = 'Key expired on: ' + regDateText(u); show(expLine); }
      else { expLine.textContent = ''; hide(expLine); }
    }
    show($('reg-screen'));
  }
  function tryActivateKey() {
    var key = $('reg-key').value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (key.length !== 12) {
      $('reg-error').textContent = 'Key must be 12 characters (XXXX-XXXX-XXXX).';
      show($('reg-error'));
      return;
    }
    var info = verifyRegKeyInfo(key);
    if (!info) {
      $('reg-error').textContent = 'Ye key is phone ke liye nahi hai ya is ki muddat khatam ho gayi hai. Phone ID bhej kar nayi key lein.';
      show($('reg-error'));
      return;
    }
    var until = info.until;
    try {
      localStorage.setItem(REG_UNTIL_KEY, until);
      if (info.isTrial) {
        localStorage.setItem('gl_trial_used', sha256(key));
        localStorage.setItem('gl_trial_days', String(info.days));
      } else {
        localStorage.removeItem('gl_trial_used');
        localStorage.removeItem('gl_trial_days');
      }
    } catch (e) { /* keep in memory */ }
    hide($('reg-screen'));
    lockApp();
  }
  function renderAbout() {
    var pid = $('about-phone-id');
    if (pid) pid.textContent = regDeviceId();
    var exp = $('about-expiry-line');
    if (exp) {
      var u = regUntil();
      if (regValid()) {
        var days = regDaysLeft();
        var dayText = days <= 0 ? 'aaj aakhri din' : days === 1 ? '1 din baqi' : days + ' din baqi';
        exp.textContent = (isTrialReg() ? 'Trial key valid until: ' : 'Key valid until: ') + regDateText(u) + ' (' + dayText + ')';
      } else if (u) {
        exp.textContent = 'Key expired on: ' + regDateText(u);
      } else {
        exp.textContent = 'Not registered — enter a key to unlock the app.';
      }
    }
    var keyInput = $('about-key');
    if (keyInput) keyInput.value = '';
    hide($('about-error'));
    var aboutIdNote = $('about-id-note');
    if (aboutIdNote) {
      if (regIdIsNative()) { aboutIdNote.textContent = ''; hide(aboutIdNote); }
      else { aboutIdNote.textContent = 'Temporary Phone ID hai — asli device ID available nahi hai.'; show(aboutIdNote); }
    }
  }
  function tryActivateAboutKey() {
    var key = $('about-key').value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (key.length !== 12) {
      $('about-error').textContent = 'Key must be 12 characters (XXXX-XXXX-XXXX).';
      show($('about-error'));
      return;
    }
    var ainfo = verifyRegKeyInfo(key);
    if (!ainfo) {
      $('about-error').textContent = 'Ye key is phone ke liye nahi hai ya is ki muddat khatam ho gayi hai. Phone ID bhej kar nayi key lein.';
      show($('about-error'));
      return;
    }
    var until = ainfo.until;
    try {
      localStorage.setItem(REG_UNTIL_KEY, until);
      if (ainfo.isTrial) {
        localStorage.setItem('gl_trial_used', sha256(key));
        localStorage.setItem('gl_trial_days', String(ainfo.days));
      } else {
        localStorage.removeItem('gl_trial_used');
        localStorage.removeItem('gl_trial_days');
      }
    } catch (e) { /* keep in memory */ }
    hide($('about-error'));
    renderAbout();
    renderKeyLine();
    toast('Key activated. Valid till ' + regDateText(until) + '.');
  }

  /* ================= Capacitor plugins (loaded lazily) ================= */
  var Bio = null;
  function loadScript(src) {
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
  }
  function loadPlugins() {
    if (!window.Capacitor) return Promise.resolve(false);
    // The biometric UMD bundle reads the free variable capacitorExports.
    window.capacitorExports = window.Capacitor;
    return loadScript('native-biometric-plugin.js').then(function () {
      var P = window.Capacitor.Plugins || {};
      Bio = P.NativeBiometric || null;
      return true;
    }).catch(function () { return false; });
  }
  function bioAvailable() { return !!(Bio && typeof Bio.isAvailable === 'function'); }

  /* ================= PIN lock ================= */
  var PIN_HASH_KEY = 'ax_pin_hash';
  var PIN_FAILS_KEY = 'ax_pin_fails';
  var PIN_LOCK_KEY = 'ax_pin_lock_until';
  var BIO_ENABLED_KEY = 'ax_bio_enabled';
  var MAX_FAILS = 5, LOCK_MS = 60000;
  var unlocked = false, lockTimer = null, suppressLock = false;

  function pinHash() { try { return localStorage.getItem(PIN_HASH_KEY) || ''; } catch (e) { return ''; } }
  function pinFails() { try { return parseInt(localStorage.getItem(PIN_FAILS_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function setPinFails(n) { try { localStorage.setItem(PIN_FAILS_KEY, String(n)); } catch (e) { /* ignore */ } }
  function lockUntil() { try { return parseInt(localStorage.getItem(PIN_LOCK_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function bioEnabled() { try { return localStorage.getItem(BIO_ENABLED_KEY) !== '0'; } catch (e) { return true; } }
  function setBioEnabled(v) { try { localStorage.setItem(BIO_ENABLED_KEY, v ? '1' : '0'); } catch (e) { /* ignore */ } }

  function lockApp() {
    unlocked = false;
    recordCrypto.key = null; // derived record key lives in memory only
    hide($('app'));
    // WEB VERSION: per-adda User ID + Password login replaces the monthly key.
    if (isWebClient()) { showWebLogin(); return; }
    // WEB MASTER: Admin Login (User ID + Password) replaces the app PIN.
    if (isWebMaster()) { showAdminLogin(); return; }
    // Monthly key is a hard gate: without a valid key the app shows ONLY
    // the registration screen — no PIN screen, no record, no feature.
    if (REG_MODE && !regValid()) { showRegScreen(); return; }
    hide($('reg-screen'));
    show($('lock-screen'));
    showLockScreen();
  }
  function scheduleBackgroundLock() {
    clearTimeout(lockTimer);
    if (suppressLock) return;
    lockTimer = setTimeout(function () { if (!document.hidden) return; lockApp(); }, 30000);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) scheduleBackgroundLock();
    else { clearTimeout(lockTimer); if (!unlocked) lockApp(); }
  });
  window.addEventListener('pagehide', function () { scheduleBackgroundLock(); });

  function lockRemainingMs() { return Math.max(0, lockUntil() - Date.now()); }

  function showLockScreen() {
    var hasPin = !!pinHash();
    hide($('pin-setup'));
    hide($('pin-login'));
    if (!hasPin) {
      $('lock-title').textContent = 'Set a PIN to protect your bookings';
      show($('pin-setup'));
      $('pin-new').value = ''; $('pin-confirm').value = '';
      setTimeout(function () { try { $('pin-new').focus(); } catch (e) { /* ignore */ } }, 100);
    } else {
      $('lock-title').textContent = 'Enter your PIN to open Adil Express';
      show($('pin-login'));
      $('pin-entry').value = '';
      hide($('pin-error')); hide($('pin-locked'));
      updateLockState();
      refreshBioButton();
      setTimeout(function () { try { $('pin-entry').focus(); } catch (e) { /* ignore */ } }, 100);
    }
  }

  function updateLockState() {
    var rem = lockRemainingMs();
    var btn = $('pin-unlock-btn'), input = $('pin-entry');
    if (!btn || !input) return;
    if (rem > 0) {
      btn.disabled = true; input.disabled = true;
      hide($('pin-error'));
      show($('pin-locked'));
      var secs = Math.ceil(rem / 1000);
      $('pin-locked').textContent = 'Too many wrong PINs. Try again in ' + secs + ' second' + (secs === 1 ? '' : 's') + '.';
      setTimeout(updateLockState, 1000);
    } else {
      btn.disabled = false; input.disabled = false;
      hide($('pin-locked'));
    }
  }

  function unlockApp(pin, skipAddaPick) {
    unlocked = true;
    setPinFails(0);
    try { localStorage.removeItem(PIN_LOCK_KEY); } catch (e) { /* ignore */ }
    hide($('lock-screen'));
    show($('app'));
    // Client first run: this phone must pick its adda before booking.
    // (Skipped on the PIN-setup unlock itself, so a brand-new install
    // lands on home first; the pick is then enforced on every later
    // unlock until an adda is chosen, and is also in Settings.)
    var needPick = APP_MODE === 'client' && !skipAddaPick &&
      !(store.data && store.data.settings && store.data.settings.myAddaId);
    showScreen(needPick ? 'addapick' : 'home');
    renderAll();
    // PIN-derived record encryption: derive the in-memory key and migrate
    // the stored record; a fresh boot whose stored record is already
    // encrypted is decrypted into memory here.
    if (pin) unlockRecordCrypto(pin).catch(function () { /* status flag carries the failure */ });
  }

  function tryPin(pin) {
    if (lockRemainingMs() > 0) { updateLockState(); return; }
    if (!/^\d{4}$/.test(pin)) {
      $('pin-error').textContent = 'PIN must be 4 digits.';
      show($('pin-error'));
      return;
    }
    if (sha256(pin) === pinHash()) { unlockApp(pin); return; }
    var fails = pinFails() + 1;
    setPinFails(fails);
    if (fails >= MAX_FAILS) {
      try { localStorage.setItem(PIN_LOCK_KEY, String(Date.now() + LOCK_MS)); } catch (e) { /* ignore */ }
      updateLockState();
    } else {
      $('pin-error').textContent = 'Wrong PIN. ' + (MAX_FAILS - fails) + ' attempt' + ((MAX_FAILS - fails) === 1 ? '' : 's') + ' left.';
      show($('pin-error'));
      $('pin-entry').value = '';
      try { $('pin-entry').focus(); } catch (e) { /* ignore */ }
    }
  }

  function refreshBioButton() {
    var btn = $('bio-btn');
    if (!btn) return;
    hide(btn);
    if (!bioEnabled() || !bioAvailable()) return;
    Bio.isAvailable({ useFallback: false }).then(function (res) {
      if (res && res.isAvailable) show(btn);
    }).catch(function () { /* keep PIN-only */ });
  }

  function tryBiometric() {
    if (!bioAvailable()) return;
    Bio.verifyIdentity({
      reason: 'Unlock Adil Express',
      title: 'Adil Express',
      subtitle: 'Use your fingerprint or face to open the app',
      negativeButtonText: 'Use PIN'
    }).then(function (res) {
      // The native plugin resolves a successful fingerprint/face unlock
      // with an EMPTY payload — an empty result is a success, only an
      // explicit verified:false is a failure.
      if (res && res.verified === false) return;
      // A fresh boot whose stored record is encrypted cannot be opened
      // by fingerprint alone — the PIN derives the record key.
      if (awaitingEncryptedRecord && !recordCrypto.key) {
        toast('Record decrypt karne ke liye PIN darj karein.');
        return;
      }
      unlockApp();
    }).catch(function () { /* user cancelled / failed: PIN remains */ });
  }

  function setupPin() {
    var p1 = $('pin-new').value.trim(), p2 = $('pin-confirm').value.trim();
    if (!/^\d{4}$/.test(p1)) { toast('PIN must be exactly 4 digits.'); return; }
    if (p1 !== p2) { toast('PINs do not match. Try again.'); $('pin-confirm').value = ''; try { $('pin-confirm').focus(); } catch (e) { /* ignore */ } return; }
    try { localStorage.setItem(PIN_HASH_KEY, sha256(p1)); } catch (e) { /* ignore */ }
    setPinFails(0);
    try { localStorage.removeItem(PIN_LOCK_KEY); } catch (e) { /* ignore */ }
    setBioEnabled(true); // fingerprint / face unlock is on by default after PIN setup
    toast('PIN set. Fingerprint / Face unlock is on (if your phone has one enrolled).');
    unlockApp(p1, true);
  }

  function changePin() {
    var oldPin = $('s-old-pin').value.trim();
    var p1 = $('s-new-pin').value.trim(), p2 = $('s-new-pin2').value.trim();
    var err = $('settings-error');
    function fail(msg) { err.textContent = msg; show(err); }
    if (sha256(oldPin) !== pinHash()) { fail('Current PIN is wrong.'); return; }
    if (!/^\d{4}$/.test(p1)) { fail('New PIN must be exactly 4 digits.'); return; }
    if (p1 !== p2) { fail('New PINs do not match.'); return; }
    hide(err);
    rekeyStoredRecord(STORE_KEY, oldPin, p1).then(function () {
      try { localStorage.setItem(PIN_HASH_KEY, sha256(p1)); } catch (e) { /* ignore */ }
      $('s-old-pin').value = ''; $('s-new-pin').value = ''; $('s-new-pin2').value = '';
      toast('PIN changed.');
    });
  }

  /* ================= Record encryption (PIN-derived) =================
   * Same scheme as NetKhata/Jhatla: WebCrypto PBKDF2-SHA256 (100,000
   * iterations, 16-byte random salt) -> AES-GCM-256 (12-byte random IV
   * per encryption). Stored payload is a base64 JSON envelope
   * {v:1, salt, iv, data}. The derived key lives in memory ONLY
   * (recordCrypto.key, cleared on lock) and is never persisted; only
   * the salt is stored (ax_record_salt).
   * MIGRATION SAFETY: on first unlock after the update a plaintext
   * record is encrypted, the result decrypted and compared with the
   * original — only then is the stored copy replaced. A plaintext
   * backup is kept under <key>_enc_backup until the round-trip
   * verifies, then deleted. If WebCrypto is unavailable the record
   * stays unencrypted and recordEncryptionStatus() reports it.
   * store.save() stays synchronous (plaintext write) and schedules an
   * async re-encrypt; an encrypted stored value is never overwritten
   * with plaintext while the key is unavailable (see _pending). */
  var STORE_KEY = 'adil_express_record_v1';
  var recordCrypto = { key: null, status: 'not-migrated' };
  var RECORD_SALT_KEY = 'ax_record_salt';
  var reencryptTimer = null, reencryptPending = false;
  var awaitingEncryptedRecord = false;
  var pendingEncryptedRaw = null;
  function getWebCrypto() {
    try {
      var c = (typeof window !== 'undefined' && window.crypto) || (typeof crypto !== 'undefined' ? crypto : null);
      return (c && c.subtle && c.subtle.importKey) ? c : null;
    } catch (e) { return null; }
  }
  function bufToB64(buf) {
    var s = '', b = new Uint8Array(buf);
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function b64ToBuf(b64) {
    var s = atob(String(b64 || ''));
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function isRecordEnvelope(raw) {
    if (!raw || typeof raw !== 'string') return false;
    try {
      var o = JSON.parse(raw);
      return !!o && o.v === 1 && typeof o.salt === 'string' && typeof o.iv === 'string' && typeof o.data === 'string';
    } catch (e) { return false; }
  }
  function recordSaltBytes() {
    var c = getWebCrypto();
    var existing = null;
    try { existing = localStorage.getItem(RECORD_SALT_KEY); } catch (e) { existing = null; }
    if (existing) { try { return b64ToBuf(existing); } catch (e) { /* regenerate */ } }
    var b = new Uint8Array(16);
    c.getRandomValues(b);
    try { localStorage.setItem(RECORD_SALT_KEY, bufToB64(b)); } catch (e) { /* keep in memory */ }
    return b;
  }
  function deriveRecordKey(pin, saltBytes) {
    var c = getWebCrypto();
    var enc = new TextEncoder();
    return c.subtle.importKey('raw', enc.encode(String(pin || '')), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return c.subtle.deriveKey({ name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function encryptWithKey(plain, key) {
    var c = getWebCrypto();
    var iv = new Uint8Array(12);
    c.getRandomValues(iv);
    var salt = recordSaltBytes();
    return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(String(plain))).then(function (ct) {
      return JSON.stringify({ v: 1, salt: bufToB64(salt), iv: bufToB64(iv), data: bufToB64(new Uint8Array(ct)) });
    });
  }
  function decryptWithKey(envStr, key) {
    var c = getWebCrypto();
    var o = JSON.parse(envStr);
    return c.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBuf(o.iv) }, key, b64ToBuf(o.data)).then(function (pt) {
      return new TextDecoder().decode(pt);
    });
  }
  function encryptRecordText(plain, pin) {
    var c = getWebCrypto();
    if (!c) return Promise.reject(new Error('WebCrypto unavailable'));
    return deriveRecordKey(pin, recordSaltBytes()).then(function (key) { return encryptWithKey(plain, key); });
  }
  function decryptRecordText(envStr, pin) {
    var c = getWebCrypto();
    if (!c) return Promise.reject(new Error('WebCrypto unavailable'));
    var o = JSON.parse(envStr);
    return deriveRecordKey(pin, b64ToBuf(o.salt)).then(function (key) { return decryptWithKey(envStr, key); });
  }
  function recordEncryptionStatus() {
    if (!getWebCrypto()) return 'not done — WebCrypto unavailable on this device';
    return recordCrypto.status;
  }
  function scheduleRecordReencrypt() {
    if (!recordCrypto.key) return;
    if (reencryptTimer) { reencryptPending = true; return; }
    reencryptTimer = setTimeout(function () {
      reencryptTimer = null;
      var again = reencryptPending;
      reencryptPending = false;
      persistEncryptedRecord();
      if (again) scheduleRecordReencrypt();
    }, 50);
  }
  function persistEncryptedRecord() {
    if (!recordCrypto.key) return Promise.resolve(false);
    var raw = '';
    try { raw = JSON.stringify(store.data); } catch (e) { return Promise.resolve(false); }
    return encryptWithKey(raw, recordCrypto.key).then(function (env) {
      try { localStorage.setItem(STORE_KEY, env); localStorage.removeItem(STORE_KEY + '_pending'); } catch (e) { /* keep in-memory copy */ }
      return true;
    }).catch(function () { return false; });
  }
  function migrateStoredRecord(storageKey, pin) {
    // WEB: never encrypt the stored record in a browser. If it is an
    // envelope (old Master PIN), decrypt it once with the given secret
    // and write it back as plaintext so the Client login in this browser
    // keeps working. Phone apps are untouched (isWebApp is false there).
    if (typeof isWebApp === 'function' && isWebApp()) {
      var rawW = null, pendingW = null;
      try { pendingW = localStorage.getItem(storageKey + '_pending'); rawW = localStorage.getItem(storageKey); } catch (e) { /* ignore */ }
      var sourceW = pendingW || rawW;
      if (!sourceW) { recordCrypto.key = null; recordCrypto.status = 'not encrypted (web)'; return Promise.resolve(false); }
      if (!isRecordEnvelope(sourceW)) {
        if (pendingW) { try { localStorage.setItem(storageKey, pendingW); localStorage.removeItem(storageKey + '_pending'); } catch (e) { /* ignore */ } }
        recordCrypto.key = null; recordCrypto.status = 'not encrypted (web)'; return Promise.resolve(true);
      }
      return decryptRecordText(sourceW, pin).then(function (pt) {
        try {
          localStorage.setItem(storageKey, pt);
          localStorage.removeItem(storageKey + '_pending');
          localStorage.removeItem(storageKey + '_enc_backup');
        } catch (e) { /* ignore */ }
        recordCrypto.key = null;
        recordCrypto.status = 'not encrypted (web)';
        return true;
      }).catch(function () { recordCrypto.status = 'failed'; return false; });
    }
    var c = getWebCrypto();
    if (!c) { recordCrypto.status = 'not done — WebCrypto unavailable on this device'; return Promise.resolve(false); }
    var pending = null, raw = null;
    try { pending = localStorage.getItem(storageKey + '_pending'); raw = localStorage.getItem(storageKey); } catch (e) { /* ignore */ }
    if (raw && isRecordEnvelope(raw) && !pending) {
      var saltB64 = null;
      try { saltB64 = JSON.parse(raw).salt; } catch (e) { saltB64 = null; }
      if (!saltB64) { recordCrypto.status = 'failed'; return Promise.resolve(false); }
      return deriveRecordKey(pin, b64ToBuf(saltB64)).then(function (k) {
        recordCrypto.key = k;
        return decryptWithKey(raw, k).then(function () { recordCrypto.status = 'encrypted'; return true; });
      }).catch(function () { recordCrypto.status = 'failed'; return false; });
    }
    var source = pending || raw;
    if (!source || isRecordEnvelope(source)) {
      return deriveRecordKey(pin, recordSaltBytes()).then(function (k) {
        recordCrypto.key = k;
        recordCrypto.status = 'not-migrated';
        return true;
      }).catch(function () { return false; });
    }
    try { localStorage.setItem(storageKey + '_enc_backup', source); } catch (e) { /* ignore */ }
    return deriveRecordKey(pin, recordSaltBytes()).then(function (k) {
      recordCrypto.key = k;
      return encryptWithKey(source, k).then(function (env) {
        return decryptWithKey(env, k).then(function (pt) {
          if (pt !== source) throw new Error('round-trip mismatch');
          try {
            localStorage.setItem(storageKey, env);
            localStorage.removeItem(storageKey + '_pending');
            localStorage.removeItem(storageKey + '_enc_backup');
          } catch (e) { /* ignore */ }
          recordCrypto.status = 'encrypted';
          return true;
        });
      });
    }).catch(function () { recordCrypto.status = 'failed'; return false; });
  }
  function rekeyStoredRecord(storageKey, oldPin, newPin) {
    // WEB: the stored record stays plaintext (see migrateStoredRecord) —
    // only decrypt an old envelope, never encrypt.
    if (typeof isWebApp === 'function' && isWebApp()) {
      var rawR = null, pendingR = null;
      try { pendingR = localStorage.getItem(storageKey + '_pending'); rawR = localStorage.getItem(storageKey); } catch (e) { /* ignore */ }
      var sourceR = pendingR || rawR;
      if (!sourceR) return Promise.resolve(false);
      if (!isRecordEnvelope(sourceR)) {
        if (pendingR) { try { localStorage.setItem(storageKey, pendingR); localStorage.removeItem(storageKey + '_pending'); } catch (e) { /* ignore */ } }
        recordCrypto.key = null; recordCrypto.status = 'not encrypted (web)'; return Promise.resolve(true);
      }
      return decryptRecordText(sourceR, oldPin).then(function (pt) {
        try {
          localStorage.setItem(storageKey, pt);
          localStorage.removeItem(storageKey + '_pending');
          localStorage.removeItem(storageKey + '_enc_backup');
        } catch (e) { /* ignore */ }
        recordCrypto.key = null;
        recordCrypto.status = 'not encrypted (web)';
        return true;
      }).catch(function () { recordCrypto.status = 'failed'; return false; });
    }
    var c = getWebCrypto();
    if (!c) { recordCrypto.status = 'not done — WebCrypto unavailable on this device'; return Promise.resolve(false); }
    var pending = null, raw = null;
    try { pending = localStorage.getItem(storageKey + '_pending'); raw = localStorage.getItem(storageKey); } catch (e) { /* ignore */ }
    var sourceP;
    if (pending) sourceP = Promise.resolve(pending);
    else if (raw && !isRecordEnvelope(raw)) sourceP = Promise.resolve(raw);
    else if (raw) sourceP = decryptRecordText(raw, oldPin);
    else sourceP = Promise.resolve(null);
    return sourceP.then(function (source) {
      if (!source) return false;
      try { localStorage.setItem(storageKey + '_enc_backup', source); } catch (e) { /* ignore */ }
      return deriveRecordKey(newPin, recordSaltBytes()).then(function (k) {
        return encryptWithKey(source, k).then(function (env) {
          return decryptWithKey(env, k).then(function (pt) {
            if (pt !== source) throw new Error('round-trip mismatch');
            try {
              localStorage.setItem(storageKey, env);
              localStorage.removeItem(storageKey + '_pending');
              localStorage.removeItem(storageKey + '_enc_backup');
            } catch (e) { /* ignore */ }
            if (storageKey === STORE_KEY) { recordCrypto.key = k; recordCrypto.status = 'encrypted'; }
            return true;
          });
        });
      });
    }).catch(function () { recordCrypto.status = 'failed'; return false; });
  }
  function migrateRecordEncryption(pin) { return migrateStoredRecord(STORE_KEY, pin); }
  function unlockRecordCrypto(pin) {
    if (!pin) return Promise.resolve(false);
    return migrateStoredRecord(STORE_KEY, pin).then(function (ok) {
      if (awaitingEncryptedRecord && recordCrypto.key) {
        var raw = null;
        try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
        if (raw && isRecordEnvelope(raw)) {
          return decryptWithKey(raw, recordCrypto.key).then(function (pt) {
            var parsed = null;
            try { parsed = JSON.parse(pt); } catch (e) { parsed = null; }
            if (parsed && Array.isArray(parsed.bookings)) {
              store.data = parsed;
              store.ensureSections();
              awaitingEncryptedRecord = false;
              renderAll();
              maybeLeaveAddaPick();
            }
            return ok;
          }).catch(function () { return ok; });
        }
        awaitingEncryptedRecord = false;
      }
      // WEB: the record was just written back as plaintext — load it,
      // because boot loaded only the default record for the envelope.
      if (awaitingEncryptedRecord && typeof isWebApp === 'function' && isWebApp()) {
        var rawW = null;
        try { rawW = localStorage.getItem(STORE_KEY); } catch (e) { rawW = null; }
        if (rawW && !isRecordEnvelope(rawW)) {
          var parsedW = null;
          try { parsedW = JSON.parse(rawW); } catch (e) { parsedW = null; }
          if (parsedW && Array.isArray(parsedW.bookings)) {
            store.data = parsedW;
            store.ensureSections();
            awaitingEncryptedRecord = false;
            renderAll();
            maybeLeaveAddaPick();
          }
        }
      }
      return ok;
    });
  }
  function maybeDecryptRecord() {
    if (!recordCrypto.key) return;
    var raw = pendingEncryptedRaw || null;
    if (!raw) { try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; } }
    if (!raw || !isRecordEnvelope(raw)) return;
    decryptWithKey(raw, recordCrypto.key).then(function (pt) {
      var parsed = null;
      try { parsed = JSON.parse(pt); } catch (e) { parsed = null; }
      if (parsed && Array.isArray(parsed.bookings)) {
        store.data = parsed;
        store.ensureSections();
        renderAll();
        maybeLeaveAddaPick();
      }
    }).catch(function () { /* stays empty until a PIN unlock */ });
  }
  // After a decrypt, if the adda-pick screen is showing but the real
  // record already has an adda chosen, go home.
  function maybeLeaveAddaPick() {
    if (APP_MODE !== 'client') return;
    var s = store.data && store.data.settings;
    if (s && s.myAddaId && $('addapick-screen') && !$('addapick-screen').hidden) showScreen('home');
  }

  /* ================= Adil Express data (POS_STUDY.md, 27 Nov 2026) ================= */
  var TERMINALS = ['Taj Complex (Main)', 'Sohrab Goth'];
  var ROUTE = 'Karachi To Rawalpindi';
  // 20 stops, exactly as in the Ticketing stop dropdown (§3 of the study).
  var STOPS = ['Chakwal', 'Balkasar', 'Talagang', 'Kalarkahar', 'Bhera', 'Salam',
    'Faisalabad', 'Shorkot', 'Multan', 'Rawalpindi (Main)', 'Pindi Gheb',
    'Mianwali', 'Khanewal', 'Abdul Hakeem', 'Toba', 'Gojra', 'Sialmor',
    'Lillah inter change', 'Chakri interchange', 'Pindi Bhattian'];
  // Return route (owner, 27 Nov 2026): the bus comes back the same road,
  // same 4 departure times both ways. Return stops = the forward stops in
  // reverse, minus Rawalpindi (Main) itself, plus Karachi as the final stop.
  var RETURN_STOPS = STOPS.slice().reverse().filter(function (s) { return s !== 'Rawalpindi (Main)'; }).concat(['Karachi']);
  var ROUTES = [
    { id: 'khi-rwp', name: 'Karachi To Rawalpindi', stops: STOPS },
    { id: 'rwp-khi', name: 'Rawalpindi To Karachi', stops: RETURN_STOPS }
  ];
  function routeByName(name) {
    var r = null;
    ROUTES.forEach(function (x) { if (x.name === name) r = x; });
    return r || ROUTES[0];
  }
  function routeStops(name) { return routeByName(name).stops; }
  // Departures, 27 Nov (Taj Complex view; Sohrab Goth same times/counts).
  // Fares shown here are for Rawalpindi (Main); per-stop fares come from
  // getFare() below.
  var DEPARTURES = [
    { time: '09:00', busType: 'Luxury 49', places: 49, online: 'Blocked' },
    { time: '13:00', busType: 'Sleeper', places: 30, online: 'Blocked' },
    { time: '15:00', busType: 'Luxury 49', places: 49, online: 'Active' },
    { time: '18:00', busType: 'Business Class Sleeper', places: 40, online: 'Active' }
  ];
  var BUS_TYPES = ['Luxury 49', 'Sleeper', 'Business Class Sleeper'];
  // FARES — key: busType + '|' + stop -> { fare, verified }.
  // VERIFIED fares only (settled page reads in the study, §3):
  //   Luxury 49: Rawalpindi 7,000 / Multan 7,000 / Chakwal 6,500
  //   Sleeper:   Rawalpindi 14,000 / Multan 8,500 / Faisalabad 8,500 / Chakwal 8,500
  //   Business Class Sleeper: Rawalpindi 14,000
  // PROVISIONAL fares (never present as verified): the study's fast
  // automated pass suggested Rs 6,500 for several other Luxury stops but
  // was unreliable (fare updates lag selection), so every other stop
  // defaults to the Luxury 6,500 / Sleeper 8,500 pattern as a
  // PROVISIONAL fare, and Business other stops to 14,000 (the only
  // Business data point). The UI marks these "(provisional)" and the
  // fare-change table says so; confirm them at the counter before relying
  // on them.
  var VERIFIED_FARES = {
    'Luxury 49|Rawalpindi (Main)': 7000,
    'Luxury 49|Multan': 7000,
    'Luxury 49|Chakwal': 6500,
    'Sleeper|Rawalpindi (Main)': 14000,
    'Sleeper|Multan': 8500,
    'Sleeper|Faisalabad': 8500,
    'Sleeper|Chakwal': 8500,
    'Business Class Sleeper|Rawalpindi (Main)': 14000
  };
  var PROVISIONAL_DEFAULT = { 'Luxury 49': 6500, 'Sleeper': 8500, 'Business Class Sleeper': 14000 };
  // Return end-to-end fare = mirror of the verified forward end-to-end
  // fare (owner: same road back, same times). PROVISIONAL until the owner
  // confirms return fares — intermediate return stops have no verified
  // fare at all, because the distance from Rawalpindi differs from the
  // distance from Karachi (e.g. Chakwal is near Rawalpindi, far from
  // Karachi), so they must NOT inherit the forward fare for the same stop.
  var RETURN_END_FARE = { 'Luxury 49': 7000, 'Sleeper': 14000, 'Business Class Sleeper': 14000 };
  function getFare(busType, stop, routeName) {
    var key = busType + '|' + stop;
    // A fare changed in the app overrides the seed (verified or not).
    var ov = store.data && store.data.fares && store.data.fares[key];
    if (ov && typeof ov.fare === 'number') return { fare: ov.fare, verified: !!ov.verified };
    if (routeName === 'Rawalpindi To Karachi') {
      if (stop === 'Karachi') return { fare: RETURN_END_FARE[busType] || 0, verified: false };
      return { fare: PROVISIONAL_DEFAULT[busType] || 0, verified: false };
    }
    if (Object.prototype.hasOwnProperty.call(VERIFIED_FARES, key)) {
      return { fare: VERIFIED_FARES[key], verified: true };
    }
    return { fare: PROVISIONAL_DEFAULT[busType] || 0, verified: false };
  }
  function allFares() {
    // Every bus type x stop, with overrides applied; verified flag kept.
    var out = [];
    BUS_TYPES.forEach(function (bt) {
      STOPS.forEach(function (st) {
        var f = getFare(bt, st);
        out.push({ busType: bt, stop: st, fare: f.fare, verified: f.verified });
      });
    });
    return out;
  }

  /* ================= Seat maps (study §4) =================
   * Luxury 49: 49 seats, 2+2. Rows of 4 (4,3 | 2,1 … 44,43 | 42,41),
   * last row 5 seats (49,48,47,46,45). Plain number labels.
   * Sleeper 30: 3 per row x 10 rows, alternating UP / Down:
   *   row 1 = 3 UP, 2 UP, 1 UP; row 2 = 6 Down, 5 Down, 4 Down; …
   *   row 10 = 30 Down, 29 Down, 28 Down.
   * Business Class Sleeper 40: 30 berths in 3 columns (1 left, 2 right)
   * x 10 rows, alternating DWON (spelled "DWON" on the POS map) / UP;
   * then a back row of rooms: 31–35 D.ROOM, 36–40 U.ROOM.
   * Each seat: { id, label, kind: 'seat'|'room' }. Rows are arrays of
   * seats or the string 'aisle' (Luxury) / 'gap' (Business left/right). */
  function buildLuxurySeats() {
    var rows = [];
    for (var r = 0; r < 11; r++) {
      var b = r * 4;
      rows.push([
        { id: String(b + 4), label: String(b + 4), kind: 'seat' },
        { id: String(b + 3), label: String(b + 3), kind: 'seat' },
        'aisle',
        { id: String(b + 2), label: String(b + 2), kind: 'seat' },
        { id: String(b + 1), label: String(b + 1), kind: 'seat' }
      ]);
    }
    rows.push([
      { id: '49', label: '49', kind: 'seat' },
      { id: '48', label: '48', kind: 'seat' },
      { id: '47', label: '47', kind: 'seat' },
      { id: '46', label: '46', kind: 'seat' },
      { id: '45', label: '45', kind: 'seat' }
    ]);
    return rows;
  }
  function buildSleeperSeats() {
    var rows = [];
    for (var r = 0; r < 10; r++) {
      var b = r * 3;
      var suf = (r % 2 === 0) ? 'UP' : 'Down';
      rows.push([
        { id: (b + 3) + ' ' + suf, label: (b + 3) + ' ' + suf, kind: 'seat' },
        { id: (b + 2) + ' ' + suf, label: (b + 2) + ' ' + suf, kind: 'seat' },
        { id: (b + 1) + ' ' + suf, label: (b + 1) + ' ' + suf, kind: 'seat' }
      ]);
    }
    return rows;
  }
  function buildBusinessSeats() {
    var rows = [];
    for (var r = 0; r < 10; r++) {
      var b = r * 3;
      var suf = (r % 2 === 0) ? 'DWON' : 'UP';
      rows.push([
        { id: (b + 1) + ' ' + suf, label: (b + 1) + ' ' + suf, kind: 'seat' },
        'gap',
        { id: (b + 2) + ' ' + suf, label: (b + 2) + ' ' + suf, kind: 'seat' },
        { id: (b + 3) + ' ' + suf, label: (b + 3) + ' ' + suf, kind: 'seat' }
      ]);
    }
    // Back row of rooms: 31–35 D.ROOM, 36–40 U.ROOM.
    var dRoom = [], uRoom = [];
    for (var i = 31; i <= 35; i++) dRoom.push({ id: i + ' D.ROOM', label: i + ' D.ROOM', kind: 'room' });
    for (var j = 36; j <= 40; j++) uRoom.push({ id: j + ' U.ROOM', label: j + ' U.ROOM', kind: 'room' });
    rows.push(dRoom);
    rows.push(uRoom);
    return rows;
  }
  function buildSeatMap(busType) {
    if (busType === 'Luxury 49') return buildLuxurySeats();
    if (busType === 'Sleeper') return buildSleeperSeats();
    return buildBusinessSeats();
  }
  function seatCount(busType) {
    var n = 0;
    buildSeatMap(busType).forEach(function (row) {
      row.forEach(function (c) { if (c && c !== 'aisle' && c !== 'gap') n++; });
    });
    return n;
  }
  function allSeatIds(busType) {
    var ids = [];
    buildSeatMap(busType).forEach(function (row) {
      row.forEach(function (c) { if (c && c !== 'aisle' && c !== 'gap') ids.push(c.id); });
    });
    return ids;
  }
  // Demo occupancy for the seat map (from the study's 27 Nov counts —
  // NOT live data; local bookings add on top, per date+time).
  // 15:00 Luxury: Issued 2, Reserved 10, Left 37 (preview 02).
  // 18:00 Business: Issued 5 (18,22,23,24,30 — the study's verified
  // example), Reserved 12, Left 23. 09:00 / 13:00: Issued 0, Reserved 0.
  var DEMO_OCCUPANCY = {
    '09:00': { issued: [], reserved: [] },
    '13:00': { issued: [], reserved: [] },
    '15:00': { issued: ['3', '4'], reserved: ['5', '6', '9', '10', '13', '14', '17', '18', '21', '22'] },
    '18:00': { issued: ['18 UP', '22 UP', '23 UP', '24 UP', '30 UP'],
      reserved: ['2 DWON', '3 DWON', '5 UP', '7 DWON', '9 DWON', '11 UP', '13 DWON', '15 DWON', '17 UP', '26 DWON', '27 DWON', '29 UP'] }
  };
  // Occupancy for one departure+date+route: demo seed + local bookings.
  // Local Confirmed bookings count as issued, Reserved as reserved.
  // The route matters: the 09:00 Karachi bus and the 09:00 Rawalpindi bus
  // are DIFFERENT buses, so a forward booking must never block a return
  // seat (and vice versa). Bookings with no route field are treated as
  // forward (every booking made before the return route existed was one).
  // issuedBy/reservedBy map seat -> addaId, for the per-adda seat colours.
  function occupancyFor(dateStr, time, routeName) {
    var route = routeName || 'Karachi To Rawalpindi';
    var demo = route === 'Karachi To Rawalpindi'
      ? (DEMO_OCCUPANCY[time] || { issued: [], reserved: [] })
      : { issued: [], reserved: [] };
    var issued = demo.issued.slice(), reserved = demo.reserved.slice();
    var issuedBy = {}, reservedBy = {};
    demo.issued.forEach(function (s) { issuedBy[s] = ''; });
    demo.reserved.forEach(function (s) { reservedBy[s] = ''; });
    (store.data.bookings || []).forEach(function (b) {
      if (b.date !== dateStr || b.time !== time) return;
      if ((b.route || 'Karachi To Rawalpindi') !== route) return;
      if (b.status === 'Confirmed') {
        if (issued.indexOf(b.seat) === -1) issued.push(b.seat);
        // A real booking overrides the demo seed's colour (demo has no adda).
        if (b.addaId) issuedBy[b.seat] = b.addaId;
      }
      if (b.status === 'Reserved' && reserved.indexOf(b.seat) === -1 && issued.indexOf(b.seat) === -1) { reserved.push(b.seat); reservedBy[b.seat] = b.addaId || ''; }
    });
    var dep = null;
    DEPARTURES.forEach(function (d) { if (d.time === time) dep = d; });
    var total = dep ? dep.places : issued.length + reserved.length;
    return { issued: issued, reserved: reserved, left: Math.max(0, total - issued.length - reserved.length), total: total, issuedBy: issuedBy, reservedBy: reservedBy };
  }

  // Per-adda seat colours (owner, 27 Nov 2026): a booked seat takes the
  // colour of the adda that booked it, so the seat map shows at a glance
  // who booked what. The colour is derived from the adda id, so every
  // adda — including ones added later — gets a stable colour with no
  // setup. Counter/demo bookings (no adda) keep the old pink.
  var ADDA_PALETTE = ['#0f766e', '#b45309', '#6d28d9', '#15803d', '#1d4ed8', '#be123c', '#c2410c', '#0369a1', '#4d7c0f', '#475569'];
  function addaColor(addaId) {
    if (!addaId) return '#d63384';
    var h = 0;
    for (var i = 0; i < addaId.length; i++) h = (h * 31 + addaId.charCodeAt(i)) >>> 0;
    return ADDA_PALETTE[h % ADDA_PALETTE.length];
  }

  /* ================= Store (single local record) ================= */
  function seedAddas() {
    return [
      { id: 'taj-main', name: 'Taj Complex (Main)', city: 'Karachi', address: 'Taj Complex, Sadar, Karachi', phone: '0300-1530095', series: 'AX-TJ', nextNo: 1, active: true },
      { id: 'sohrab-goth', name: 'Sohrab Goth', city: 'Karachi', address: 'Sohrab Goth, Karachi', phone: '0300-1530096', series: 'AX-SG', nextNo: 1, active: true },
      { id: 'rwp-pirwadhai', name: 'Rawalpindi', city: 'Rawalpindi', address: 'Pirwadhai, Rawalpindi', phone: '0300-1520095', series: 'AX-RW', nextNo: 1, active: true },
      { id: 'chakwal', name: 'Chakwal', city: 'Chakwal', address: 'Chakwal', phone: '0300-1510095', series: 'AX-CK', nextNo: 1, active: true },
      { id: 'talagang', name: 'Talagang', city: 'Talagang', address: 'Talagang', phone: '0300-8283095', series: 'AX-TG', nextNo: 1, active: true }
    ];
  }
  function defaultSettings() {
    return {
      online: { enabled: false, serverUrl: '', lastSync: '' },
      smsChannel: 'sms',
      refund: { fullHours: 12, partialPercent: 50 },
      myAddaId: ''
    };
  }
  function defaultRecord() {
    return {
      v: 1, app: 'Adil Express', version: '2.0.0', bookings: [], fares: {},
      addas: seedAddas(), cargo: [], smsOutbox: [], busAlerts: [], expenses: [],
      settings: defaultSettings(),
      meta: { createdAt: todayStr(), lastUpdated: todayStr() }
    };
  }
  var store = {
    data: null,
    load: function () {
      var raw = null;
      try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
      if (!raw) return defaultRecord();
      if (isRecordEnvelope(raw)) { pendingEncryptedRaw = raw; awaitingEncryptedRecord = true; return defaultRecord(); }
      try {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.bookings)) {
          this.data = p;
          this.ensureSections();
          return this.data;
        }
      } catch (e) { /* corrupted: fall through to empty */ }
      return defaultRecord();
    },
    save: function () {
      var raw = '';
      try { raw = JSON.stringify(this.data); } catch (e) { raw = ''; }
      if (!raw) return;
      try {
        var cur = localStorage.getItem(STORE_KEY);
        // Never overwrite an encrypted record with plaintext while the
        // record key is unavailable (e.g. after a biometric unlock):
        // park the newer plaintext as _pending and let the next PIN
        // unlock merge + re-encrypt it.
        if (cur && isRecordEnvelope(cur) && !recordCrypto.key) {
          localStorage.setItem(STORE_KEY + '_pending', raw);
        } else {
          localStorage.removeItem(STORE_KEY + '_pending');
          localStorage.setItem(STORE_KEY, raw);
        }
      } catch (e) { /* keep in-memory copy */ }
      if (this.data.meta) this.data.meta.lastUpdated = todayStr();
      scheduleRecordReencrypt();
    },
    ensureSections: function () {
      var d = this.data;
      if (!d.meta) d.meta = { createdAt: todayStr(), lastUpdated: todayStr() };
      if (!Array.isArray(d.bookings)) d.bookings = [];
      if (!d.fares || typeof d.fares !== 'object') d.fares = {};
      // v2 sections (backfilled for v1 records).
      if (!Array.isArray(d.addas) || d.addas.length === 0) d.addas = seedAddas();
      if (!Array.isArray(d.cargo)) d.cargo = [];
      if (!Array.isArray(d.smsOutbox)) d.smsOutbox = [];
      if (!Array.isArray(d.busAlerts)) d.busAlerts = [];
      if (!Array.isArray(d.expenses)) d.expenses = [];
      if (!d.settings || typeof d.settings !== 'object') d.settings = defaultSettings();
      if (!d.settings.online || typeof d.settings.online !== 'object') d.settings.online = { enabled: false, serverUrl: '', lastSync: '' };
      if (typeof d.settings.online.enabled !== 'boolean') d.settings.online.enabled = !!d.settings.online.enabled;
      if (typeof d.settings.online.serverUrl !== 'string') d.settings.online.serverUrl = '';
      if (typeof d.settings.online.lastSync !== 'string') d.settings.online.lastSync = '';
      if (typeof d.settings.smsChannel !== 'string') d.settings.smsChannel = 'sms';
      if (!d.settings.refund || typeof d.settings.refund !== 'object') d.settings.refund = { fullHours: 12, partialPercent: 50 };
      if (typeof d.settings.refund.fullHours !== 'number') d.settings.refund.fullHours = 12;
      if (typeof d.settings.refund.partialPercent !== 'number') d.settings.refund.partialPercent = 50;
      if (typeof d.settings.myAddaId !== 'string') d.settings.myAddaId = '';
      d.version = '2.0.0';
    }
  };

  /* ================= Bookings ================= */
  function newRef() {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var s = 'AX';
    for (var i = 0; i < 10; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }
  function moneyLines(fare, discount, addFare) {
    var total = (fare || 0) + (addFare || 0);
    var net = Math.max(0, total - (discount || 0));
    return { total: total, net: net };
  }
  function saveBooking(b) {
    store.data.bookings.push(b);
    store.save();
    return b;
  }
  function findBookingByRef(ref) {
    var r = String(ref || '').trim().toUpperCase();
    var found = null;
    (store.data.bookings || []).forEach(function (b) { if (String(b.ref).toUpperCase() === r) found = b; });
    return found;
  }
  function findBookingsByPhone(phone) {
    var p = String(phone || '').replace(/[^0-9]/g, '');
    if (!p) return [];
    return (store.data.bookings || []).filter(function (b) {
      return String(b.phone || '').replace(/[^0-9]/g, '') === p;
    });
  }
  function setFare(busType, stop, newFare) {
    var key = busType + '|' + stop;
    var wasVerified = !!VERIFIED_FARES[key];
    store.data.fares[key] = { fare: newFare, verified: wasVerified };
    store.save();
  }
  function ticketText(b) {
    var lines = [];
    lines.push('ADIL EXPRESS');
    lines.push('FUTURE BUS & CARGO BUSINESS');
    lines.push('Adil Express, (0300)-153-0095');
    lines.push('Ticket No. ' + b.ref);
    lines.push('Departure ' + b.date + ' / ' + b.time);
    lines.push('Route ' + (b.route || ROUTE));
    lines.push('To ' + b.stop);
    lines.push('Bus Number ' + (b.busNo || '-'));
    lines.push('Seat No. ' + b.seat);
    lines.push('Name ' + (b.name || '-'));
    lines.push('CNIC ' + (b.cnic || '-'));
    lines.push('Mobile ' + (b.phone || '-'));
    lines.push('Total Amount ' + b.total);
    lines.push('Ext Load (Rs) ' + (b.addFare ? b.addFare : '-'));
    lines.push('Discount ' + b.discount);
    lines.push('Net Amount ' + b.net.toFixed(2));
    lines.push('Status ' + b.status);
    lines.push('Print Time ' + b.printTime);
    lines.push('Operator ' + b.operator);
    lines.push('ADIL EXPRESS — Karachi 03001530095, Talagang 03008283095, Chakwal 03001510095, Rawalpindi 03001520095');
    lines.push('Buy Tickets Call 0321-5858582');
    return lines.join('\n');
  }

  /* ================= v2 helpers: addas, SMS, QR, cancellation ================= */
  function uid() {
    return 'ID' + Date.now().toString(36).toUpperCase() + Math.random().toString(16).slice(2, 8).toUpperCase();
  }
  function appSettings() {
    store.ensureSections();
    return store.data.settings;
  }
  function addaById(id) {
    if (!id) return null;
    var found = null;
    (store.data.addas || []).forEach(function (a) { if (a.id === id) found = a; });
    return found;
  }
  function myAdda() {
    var s = store.data && store.data.settings;
    if (!s || !s.myAddaId) return null;
    return addaById(s.myAddaId);
  }
  function nextBookingNo(addaId) {
    var a = addaById(addaId);
    if (!a) return '';
    var n = (typeof a.nextNo === 'number' && a.nextNo > 0) ? a.nextNo : 1;
    a.nextNo = n + 1;
    return (a.series || 'AX') + '-' + String(n).padStart(4, '0');
  }
  function isCancelled(b) { return !!b && b.status === 'Cancelled'; }
  function departureMs(dateStr, timeStr) {
    var dp = String(dateStr || '').split('-'), tp = String(timeStr || '').split(':');
    if (dp.length !== 3 || tp.length < 2) return NaN;
    return new Date(+dp[0], +dp[1] - 1, +dp[2], +tp[0], +tp[1]).getTime();
  }
  // ---- SMS (auto, from ONE master number 0321-5858582) ----
  function smsPlugin() {
    try {
      var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SmsSender;
      return (P && typeof P.send === 'function') ? P : null;
    } catch (e) { return null; }
  }
  function trySendSms(entry) {
    if (APP_MODE !== 'master' || !entry || entry.status !== 'queued') return;
    var P = smsPlugin();
    if (!P) return; // stays queued until the Master app can send
    try {
      P.send({ to: entry.to, text: entry.text }).then(function () {
        entry.status = 'sent';
        entry.sentAt = new Date().toISOString();
        store.save();
        if ($('sms-screen') && !$('sms-screen').hidden) renderSms();
      }).catch(function () { /* stays queued */ });
    } catch (e) { /* stays queued */ }
  }
  function queueSms(to, text, kind) {
    var s = appSettings();
    if (s.smsChannel === 'off' || !to) return null;
    var entry = {
      id: uid(), to: String(to), text: String(text || ''), kind: kind || 'info',
      status: 'queued', createdAt: new Date().toISOString(), sentAt: ''
    };
    store.data.smsOutbox.push(entry);
    store.save();
    trySendSms(entry);
    return entry;
  }
  function sendQueuedSms() {
    if (APP_MODE !== 'master') return 0;
    var n = 0;
    (store.data.smsOutbox || []).forEach(function (e) {
      if (e.status === 'queued') { n++; trySendSms(e); }
    });
    return n;
  }
  function bookingSmsText(b) {
    return 'Adil Express: Booking Confirmed. Ref ' + b.ref + ', ' + b.date + ' ' + b.time +
      ', Karachi to ' + b.stop + ', Seat ' + b.seat + ', Fare Rs ' + b.net +
      '. Bus: ' + b.busType + '. Helpline 0321-5858582';
  }
  // ---- Offline QR ticket payload ----
  function qrPayload(b) {
    var base = 'AXQR1|' + b.ref + '|' + b.date + '|' + b.time + '|' + b.busType + '|' + b.seat + '|' + b.net;
    var check = sha256(base + '|' + 'ADIL-EXPRESS-QR-2026').slice(0, 8);
    return base + '|' + check;
  }
  function parseQrPayload(text) {
    var t = String(text || '').trim();
    if (t.indexOf('AXQR1|') !== 0) return null;
    var parts = t.split('|');
    if (parts.length !== 8) return null;
    var base = parts.slice(0, 7).join('|');
    var check = sha256(base + '|' + 'ADIL-EXPRESS-QR-2026').slice(0, 8);
    if (check !== parts[7]) return null;
    return { ref: parts[1], date: parts[2], time: parts[3], busType: parts[4], seat: parts[5], net: num(parts[6], 0) };
  }
  // ---- Cancellation (Reserved = release, Confirmed = refund per Master settings) ----
  function cancelBooking(ref) {
    var b = findBookingByRef(ref);
    if (!b || isCancelled(b)) return null;
    var refund = 0;
    if (b.status === 'Confirmed') {
      var s = appSettings();
      var depMs = departureMs(b.date, b.time);
      var hoursLeft = isNaN(depMs) ? 0 : (depMs - Date.now()) / 3600000;
      if (hoursLeft >= s.refund.fullHours) refund = b.net || 0;
      else refund = Math.round((b.net || 0) * s.refund.partialPercent / 100);
    }
    b.status = 'Cancelled';
    b.cancelledAt = new Date().toISOString();
    b.refundAmount = refund;
    b.updatedAt = new Date().toISOString();
    b.synced = false;
    store.save();
    queueSms(b.phone, 'Adil Express: Booking ' + b.ref + ' cancelled. Refund Rs ' + refund + '. Helpline 0321-5858582', 'cancel');
    return { ok: true, refund: refund, booking: b };
  }

  /* ================= Screens / nav ================= */
  var state = {
    terminal: TERMINALS[0], route: 'Karachi To Rawalpindi', stop: 'Rawalpindi (Main)', date: todayStr(), depTime: '15:00',
    seat: null, ticketRef: null, fareBus: 'Luxury 49', fareStop: 'Rawalpindi (Main)',
    editingAddaId: null, repMode: 'daily', biltyNo: null,
    voucherAddaId: '', voucherDate: '', dvoucherAddaId: '', dvoucherDate: '', dvoucherTime: '', dvoucherRoute: '', bdStream: null, bdTimer: null
  };
  var SCREENS = ['home-screen', 'seat-screen', 'pax-screen', 'ticket-screen', 'bookings-screen', 'fetch-screen', 'fare-screen', 'menu-screen', 'settings-screen', 'about-screen',
    'dashboard-screen', 'addas-screen', 'loyalty-screen', 'reports-screen', 'cargo-screen', 'bilty-screen', 'raste-screen', 'boarding-screen', 'online-screen', 'sms-screen', 'busalert-screen', 'closing-screen', 'voucher-screen', 'dvoucher-screen', 'hisab-screen', 'addapick-screen'];
  var NAV_FOR = { 'home-screen': 'home', 'bookings-screen': 'bookings', 'fetch-screen': 'fetch', 'menu-screen': 'menu', 'dashboard-screen': 'dashboard', 'cargo-screen': 'cargo' };
  var MASTER_ONLY = { dashboard: 1, addas: 1, loyalty: 1, reports: 1, sms: 1, busalert: 1 };
  var CLIENT_ONLY = { raste: 1, boarding: 1, hisab: 1, addapick: 1 };

  function showScreen(name) {
    // Hard gate: no screen opens without a valid key, even if called
    // directly — the registration screen takes over instead.
    // (Web version: the adda login is the gate instead of the key.)
    if (typeof REG_MODE !== 'undefined' && REG_MODE && !regValid() && !isWebClient()) { lockApp(); return; }
    if (!unlocked) { lockApp(); return; }
    // Mode guard: Master-only / Client-only screens.
    if (MASTER_ONLY[name] && APP_MODE !== 'master') { toast('Ye sirf Master app mein hai.'); return; }
    if (CLIENT_ONLY[name] && APP_MODE !== 'client') { toast('Ye sirf Client app mein hai.'); return; }
    if (name !== 'boarding') stopBoardingCamera();
    var id = name + '-screen';
    SCREENS.forEach(function (s) { hide($(s)); });
    show($(id));
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', NAV_FOR[id] === b.getAttribute('data-nav'));
    });
    if (name === 'home') renderHome();
    if (name === 'seat') renderSeatMap();
    if (name === 'bookings') renderBookings();
    if (name === 'fare') renderFare();
    if (name === 'about') renderAbout();
    if (name === 'settings') renderSettings();
    if (name === 'dashboard') renderDashboard();
    if (name === 'addas') renderAddas();
    if (name === 'loyalty') renderLoyalty();
    if (name === 'reports') renderReports();
    if (name === 'cargo') renderCargo();
    if (name === 'raste') renderRaste();
    if (name === 'boarding') renderBoarding();
    if (name === 'online') renderOnline();
    if (name === 'sms') renderSms();
    if (name === 'busalert') renderBusAlerts();
    if (name === 'closing') renderClosing();
    if (name === 'dvoucher') renderDriverVoucherList();
    if (name === 'hisab') renderHisab();
    if (name === 'addapick') renderAddaPick();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }

  function renderAll() {
    renderKeyLine();
    applyModeUi();
    if ($('app') && !$('app').hidden) {
      renderHome();
      if ($('seat-screen') && !$('seat-screen').hidden) renderSeatMap();
      if ($('bookings-screen') && !$('bookings-screen').hidden) renderBookings();
      if ($('fare-screen') && !$('fare-screen').hidden) renderFare();
      if ($('dashboard-screen') && !$('dashboard-screen').hidden) renderDashboard();
      if ($('addas-screen') && !$('addas-screen').hidden) renderAddas();
      if ($('reports-screen') && !$('reports-screen').hidden) renderReports();
      if ($('cargo-screen') && !$('cargo-screen').hidden) renderCargo();
      if ($('boarding-screen') && !$('boarding-screen').hidden) renderBoarding();
      if ($('online-screen') && !$('online-screen').hidden) renderOnline();
      if ($('sms-screen') && !$('sms-screen').hidden) renderSms();
      if ($('busalert-screen') && !$('busalert-screen').hidden) renderBusAlerts();
      if ($('closing-screen') && !$('closing-screen').hidden) renderClosing();
      if ($('hisab-screen') && !$('hisab-screen').hidden) renderHisab();
      if ($('addapick-screen') && !$('addapick-screen').hidden) renderAddaPick();
      if ($('settings-screen') && !$('settings-screen').hidden) renderSettings();
    }
  }

  /* ================= Date / time formatting ================= */
  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function fmtDateShort(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return dateStr || '';
    return (+p[2]) + ' ' + MONTHS_SHORT[+p[1] - 1] + ' ' + p[0];
  }
  function fmtDateLong(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return dateStr || '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return DAYS_LONG[d.getDay()] + ', ' + (+p[2]) + ' ' + MONTHS_LONG[+p[1] - 1] + ' ' + p[0];
  }
  function time12(hhmm) {
    var p = String(hhmm || '').split(':');
    var h = parseInt(p[0], 10), m = p[1] || '00';
    if (isNaN(h)) return hhmm;
    var ap = h >= 12 ? 'pm' : 'am';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return String(h12).padStart(2, '0') + ':' + m + ' ' + ap;
  }
  function fmtPrintTime(d) {
    d = d || new Date();
    var h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
    var ap = h >= 12 ? 'pm' : 'am';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return MONTHS_SHORT[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() + ' ' + String(h12).padStart(2, '0') + ':' + m + ' ' + ap;
  }
  function greeting() {
    var h = new Date().getHours();
    if (h < 12) return 'Good morning, Haji';
    if (h < 17) return 'Good afternoon, Haji';
    return 'Good evening, Haji';
  }
  function depFor(time) {
    var found = null;
    DEPARTURES.forEach(function (d) { if (d.time === time) found = d; });
    return found;
  }

  /* ================= Home / New Booking ================= */
  function renderHome() {
    var g = $('home-date-line');
    if (g) g.textContent = greeting() + ' · ' + fmtDateLong(state.date) + ' · ' + state.terminal;
    var routeSel = $('f-route');
    if (routeSel) routeSel.value = state.route;
    var stopSel = $('f-stop');
    if (stopSel) {
      // Rebuilt on every render: the stop list depends on the route.
      stopSel.innerHTML = routeStops(state.route).map(function (s) { return '<option' + (s === state.stop ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
      stopSel.value = state.stop;
    }
    var termSel = $('f-terminal');
    if (termSel) termSel.value = state.terminal;
    var dateInput = $('f-date');
    if (dateInput && !dateInput.value) dateInput.value = state.date;
    renderScheduleList();
  }
  function renderScheduleList() {
    var list = $('schedule-list');
    if (!list) return;
    var html = '';
    DEPARTURES.forEach(function (d) {
      var f = getFare(d.busType, state.stop, state.route);
      var occ = occupancyFor(state.date, d.time, state.route);
      html += '<div class="trip' + (state.depTime === d.time ? ' selected' : '') + '" data-time="' + d.time + '">' +
        '<div><div class="time">' + d.time + '</div><div class="bus">' + esc(d.busType) + ' &middot; ' + d.places + (d.busType === 'Business Class Sleeper' ? ' places' : ' seats') + ' &middot; ' + occ.left + ' left</div></div>' +
        '<div><div class="fare">' + rs(f.fare) + '</div><span class="chip ' + (d.online === 'Active' ? 'active' : 'blocked') + '">Online: ' + d.online + '</span></div>' +
        '</div>';
    });
    list.innerHTML = html;
    var dep = depFor(state.depTime);
    var leftEl = $('f-seats-left');
    if (leftEl && dep) {
      var occ = occupancyFor(state.date, state.depTime, state.route);
      leftEl.value = occ.left + ' / ' + occ.total;
    }
    var note = $('fare-note');
    if (note && dep) {
      var f = getFare(dep.busType, state.stop, state.route);
      if (!f.verified) {
        note.textContent = 'Fare for this stop is provisional (not verified in the counter) — confirm at the counter.';
        show(note);
      } else {
        note.textContent = '';
        hide(note);
      }
    }
  }

  /* ================= Seat map ================= */
  function renderSeatMap() {
    var dep = depFor(state.depTime);
    if (!dep) return;
    var f = getFare(dep.busType, state.stop, state.route);
    var occ = occupancyFor(state.date, state.depTime, state.route);
    $('seat-title').textContent = dep.busType + ' — ' + dep.places + (dep.busType === 'Business Class Sleeper' ? ' places' : ' seats');
    $('seat-meta').textContent = dep.time + ' departure · ' + fmtDateShort(state.date) + ' · ' + state.terminal + ' · ' + state.route + ' · ' + state.stop;
    $('seat-issued').textContent = occ.issued.length;
    $('seat-reserved').textContent = occ.reserved.length;
    $('seat-left').textContent = occ.left;
    $('seat-fare').textContent = rs(f.fare) + (f.verified ? '' : ' (provisional)');
    var rows = buildSeatMap(dep.busType);
    var html = '';
    rows.forEach(function (row) {
      html += '<div class="srow">';
      row.forEach(function (cell) {
        if (cell === 'aisle' || cell === 'gap') { html += '<div class="aisle"></div>'; return; }
        var st = 'avail';
        if (occ.issued.indexOf(cell.id) !== -1) st = 'issued';
        else if (occ.reserved.indexOf(cell.id) !== -1) st = 'reserved';
        else if (state.seat === cell.id) st = 'selected';
        var inner = esc(cell.label);
        if (st === 'reserved') inner = '<svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6z"/></svg>';
        // Issued seats take the booking adda's colour; counter/demo
        // bookings (no adda) keep the pink .issued class.
        var sty = '';
        if (st === 'issued') {
          var aid = occ.issuedBy[cell.id];
          if (aid) { var col = addaColor(aid); sty = ' style="background:' + col + ';border-color:' + col + '"'; }
        }
        html += '<div class="seat' + (st === 'avail' ? '' : ' ' + st) + (cell.kind === 'room' ? ' room' : '') + '" data-seat="' + esc(cell.id) + '"' + sty + '>' + inner + '</div>';
      });
      html += '</div>';
    });
    $('seat-bus').innerHTML = html;
    // Legend: one colour chip per active adda, so the seat map reads at a
    // glance. Colours are derived from the adda id (addaColor).
    var al = $('adda-legend');
    if (al) {
      var chips = '';
      (store.data.addas || []).filter(function (a) { return a.active !== false; }).forEach(function (a) {
        var c = addaColor(a.id);
        chips += '<span><i class="sw" style="background:' + c + ';border-color:' + c + '"></i>' + esc(a.name) + '</span>';
      });
      al.innerHTML = chips;
    }
    var btn = $('seat-continue-btn');
    btn.textContent = state.seat ? ('Seat ' + state.seat + ' Selected · Continue →') : 'Select a seat to continue';
    var note = $('seat-lock-note');
    if (note) {
      note.textContent = APP_MODE === 'client'
        ? 'Aap sirf apni seats change kar sakte hain. Booked seat par tap karein to booking ki tafseel nazar ayegi.'
        : 'Booked seat par tap karein to booking ki tafseel nazar ayegi.';
    }
    hide($('seat-info'));
  }
  function showSeatInfo(seatId) {
    var info = $('seat-info');
    if (!info) return;
    var found = null;
    (store.data.bookings || []).forEach(function (b) {
      if (b.date === state.date && b.time === state.depTime && (b.route || 'Karachi To Rawalpindi') === state.route && b.seat === seatId && !isCancelled(b)) found = b;
    });
    if (found) {
      var a = addaById(found.addaId);
      info.textContent = 'Seat ' + seatId + ' — Booked by ' + (found.name || 'Counter') +
        ' (' + (a ? a.name : '—') + '), Ref ' + found.ref + ', ' + found.status +
        (found.source === 'raste' ? ' · Raste se' : '');
    } else {
      info.textContent = 'Seat ' + seatId + ' — Booked at counter (demo)';
    }
    show(info);
  }

  /* ================= Passenger details ================= */
  function paxMoney() {
    var dep = depFor(state.depTime);
    var fare = dep ? getFare(dep.busType, state.stop, state.route).fare : 0;
    var discount = $('p-discount-chk').checked ? num($('p-discount-amt').value, 0) : 0;
    var addFare = num($('p-addfare').value, 0);
    var m = moneyLines(fare, discount, addFare);
    $('p-disc-line').textContent = rs1(discount);
    $('p-total-line').textContent = rs1(m.total);
    $('p-addfare-line').textContent = 'Rs ' + addFare;
    $('p-net-line').textContent = rs1(m.net);
    var partial = $('p-partial-chk').checked ? num($('p-partial-amt').value, 0) : 0;
    var pl = $('p-partial-line');
    if (partial > 0) {
      pl.textContent = 'Partial payment Rs ' + partial.toLocaleString('en-US') + ' — balance Rs ' + Math.max(0, m.net - partial).toLocaleString('en-US') + ' due.';
      show(pl);
    } else hide(pl);
    return { fare: fare, discount: discount, addFare: addFare, total: m.total, net: m.net, partial: partial };
  }
  function renderPax() {
    var dep = depFor(state.depTime);
    if (!dep) return;
    $('pax-title').textContent = dep.time + ' ' + dep.busType + ' · ' + fmtDateShort(state.date);
    $('pax-meta').textContent = state.route + ' · ' + state.terminal;
    $('pax-seat-chip').textContent = 'Seat ' + state.seat + ' selected';
    $('pax-bus-line').textContent = 'Bus No. Choose... · Stop: ' + state.stop;
    paxMoney();
  }
  function buildBooking(status) {
    var dep = depFor(state.depTime);
    var m = paxMoney();
    var now = new Date();
    var isPassport = $('p-passport-chk').checked;
    return {
      ref: newRef(),
      date: state.date,
      terminal: state.terminal,
      route: state.route,
      stop: state.stop,
      time: dep.time,
      busType: dep.busType,
      seat: state.seat,
      phone: $('p-phone').value.trim(),
      name: $('p-name').value.trim(),
      cnic: $('p-cnic').value.trim(),
      isPassport: isPassport,
      remarks: $('p-remarks').value.trim(),
      discountType: $('p-discount-chk').checked ? ($('p-discount-type').value || '') : '',
      discount: m.discount,
      partialPayment: m.partial,
      addFare: m.addFare,
      qrPayment: $('p-qr-chk').checked,
      tid: $('p-qr-chk').checked ? $('p-tid').value.trim() : '',
      fare: m.fare,
      total: m.total,
      net: m.net,
      status: status,
      busNo: '',
      operator: 'Haji Mazhar',
      createdAt: now.toISOString(),
      printTime: fmtPrintTime(now),
      issueTime: fmtPrintTime(now),
      addaId: (myAdda() || {}).id || '',
      bookingNo: nextBookingNo((myAdda() || {}).id || ''),
      source: 'adda',
      pickupPoint: '',
      boarded: false,
      boardedAt: '',
      cancelledAt: '',
      refundAmount: 0,
      synced: false,
      updatedAt: now.toISOString()
    };
  }
  function submitBooking(status) {
    if (!state.seat) { toast('Pehle seat select karein.'); return; }
    var dep = depFor(state.depTime);
    var occ = occupancyFor(state.date, state.depTime, state.route);
    if (occ.issued.indexOf(state.seat) !== -1 || occ.reserved.indexOf(state.seat) !== -1) {
      toast('Ye seat ab available nahi hai. Doosri seat select karein.');
      renderSeatMap();
      return;
    }
    var b = buildBooking(status);
    if (b.discount > b.total) { toast('Discount total se zyada nahi ho sakta.'); return; }
    saveBooking(b);
    if (status === 'Confirmed') queueSms(b.phone, bookingSmsText(b), 'booking');
    state.ticketRef = b.ref;
    clearPaxForm();
    renderTicket(b);
    showScreen('ticket');
    toast(status === 'Confirmed' ? 'Booking confirmed: ' + b.ref : 'Booking reserved: ' + b.ref);
  }
  function clearPaxForm() {
    ['p-phone', 'p-name', 'p-cnic', 'p-remarks', 'p-discount-amt', 'p-partial-amt', 'p-addfare', 'p-tid'].forEach(function (id) {
      var el = $(id);
      if (el) el.value = (id === 'p-discount-amt' || id === 'p-partial-amt' || id === 'p-addfare') ? '0' : '';
    });
    $('p-discount-chk').checked = false;
    $('p-passport-chk').checked = false;
    $('p-partial-chk').checked = false;
    $('p-qr-chk').checked = false;
    $('p-discount-type').value = '';
    hide($('p-discount-row'));
    hide($('p-partial-row'));
    $('p-tid').disabled = true;
    $('p-cnic-label').textContent = 'CNIC';
    $('p-cnic').placeholder = '00000-0000000-0';
    state.seat = null;
  }

  /* ================= E-ticket ================= */
  function renderTicket(b) {
    state.ticketRef = b.ref;
    var dep12 = time12(b.time);
    var statusCls = b.status === 'Reserved' ? ' reserved' : (b.status === 'Cancelled' ? ' cancelled' : '');
    var adda = addaById(b.addaId);
    var html = '<div class="ticket">' +
      '<div class="t-center">' +
      '<img class="t-logo" src="logo.png" alt="Adil Express">' +
      '<div class="logo">ADIL EXPRESS</div>' +
      '<div class="tagline">FUTURE BUS &amp; CARGO BUSINESS</div>' +
      '<div class="phone-line">Adil Express, (0300)-153-0095</div>' +
      '<div style="margin-top:8px"><span class="status-badge' + statusCls + '">' + esc(b.status) + '</span></div>' +
      '</div>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Ticket No.</span><span class="v">' + esc(b.ref) + '</span></div>' +
      (b.bookingNo ? '<div class="trow"><span class="k">Booking No.</span><span class="v">' + esc(b.bookingNo) + '</span></div>' : '') +
      (adda ? '<div class="trow"><span class="k">Adda</span><span class="v">' + esc(adda.name) + '</span></div>' : '') +
      '<div class="trow"><span class="k">Departure</span><span class="v">' + esc(fmtDateShort(b.date) + ' / ' + dep12) + '</span></div>' +
      '<div class="trow"><span class="k">Route</span><span class="v">' + esc(b.route) + '</span></div>' +
      '<div class="trow"><span class="k">To</span><span class="v">' + esc(b.stop) + '</span></div>' +
      '<div class="trow"><span class="k">Bus Number</span><span class="v">' + esc(b.busNo || '-') + '</span></div>' +
      '<div class="trow big"><span class="k">Seat No.</span><span class="v">' + esc(b.seat) + '</span></div>' +
      '<div class="trow"><span class="k">Name</span><span class="v">' + esc(b.name || '-') + '</span></div>' +
      '<div class="trow"><span class="k">' + (b.isPassport ? 'Passport' : 'CNIC') + '</span><span class="v">' + esc(b.cnic || '-') + '</span></div>' +
      '<div class="trow"><span class="k">Mobile</span><span class="v">' + esc(b.phone || '-') + '</span></div>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Total Amount</span><span class="v">' + b.total + '</span></div>' +
      '<div class="trow"><span class="k">Ext Load (Rs)</span><span class="v">' + (b.addFare ? b.addFare : '-') + '</span></div>' +
      '<div class="trow"><span class="k">Discount</span><span class="v">' + b.discount + '</span></div>' +
      (b.partialPayment ? '<div class="trow"><span class="k">Partial Paid</span><span class="v">' + b.partialPayment + '</span></div>' : '') +
      (b.qrPayment ? '<div class="trow"><span class="k">QR Payment TID</span><span class="v">' + esc(b.tid || '-') + '</span></div>' : '') +
      '<div class="trow big"><span class="k">Net Amount</span><span class="v">' + b.net.toFixed(2) + '</span></div>' +
      (isCancelled(b) ? '<div class="trow"><span class="k">Refund</span><span class="v">' + (b.refundAmount || 0) + '</span></div>' : '') +
      (b.boarded ? '<div class="trow"><span class="k">Boarded</span><span class="v">Yes</span></div>' : '') +
      '</div>' +
      ((b.status === 'Confirmed' || b.status === 'Reserved') && !b.boarded
        ? '<button class="btn danger big full" id="ticket-cancel-btn">Cancel Booking</button>' : '');
    $('ticket-body').innerHTML = html;
  }

  /* ================= My Bookings / Fetch ================= */
  function bookingRowHtml(b) {
    return '<li data-ref="' + esc(b.ref) + '"><b>' + esc(b.ref) + '</b> · ' + esc(b.status) +
      '<br>' + esc(fmtDateShort(b.date) + ' ' + b.time + ' · ' + b.busType) +
      '<br>To ' + esc(b.stop) + ' · Seat ' + esc(b.seat) + ' · ' + rs(b.net) +
      (b.name ? '<br>' + esc(b.name) : '') + (b.phone ? ' · ' + esc(b.phone) : '') + '</li>';
  }
  function renderBookings() {
    var list = $('bookings-list');
    var bookings = (store.data.bookings || []).slice().sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    list.innerHTML = bookings.map(bookingRowHtml).join('');
    var empty = $('bookings-empty');
    if (empty) empty.hidden = bookings.length > 0;
  }
  function runFetch() {
    var q = $('fetch-input').value.trim();
    var results = $('fetch-results');
    var empty = $('fetch-empty');
    if (!q) { results.innerHTML = ''; if (empty) empty.hidden = true; return; }
    var found = findBookingByRef(q);
    var list = found ? [found] : findBookingsByPhone(q);
    results.innerHTML = list.map(bookingRowHtml).join('');
    if (empty) empty.hidden = list.length > 0;
  }

  /* ================= Kiraya Change (admin, behind app PIN) ================= */
  function openFareScreen() {
    // WEB MASTER: the Admin Password guards Kiraya Change (no PIN here).
    if (isWebMaster()) {
      if (!adminPassHash()) { showScreen('fare'); return; }
      askAdminPasswordModal('Enter the Admin Password to change fares:', function (pw) {
        if (sha256(pw) === adminPassHash()) { showScreen('fare'); }
        else toast('Wrong password.');
      });
      return;
    }
    if (!pinHash()) { showScreen('fare'); return; }
    askPinModal('Kiraya Change ke liye app PIN darj karein:', function (pin) {
      if (!/^\d{4}$/.test(pin)) { toast('PIN must be 4 digits.'); return; }
      if (sha256(pin) === pinHash()) { showScreen('fare'); }
      else toast('Wrong PIN.');
    });
  }
  function renderFare() {
    var busSel = $('fc-bus');
    if (busSel && busSel.options.length === 0) {
      busSel.innerHTML = BUS_TYPES.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('');
    }
    var stopSel = $('fc-stop');
    if (stopSel && stopSel.options.length === 0) {
      // 'Karachi' included so the admin can set the return end-to-end fare.
      stopSel.innerHTML = STOPS.concat(['Karachi']).map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('');
    }
    if (busSel) busSel.value = state.fareBus;
    if (stopSel) stopSel.value = state.fareStop;
    renderFareCurrent();
    renderFareTable();
  }
  function renderFareCurrent() {
    // 'Karachi' is a return-route stop only, so its current fare reads
    // from the return side (mirror end-to-end fare, provisional).
    var f = getFare(state.fareBus, state.fareStop, state.fareStop === 'Karachi' ? 'Rawalpindi To Karachi' : 'Karachi To Rawalpindi');
    $('fc-current').value = rs(f.fare) + (f.verified ? '' : ' (provisional)');
    var nf = $('fc-new');
    if (nf && !nf.value) nf.value = String(f.fare);
  }
  function renderFareTable() {
    var rows = '';
    Object.keys(VERIFIED_FARES).sort().forEach(function (key) {
      var parts = key.split('|');
      var f = getFare(parts[0], parts[1]);
      rows += '<tr><td>' + esc(parts[0]) + '</td><td>' + esc(parts[1]) + '</td><td><b>' + rs(f.fare) + '</b></td></tr>';
    });
    $('fc-table-body').innerHTML = rows;
  }
  function saveFare() {
    var nf = num($('fc-new').value, 0);
    if (!(nf > 0)) { toast('New fare Rs 0 se zyada hona chahiye.'); return; }
    setFare(state.fareBus, state.fareStop, nf);
    renderFareCurrent();
    renderFareTable();
    renderHome();
    toast('Fare saved: ' + state.fareBus + ' → ' + state.fareStop + ' = ' + rs(nf) + '. Future bookings par apply hoga.');
  }

  /* ================= Settings ================= */
  function renderSettings() {
    var info = $('settings-info');
    if (info) info.textContent = (store.data.bookings || []).length + ' booking(s) saved on this phone. ' + Object.keys(store.data.fares || {}).length + ' fare change(s).';
    var enc = $('settings-encryption');
    if (enc) enc.textContent = 'Record encryption: ' + recordEncryptionStatus() + '.';
    var card = $('bio-setting-card');
    if (card) {
      if (bioAvailable()) {
        show(card);
        var t = $('bio-toggle');
        if (t) t.checked = bioEnabled();
      } else hide(card);
    }
    // WEB MASTER: the Admin Password replaces the app PIN here — the
    // Change PIN card is hidden (changing the PIN would re-key the
    // record under a secret the app never asks for again).
    var pinCard = $('change-pin-card');
    if (pinCard) { if (isWebMaster()) hide(pinCard); else show(pinCard); }
    var adCard = $('admin-pass-card');
    if (adCard) { if (isWebMaster()) show(adCard); else hide(adCard); }
    // My Adda (both modes — Master books too).
    var maCard = $('myadda-card');
    if (maCard) {
      show(maCard);
      var maSel = $('s-myadda');
      if (maSel) {
        var actives = (store.data.addas || []).filter(function (a) { return a.active !== false; });
        maSel.innerHTML = '<option value="">— Select adda —</option>' + actives.map(function (a) {
          return '<option value="' + esc(a.id) + '">' + esc(a.name) + (a.city ? ' · ' + esc(a.city) : '') + '</option>';
        }).join('');
        maSel.value = appSettings().myAddaId || '';
      }
    }
    // Cancellation refund settings (Master only).
    var rfCard = $('refund-card');
    if (rfCard) {
      if (APP_MODE === 'master') {
        show(rfCard);
        var s = appSettings();
        var hEl = $('s-refund-hours'), pEl = $('s-refund-pct');
        if (hEl) hEl.value = s.refund.fullHours;
        if (pEl) pEl.value = s.refund.partialPercent;
      } else hide(rfCard);
    }
  }

  /* ================= v2: mode UI + bottom nav ================= */
  function renderBottomNav() {
    var nav = $('bottom-nav');
    if (!nav) return;
    var items = APP_MODE === 'master'
      ? [['home', 'Home'], ['dashboard', 'Dashboard'], ['bookings', 'Bookings'], ['cargo', 'Cargo'], ['menu', 'Menu']]
      : [['home', 'Home'], ['bookings', 'Bookings'], ['fetch', 'Fetch'], ['cargo', 'Cargo'], ['menu', 'Menu']];
    nav.innerHTML = items.map(function (it) {
      return '<button class="nav-btn" data-nav="' + it[0] + '">' + it[1] + '</button>';
    }).join('');
  }
  function applyModeUi() {
    var badge = $('mode-badge');
    if (badge) {
      badge.textContent = APP_MODE === 'master' ? 'MASTER' : 'CLIENT';
      badge.className = 'mode-badge' + (APP_MODE === 'client' ? ' client' : '');
      show(badge);
    }
    document.querySelectorAll('.menu-row').forEach(function (row) {
      var m = row.getAttribute('data-mode');
      if (m) row.hidden = (m !== APP_MODE);
    });
    var rasteBtn = $('home-raste-btn');
    if (rasteBtn) rasteBtn.hidden = APP_MODE !== 'client';
    var importCard = $('closing-import-card');
    if (importCard) importCard.hidden = APP_MODE !== 'master';
  }
  function fillDepartureSelect(sel, selected) {
    if (!sel) return;
    sel.innerHTML = DEPARTURES.map(function (d) {
      return '<option value="' + d.time + '"' + (d.time === selected ? ' selected' : '') + '>' + d.time + ' · ' + esc(d.busType) + '</option>';
    }).join('');
    if (selected) sel.value = selected;
  }
  function fillStopSelect(sel, selected, withKarachi) {
    if (!sel) return;
    var list = withKarachi ? ['Karachi'].concat(STOPS) : STOPS;
    sel.innerHTML = list.map(function (s) {
      return '<option' + (s === selected ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('');
    if (selected) sel.value = selected;
  }
  function kvTable(rows) {
    var html = '<table class="kv-table">';
    rows.forEach(function (r) {
      html += '<tr><td>' + esc(r[0]) + '</td><td><b>' + esc(r[1]) + '</b></td></tr>';
    });
    return html + '</table>';
  }
  function bookingsOn(dateStr) {
    return (store.data.bookings || []).filter(function (b) { return b.date === dateStr; });
  }
  function sumNet(list, status) {
    var s = 0;
    list.forEach(function (b) { if (!status || b.status === status) s += (b.net || 0); });
    return s;
  }

  /* ================= v2: Master Dashboard ================= */
  function renderDashboard() {
    var today = todayStr();
    var dl = $('dash-date-line');
    if (dl) dl.textContent = 'Today · ' + fmtDateLong(today);
    var todays = bookingsOn(today);
    var issuedAmt = sumNet(todays, 'Confirmed');
    var reservedAmt = sumNet(todays, 'Reserved');
    var issuedN = todays.filter(function (b) { return b.status === 'Confirmed'; }).length;
    var reservedN = todays.filter(function (b) { return b.status === 'Reserved'; }).length;
    var cargoToday = (store.data.cargo || []).filter(function (c) { return c.date === today; });
    var cargoAmt = 0;
    cargoToday.forEach(function (c) { cargoAmt += (c.charges || 0); });
    var rasteToday = todays.filter(function (b) { return b.source === 'raste' && b.status === 'Confirmed'; });
    var rasteAmt = sumNet(rasteToday);
    var queued = (store.data.smsOutbox || []).filter(function (e) { return e.status === 'queued'; }).length;
    if ($('dash-total')) $('dash-total').textContent = rs(issuedAmt);
    if ($('dash-total-sub')) $('dash-total-sub').textContent = 'Bookings ' + rs(issuedAmt) + ' · Cargo ' + rs(cargoAmt) + ' (' + cargoToday.length + ') · Reserved ' + rs(reservedAmt);
    if ($('dash-issued')) $('dash-issued').textContent = issuedN;
    if ($('dash-reserved')) $('dash-reserved').textContent = reservedN;
    if ($('dash-res-amt')) $('dash-res-amt').textContent = rs(reservedAmt);
    if ($('dash-cargo')) $('dash-cargo').textContent = rs(cargoAmt);
    if ($('dash-raste')) $('dash-raste').textContent = rs(rasteAmt);
    if ($('dash-sms')) $('dash-sms').textContent = queued;
    // Per bus
    var perBus = $('dash-perbus');
    if (perBus) {
      var rows = DEPARTURES.map(function (d) {
        var list = todays.filter(function (b) { return b.time === d.time; });
        var iN = list.filter(function (b) { return b.status === 'Confirmed'; }).length;
        var rN = list.filter(function (b) { return b.status === 'Reserved'; }).length;
        return [d.time + ' · ' + d.busType, iN + ' issued · ' + rN + ' reserved · ' + rs(sumNet(list, 'Confirmed'))];
      });
      perBus.innerHTML = kvTable(rows);
    }
    // Per adda
    var perAdda = $('dash-peradda');
    if (perAdda) {
      var groups = {};
      todays.forEach(function (b) {
        var key = b.addaId || '';
        if (!groups[key]) groups[key] = { n: 0, amt: 0 };
        if (b.status === 'Confirmed') { groups[key].n++; groups[key].amt += (b.net || 0); }
      });
      var arows = Object.keys(groups).map(function (key) {
        var a = addaById(key);
        return [a ? a.name : 'Counter/Unknown', groups[key].n + ' bookings · ' + rs(groups[key].amt)];
      });
      perAdda.innerHTML = arows.length ? kvTable(arows) : '<p class="hint">Aaj koi booking nahi.</p>';
    }
  }

  /* ================= v2: Addas (Master) ================= */
  function renderAddas() {
    var list = $('addas-list');
    if (list) {
      var html = '';
      (store.data.addas || []).forEach(function (a) {
        html += '<div class="rec-card">' +
          '<div class="rc-head"><span class="rc-title">' + esc(a.name) + '</span>' +
          '<span class="tag ' + (a.active === false ? 'grey' : 'green') + '">' + (a.active === false ? 'Inactive' : 'Active') + '</span></div>' +
          '<div class="rc-sub">' + esc(a.city || '') + (a.address ? ' · ' + esc(a.address) : '') + '</div>' +
          '<div class="rc-line">Phone: ' + esc(a.phone || '-') + ' · Series: ' + esc(a.series || '-') + ' · Login: ' + esc(a.id) + ' · Password: ' + (a.passHash ? 'Set' : 'NOT SET') + '</div>' +
          '<div class="btn-row"><button class="btn small" data-adda-edit="' + esc(a.id) + '">Edit</button>' +
          (a.active === false
            ? '<button class="btn small" data-adda-activate="' + esc(a.id) + '">Activate</button>'
            : '<button class="btn small danger" data-adda-remove="' + esc(a.id) + '">Remove</button>') +
          '</div></div>';
      });
      list.innerHTML = html || '<p class="hint">Koi adda nahi hai.</p>';
    }
  }
  function clearAddaForm() {
    state.editingAddaId = null;
    ['ad-name', 'ad-city', 'ad-address', 'ad-phone', 'ad-series', 'ad-login', 'ad-pass'].forEach(function (id) {
      var el = $(id); if (el) el.value = '';
    });
    hide($('adda-error'));
    if ($('adda-form-title')) $('adda-form-title').textContent = 'Add New Adda';
    if ($('adda-save-btn')) $('adda-save-btn').textContent = '+ Add This Adda';
    hide($('adda-cancel-btn'));
    var loginEl = $('ad-login');
    if (loginEl) loginEl.disabled = false;
  }
  function editAdda(id) {
    var a = addaById(id);
    if (!a) return;
    state.editingAddaId = id;
    $('ad-name').value = a.name || '';
    $('ad-city').value = a.city || '';
    $('ad-address').value = a.address || '';
    $('ad-phone').value = a.phone || '';
    $('ad-series').value = a.series || '';
    $('ad-login').value = a.id || '';
    $('ad-login').disabled = true;
    var passEl = $('ad-pass');
    if (passEl) { passEl.value = ''; passEl.placeholder = 'Naya password (khali = purana rahega)'; }
    hide($('adda-error'));
    if ($('adda-form-title')) $('adda-form-title').textContent = 'Edit Adda';
    if ($('adda-save-btn')) $('adda-save-btn').textContent = 'Save Changes';
    show($('adda-cancel-btn'));
    try { $('ad-name').focus(); } catch (e) { /* ignore */ }
  }
  function saveAdda() {
    var err = $('adda-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    var name = $('ad-name').value.trim();
    var login = $('ad-login').value.trim().toLowerCase();
    var series = $('ad-series').value.trim().toUpperCase();
    if (!name) { fail('Adda name likhein.'); return; }
    if (!login) { fail('Login ID likhein.'); return; }
    if (!/^[a-z0-9-]+$/.test(login)) { fail('Login ID sirf chhote haroof, number aur - ho sakta hai.'); return; }
    var dup = (store.data.addas || []).some(function (a) { return a.id === login && a.id !== state.editingAddaId; });
    if (dup) { fail('Ye Login ID pehle se hai.'); return; }
    if (!series) series = 'AX-' + login.replace(/[^a-z]/g, '').slice(0, 2).toUpperCase();
    var pass = $('ad-pass') ? $('ad-pass').value : '';
    if (pass && pass.length < 4) { fail('Password kam az kam 4 haroof ka ho.'); return; }
    var nowStamp = new Date().toISOString();
    hide(err);
    if (state.editingAddaId) {
      var a = addaById(state.editingAddaId);
      if (a) {
        a.name = name;
        a.city = $('ad-city').value.trim();
        a.address = $('ad-address').value.trim();
        a.phone = $('ad-phone').value.trim();
        a.series = series;
        a.updatedAt = nowStamp;
        if (pass) a.passHash = sha256(pass);
      }
      store.save();
      toast('Adda updated: ' + name);
    } else {
      store.data.addas.push({
        id: login, name: name, city: $('ad-city').value.trim(), address: $('ad-address').value.trim(),
        phone: $('ad-phone').value.trim(), series: series, nextNo: 1, active: true,
        passHash: pass ? sha256(pass) : '', updatedAt: nowStamp
      });
      store.save();
      toast('Adda added: ' + name);
    }
    clearAddaForm();
    renderAddas();
  }

  /* ================= v2: Loyalty (Master) ================= */
  function renderLoyalty() {
    // Search-driven; nothing to pre-render.
  }
  function runLoyaltySearch() {
    var q = $('loy-search').value.trim();
    var box = $('loy-result');
    if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var qLow = q.toLowerCase();
    var qDigits = q.replace(/[^0-9]/g, '');
    var matched = (store.data.bookings || []).filter(function (b) {
      if (String(b.name || '').toLowerCase().indexOf(qLow) !== -1) return true;
      if (qDigits && String(b.phone || '').replace(/[^0-9]/g, '').indexOf(qDigits) !== -1) return true;
      if (qDigits && String(b.cnic || '').replace(/[^0-9]/g, '').indexOf(qDigits) !== -1) return true;
      return false;
    });
    if (!matched.length) { box.innerHTML = '<p class="empty">Koi record nahi mila.</p>'; return; }
    var groups = {};
    matched.forEach(function (b) {
      var key = String(b.phone || '').replace(/[^0-9]/g, '') || String(b.cnic || '').replace(/[^0-9]/g, '') || String(b.name || '').toLowerCase();
      if (!groups[key]) groups[key] = [];
      groups[key].push(b);
    });
    var today = todayStr();
    var html = '';
    Object.keys(groups).forEach(function (key) {
      var list = groups[key].slice().sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
      var trips = list.filter(function (b) { return b.status === 'Confirmed'; });
      var boardedN = list.filter(function (b) { return b.boarded; }).length;
      var monthN = trips.filter(function (b) { return b.date.slice(0, 7) === today.slice(0, 7); }).length;
      var yearN = trips.filter(function (b) { return b.date.slice(0, 4) === today.slice(0, 4); }).length;
      var spent = sumNet(trips);
      var first = list[0];
      html += '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(first.name || '-') + '</span>' +
        '<span class="tag green">' + trips.length + ' trips</span></div>' +
        '<div class="rc-sub">' + esc(first.phone || '-') + (first.cnic ? ' · CNIC ' + esc(first.cnic) : '') + '</div>' +
        kvTable([
          ['Total trips (Confirmed)', String(trips.length)],
          ['Boarded', String(boardedN)],
          ['Trips this month', String(monthN)],
          ['Trips this year', String(yearN)],
          ['Total spent', rs(spent)]
        ]) +
        '<div class="rc-line">' + list.map(function (b) {
          return esc(fmtDateShort(b.date)) + ' · To ' + esc(b.stop) + ' · Seat ' + esc(b.seat) + ' · ' + rs(b.net) + ' · ' + esc(b.status);
        }).join('<br>') + '</div></div>';
    });
    html += '<p class="hint">Discount owner manually deta hai — booking ke waqt Discount field use karein.</p>';
    box.innerHTML = html;
  }

  /* ================= v2: Reports + Expenses (Master) ================= */
  function reportPeriodBookings() {
    var d = ($('rep-date') && $('rep-date').value) || todayStr();
    return (store.data.bookings || []).filter(function (b) {
      return state.repMode === 'monthly' ? b.date.slice(0, 7) === d.slice(0, 7) : b.date === d;
    });
  }
  function reportPeriodExpenses() {
    var d = ($('rep-date') && $('rep-date').value) || todayStr();
    return (store.data.expenses || []).filter(function (e) {
      return state.repMode === 'monthly' ? String(e.date || '').slice(0, 7) === d.slice(0, 7) : e.date === d;
    });
  }
  function renderReports() {
    var dateEl = $('rep-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    var expDate = $('exp-date');
    if (expDate && !expDate.value) expDate.value = todayStr();
    fillDepartureSelect($('exp-bus'), $('exp-bus') ? $('exp-bus').value : '15:00');
    var list = reportPeriodBookings();
    var exps = reportPeriodExpenses();
    var issuedAmt = sumNet(list, 'Confirmed');
    var reservedAmt = sumNet(list, 'Reserved');
    var refunds = 0;
    list.forEach(function (b) { if (isCancelled(b)) refunds += (b.refundAmount || 0); });
    var d = ($('rep-date') && $('rep-date').value) || todayStr();
    var cargoList = (store.data.cargo || []).filter(function (c) {
      return state.repMode === 'monthly' ? String(c.date || '').slice(0, 7) === d.slice(0, 7) : c.date === d;
    });
    var cargoAmt = 0;
    cargoList.forEach(function (c) { cargoAmt += (c.charges || 0); });
    var expAmt = 0;
    exps.forEach(function (e) { expAmt += (e.amount || 0); });
    var net = issuedAmt + cargoAmt - refunds - expAmt;
    var body = $('rep-body');
    if (body) {
      var perBusRows = DEPARTURES.map(function (dep) {
        var l = list.filter(function (b) { return b.time === dep.time; });
        return [dep.time + ' · ' + dep.busType, rs(sumNet(l, 'Confirmed')) + ' (' + l.filter(function (b) { return b.status === 'Confirmed'; }).length + ')'];
      });
      var perAddaGroups = {};
      list.forEach(function (b) {
        var k = b.addaId || '';
        if (!perAddaGroups[k]) perAddaGroups[k] = 0;
        if (b.status === 'Confirmed') perAddaGroups[k] += (b.net || 0);
      });
      var perAddaRows = Object.keys(perAddaGroups).map(function (k) {
        var a = addaById(k);
        return [a ? a.name : 'Counter/Unknown', rs(perAddaGroups[k])];
      });
      var perStopGroups = {};
      list.forEach(function (b) {
        if (b.status !== 'Confirmed') return;
        perStopGroups[b.stop] = (perStopGroups[b.stop] || 0) + (b.net || 0);
      });
      var perStopRows = Object.keys(perStopGroups).sort().map(function (k) { return [k, rs(perStopGroups[k])]; });
      body.innerHTML =
        kvTable([
          ['Bookings (total)', String(list.length)],
          ['Issued amount', rs(issuedAmt)],
          ['Reserved amount', rs(reservedAmt)],
          ['Refunds', rs(refunds)],
          ['Cargo amount', rs(cargoAmt)],
          ['Expenses', rs(expAmt)],
          ['Net (Issued + Cargo − Refunds − Expenses)', rs(net)]
        ]) +
        '<h3>Per Bus</h3>' + kvTable(perBusRows) +
        '<h3>Per Adda</h3>' + (perAddaRows.length ? kvTable(perAddaRows) : '<p class="hint">Koi booking nahi.</p>') +
        '<h3>Per Stop (Route)</h3>' + (perStopRows.length ? kvTable(perStopRows) : '<p class="hint">Koi booking nahi.</p>');
    }
    var expList = $('exp-list');
    if (expList) {
      expList.innerHTML = exps.map(function (e) {
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(e.label || 'Expense') + '</span>' +
          '<span class="tag amber">' + rs(e.amount) + '</span></div>' +
          '<div class="rc-sub">' + esc(fmtDateShort(e.date)) + ' · ' + esc(e.busTime || '') + '</div>' +
          '<div class="btn-row"><button class="btn small danger" data-exp-del="' + esc(e.id) + '">Delete</button></div></div>';
      }).join('') || '<p class="hint">Is period mein koi expense nahi.</p>';
    }
  }
  function saveExpense() {
    var amt = num($('exp-amount').value, 0);
    if (!(amt > 0)) { toast('Expense amount Rs 0 se zyada hona chahiye.'); return; }
    store.data.expenses.push({
      id: uid(),
      date: $('exp-date').value || todayStr(),
      busTime: $('exp-bus').value || '',
      busNo: '',
      label: $('exp-label').value.trim() || 'Expense',
      amount: amt,
      createdAt: new Date().toISOString()
    });
    store.save();
    $('exp-label').value = '';
    $('exp-amount').value = '0';
    renderReports();
    toast('Expense saved.');
  }

  /* ================= v2: Cargo + Bilty ================= */
  function renderCargo() {
    fillStopSelect($('cg-from'), $('cg-from') ? $('cg-from').value || 'Karachi' : 'Karachi', true);
    fillStopSelect($('cg-to'), $('cg-to') ? $('cg-to').value || 'Rawalpindi (Main)' : 'Rawalpindi (Main)', true);
    fillDepartureSelect($('cg-bus'), $('cg-bus') ? $('cg-bus').value : '15:00');
    var today = todayStr();
    var list = (store.data.cargo || []).filter(function (c) { return c.date === today; });
    var box = $('cargo-list');
    if (box) {
      box.innerHTML = list.map(function (c) {
        var next = c.status === 'Booked' ? 'Loaded' : (c.status === 'Loaded' ? 'Delivered' : '');
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(c.bilty) + '</span>' +
          '<span class="tag ' + (c.status === 'Delivered' ? 'green' : 'amber') + '">' + esc(c.status) + '</span></div>' +
          '<div class="rc-sub">' + esc(c.from) + ' → ' + esc(c.to) + ' · ' + esc(c.goods || '') + '</div>' +
          '<div class="rc-line">' + esc(c.senderName) + ' → ' + esc(c.receiverName) + ' · ' + (c.weightKg || 0) + ' kg · ' + rs(c.charges) + ' · ' + esc(c.payment) + '</div>' +
          '<div class="btn-row"><button class="btn small" data-cargo-bilty="' + esc(c.bilty) + '">Bilty</button>' +
          (next ? '<button class="btn small" data-cargo-status="' + esc(c.bilty) + '">Mark ' + next + '</button>' : '') +
          '<button class="btn small danger" data-cargo-del="' + esc(c.bilty) + '">Delete</button></div></div>';
      }).join('');
    }
    var empty = $('cargo-empty');
    if (empty) empty.hidden = list.length > 0;
  }
  function findCargo(bilty) {
    var found = null;
    (store.data.cargo || []).forEach(function (c) { if (c.bilty === bilty) found = c; });
    return found;
  }
  function saveCargo() {
    var err = $('cargo-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    var sender = $('cg-sender').value.trim();
    var receiver = $('cg-receiver').value.trim();
    var charges = num($('cg-charges').value, 0);
    if (!sender) { fail('Sender name likhein.'); return; }
    if (!receiver) { fail('Receiver name likhein.'); return; }
    if (!(charges > 0)) { fail('Charges Rs 0 se zyada hone chahiyein.'); return; }
    hide(err);
    var c = {
      bilty: 'AXC-' + String((store.data.cargo || []).length + 1).padStart(4, '0'),
      date: todayStr(),
      from: $('cg-from').value,
      to: $('cg-to').value,
      senderName: sender,
      senderPhone: $('cg-sender-phone').value.trim(),
      receiverName: receiver,
      receiverPhone: $('cg-receiver-phone').value.trim(),
      goods: $('cg-goods').value.trim(),
      weightKg: num($('cg-weight').value, 0),
      charges: charges,
      payment: $('cg-payment').value,
      busTime: $('cg-bus').value,
      status: 'Booked',
      addaId: (myAdda() || {}).id || '',
      createdAt: new Date().toISOString()
    };
    store.data.cargo.push(c);
    store.save();
    ['cg-sender', 'cg-sender-phone', 'cg-receiver', 'cg-receiver-phone', 'cg-goods'].forEach(function (id) { $(id).value = ''; });
    $('cg-weight').value = '0';
    $('cg-charges').value = '0';
    renderCargo();
    renderBilty(c);
    showScreen('bilty');
    toast('Cargo booked: ' + c.bilty);
  }
  function biltyText(c) {
    return ['ADIL EXPRESS CARGO', 'Bilty No. ' + c.bilty, 'Date ' + c.date,
      'From ' + c.from + '  To ' + c.to,
      'Sender ' + c.senderName + ' (' + (c.senderPhone || '-') + ')',
      'Receiver ' + c.receiverName + ' (' + (c.receiverPhone || '-') + ')',
      'Goods ' + (c.goods || '-'), 'Weight ' + (c.weightKg || 0) + ' kg',
      'Charges Rs ' + c.charges + ' · ' + c.payment,
      'Bus ' + (c.busTime || '-') + ' · Status ' + c.status,
      'Helpline 0321-5858582'].join('\n');
  }
  function renderBilty(c) {
    if (!c) return;
    state.biltyNo = c.bilty;
    var a = addaById(c.addaId);
    $('bilty-body').innerHTML = '<div class="ticket">' +
      '<div class="t-center"><div class="logo">ADIL EXPRESS</div>' +
      '<div class="tagline">CARGO BILTY</div>' +
      '<div style="margin-top:8px"><span class="status-badge">' + esc(c.status) + '</span></div></div>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Bilty No.</span><span class="v">' + esc(c.bilty) + '</span></div>' +
      '<div class="trow"><span class="k">Date</span><span class="v">' + esc(fmtDateShort(c.date)) + '</span></div>' +
      '<div class="trow"><span class="k">From</span><span class="v">' + esc(c.from) + '</span></div>' +
      '<div class="trow"><span class="k">To</span><span class="v">' + esc(c.to) + '</span></div>' +
      '<div class="trow"><span class="k">Sender</span><span class="v">' + esc(c.senderName) + '</span></div>' +
      '<div class="trow"><span class="k">Sender Phone</span><span class="v">' + esc(c.senderPhone || '-') + '</span></div>' +
      '<div class="trow"><span class="k">Receiver</span><span class="v">' + esc(c.receiverName) + '</span></div>' +
      '<div class="trow"><span class="k">Receiver Phone</span><span class="v">' + esc(c.receiverPhone || '-') + '</span></div>' +
      '<div class="trow"><span class="k">Goods</span><span class="v">' + esc(c.goods || '-') + '</span></div>' +
      '<div class="trow"><span class="k">Weight</span><span class="v">' + (c.weightKg || 0) + ' kg</span></div>' +
      '<div class="trow"><span class="k">Bus</span><span class="v">' + esc(c.busTime || '-') + '</span></div>' +
      (a ? '<div class="trow"><span class="k">Adda</span><span class="v">' + esc(a.name) + '</span></div>' : '') +
      '<hr class="dash">' +
      '<div class="trow big"><span class="k">Charges</span><span class="v">Rs ' + c.charges + '</span></div>' +
      '<div class="trow"><span class="k">Payment</span><span class="v">' + esc(c.payment) + '</span></div>' +
      '<div class="foot"><b>ADIL EXPRESS CARGO</b><br>Helpline 0321-5858582</div>' +
      '</div>';
  }

  /* ================= v2: Raste se Sawaari (Client) ================= */
  function rasteAvailableSeats() {
    var date = ($('rs-date') && $('rs-date').value) || todayStr();
    var time = ($('rs-time') && $('rs-time').value) || '15:00';
    var dep = depFor(time);
    if (!dep) return [];
    var occ = occupancyFor(date, time);
    return allSeatIds(dep.busType).filter(function (id) {
      return occ.issued.indexOf(id) === -1 && occ.reserved.indexOf(id) === -1;
    });
  }
  function renderRaste() {
    var dateEl = $('rs-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    fillDepartureSelect($('rs-time'), ($('rs-time') && $('rs-time').value) || state.depTime);
    fillStopSelect($('rs-stop'), ($('rs-stop') && $('rs-stop').value) || state.stop, false);
    rebuildRasteSeats();
    updateRasteFare();
  }
  function rebuildRasteSeats() {
    var sel = $('rs-seat');
    if (!sel) return;
    var seats = rasteAvailableSeats();
    sel.innerHTML = seats.map(function (id) { return '<option>' + esc(id) + '</option>'; }).join('') ||
      '<option value="">— No seats —</option>';
  }
  function updateRasteFare() {
    var time = ($('rs-time') && $('rs-time').value) || '15:00';
    var dep = depFor(time);
    var stop = ($('rs-stop') && $('rs-stop').value) || state.stop;
    var fareEl = $('rs-fare');
    if (dep && fareEl) fareEl.value = getFare(dep.busType, stop).fare;
  }
  function saveRaste() {
    var err = $('raste-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    var date = $('rs-date').value || todayStr();
    var time = $('rs-time').value;
    var dep = depFor(time);
    var seat = $('rs-seat').value;
    if (!dep) { fail('Departure select karein.'); return; }
    if (!seat) { fail('Seat select karein.'); return; }
    var occ = occupancyFor(date, time);
    if (occ.issued.indexOf(seat) !== -1 || occ.reserved.indexOf(seat) !== -1) {
      fail('Ye seat ab available nahi hai.');
      rebuildRasteSeats();
      return;
    }
    hide(err);
    var fare = num($('rs-fare').value, 0);
    var m = moneyLines(fare, 0, 0);
    var now = new Date();
    var b = {
      ref: newRef(), date: date, terminal: state.terminal, route: ROUTE,
      stop: $('rs-stop').value, time: time, busType: dep.busType, seat: seat,
      phone: $('rs-phone').value.trim(), name: $('rs-name').value.trim(), cnic: '',
      isPassport: false, remarks: 'Raste se Sawaari', discountType: '', discount: 0,
      partialPayment: 0, addFare: 0, qrPayment: false, tid: '',
      fare: fare, total: m.total, net: m.net, status: 'Confirmed', busNo: '',
      operator: 'Haji Mazhar', createdAt: now.toISOString(),
      printTime: fmtPrintTime(now), issueTime: fmtPrintTime(now),
      addaId: (myAdda() || {}).id || '', bookingNo: nextBookingNo((myAdda() || {}).id || ''),
      source: 'raste', pickupPoint: $('rs-pickup').value.trim(),
      boarded: false, boardedAt: '', cancelledAt: '', refundAmount: 0,
      synced: false, updatedAt: now.toISOString()
    };
    saveBooking(b);
    queueSms(b.phone, bookingSmsText(b), 'booking');
    state.ticketRef = b.ref;
    renderTicket(b);
    showScreen('ticket');
    toast('Raste se Sawaari booked: ' + b.ref);
  }

  /* ================= v2: Boarding / QR check (Client) ================= */
  function renderBoarding() {
    var dateEl = $('bd-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    fillDepartureSelect($('bd-time'), ($('bd-time') && $('bd-time').value) || state.depTime);
    var routeEl = $('bd-route');
    if (routeEl && !routeEl.value) routeEl.value = state.route;
    renderBoardingList();
  }
  function renderBoardingList() {
    var box = $('bd-list');
    if (!box) return;
    var date = ($('bd-date') && $('bd-date').value) || todayStr();
    var time = ($('bd-time') && $('bd-time').value) || state.depTime;
    var route = ($('bd-route') && $('bd-route').value) || state.route;
    var list = (store.data.bookings || []).filter(function (b) {
      return b.date === date && b.time === time && (b.route || 'Karachi To Rawalpindi') === route && b.boarded;
    });
    box.innerHTML = list.length
      ? kvTable(list.map(function (b) { return ['Seat ' + b.seat, (b.name || '-') + ' · ' + b.ref]; }))
      : '<p class="hint">Abhi koi boarding nahi hui.</p>';
  }
  function checkBoarding(text) {
    var box = $('bd-result');
    var raw = String(text || '').trim();
    var parsed = parseQrPayload(raw);
    var ref = parsed ? parsed.ref : raw;
    var b = findBookingByRef(ref);
    function result(cls, html, code) {
      if (box) box.innerHTML = '<div class="' + cls + '">' + html + '</div>';
      return { ok: cls === 'result-ok', code: code, booking: b || null };
    }
    if (!b) return result('result-bad', '<b>Booking nahi mili.</b> Ref check karein: ' + esc(ref), 'notfound');
    var busDate = ($('bd-date') && $('bd-date').value) || todayStr();
    var busTime = ($('bd-time') && $('bd-time').value) || state.depTime;
    var busRoute = ($('bd-route') && $('bd-route').value) || state.route;
    if (b.date !== busDate || b.time !== busTime || (b.route || 'Karachi To Rawalpindi') !== busRoute) {
      return result('result-warn',
        '<b>OLD / WRONG BUS — ye ticket is bus ke liye nahi hai.</b><br>' +
        'Ticket: ' + esc(fmtDateShort(b.date)) + ' ' + esc(b.time) + ' · ' + esc(b.route || 'Karachi To Rawalpindi') + ' · ' + esc(b.busType) +
        '<br>Name: ' + esc(b.name || '-') + ' · Seat ' + esc(b.seat) + ' · Ref ' + esc(b.ref) + ' · ' + esc(b.status), 'wrongbus');
    }
    if (isCancelled(b)) return result('result-bad', '<b>Cancelled booking.</b> Ref ' + esc(b.ref) + ' — boarding nahi ho sakti.', 'cancelled');
    if (b.boarded) return result('result-bad', '<b>Ye QR pehle use ho chuka hai — dobara boarding nahi.</b> Seat ' + esc(b.seat) + ' · ' + esc(b.name || '-'), 'used');
    var balance = Math.max(0, (b.net || 0) - (b.partialPayment || 0));
    b.boarded = true;
    b.boardedAt = new Date().toISOString();
    b.updatedAt = b.boardedAt;
    b.synced = false;
    store.save();
    renderBoardingList();
    return result('result-ok',
      '<b>Boarding OK — Seat ' + esc(b.seat) + '</b><br>' +
      'Name: ' + esc(b.name || '-') + ' · To ' + esc(b.stop) + '<br>' +
      esc(fmtDateShort(b.date)) + ' ' + esc(b.time) + ' · ' + esc(b.busType) + ' · Ref ' + esc(b.ref) + '<br>' +
      'Fare: ' + rs(b.net) + (balance > 0 ? ' · Balance due: ' + rs(balance) : ' · Paid in full') + '<br>' +
      'Boarding stop: ' + esc(b.terminal || '-'), 'ok');
  }
  function stopBoardingCamera() {
    if (state.bdTimer) { clearInterval(state.bdTimer); state.bdTimer = null; }
    if (state.bdStream) {
      try { state.bdStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
      state.bdStream = null;
    }
    hide($('bd-camera-wrap'));
  }
  function startBoardingScan() {
    if (state.bdStream) { stopBoardingCamera(); return; }
    var md = navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function' || typeof window.jsQR !== 'function') {
      toast('Camera available nahi — ref manually likhein.');
      return;
    }
    md.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
      state.bdStream = stream;
      var video = $('bd-video'), canvas = $('bd-canvas'), wrap = $('bd-camera-wrap');
      if (!video || !canvas) { stopBoardingCamera(); return; }
      show(wrap);
      video.srcObject = stream;
      try { video.play(); } catch (e) { /* ignore */ }
      var ctx = canvas.getContext('2d');
      state.bdTimer = setInterval(function () {
        try {
          if (video.readyState !== video.HAVE_ENOUGH_DATA) return;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          var code = window.jsQR(img.data, img.width, img.height);
          if (code && code.data) {
            stopBoardingCamera();
            $('bd-input').value = code.data;
            checkBoarding(code.data);
          }
        } catch (e) { /* keep scanning */ }
      }, 250);
    }).catch(function () {
      toast('Camera available nahi — ref manually likhein.');
    });
  }

  /* ================= v2: Online settings + sync ================= */
  function normalizeServerUrl(u) {
    return String(u || '').trim().replace(/\/+$/, '');
  }
  function renderOnline() {
    var s = appSettings();
    var urlEl = $('on-url'), tog = $('on-toggle');
    if (urlEl) urlEl.value = s.online.serverUrl || '';
    if (tog) tog.checked = !!s.online.enabled;
    var st = $('on-status');
    if (st) {
      st.textContent = 'Status: ' + (s.online.enabled
        ? (s.online.lastSync ? 'Online — Last sync ' + s.online.lastSync : 'Online — abhi sync nahi hua')
        : 'Offline mode (default) — data sirf is phone par hai');
    }
    var ls = $('on-last-sync');
    if (ls) ls.textContent = s.online.lastSync ? 'Last sync: ' + s.online.lastSync : 'Last sync: never';
  }
  function saveOnlineSettings() {
    var s = appSettings();
    s.online.serverUrl = normalizeServerUrl($('on-url').value);
    s.online.enabled = !!$('on-toggle').checked;
    store.save();
    renderOnline();
    toast(s.online.enabled ? 'Online settings saved — live sync ON.' : 'Online settings saved — offline mode.');
  }
  function fetchWithTimeout(url, opts, ms) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('fetch unavailable'));
    opts = opts || {};
    if (typeof AbortController === 'function') {
      var ctrl = new AbortController();
      opts.signal = ctrl.signal;
      var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { /* ignore */ } }, ms || 15000);
      return fetch(url, opts).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
    }
    return fetch(url, opts);
  }
  function testOnlineConnection() {
    var s = appSettings();
    var url = normalizeServerUrl(($('on-url') && $('on-url').value) || s.online.serverUrl);
    if (!url) { toast('Pehle server address likhein.'); return; }
    fetchWithTimeout(url + '/api/health', {}, 10000).then(function (r) {
      toast(r && r.ok ? 'Connection OK — server mil gaya.' : 'Server ne jawab nahi diya (status ' + (r && r.status) + ').');
    }).catch(function () {
      toast('Connection fail — server address / internet check karein.');
    });
  }
  function syncNow() {
    var s = appSettings();
    var url = normalizeServerUrl(s.online.serverUrl);
    if (!s.online.enabled || !url) {
      toast('Online off hai — pehle Online Settings mein server address de kar Online ON karein.');
      return Promise.resolve(false);
    }
    var payload = {
      bookings: store.data.bookings || [],
      cargo: store.data.cargo || [],
      addas: store.data.addas || [],
      deviceId: regDeviceId(),
      mode: APP_MODE
    };
    return fetchWithTimeout(url + '/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 30000).then(function (r) {
      if (!r || !r.ok) throw new Error('sync failed');
      return r.json();
    }).then(function (res) {
      res = res || {};
      // Merge bookings by ref: server wins when its updatedAt is newer.
      (res.bookings || []).forEach(function (sb) {
        var local = findBookingByRef(sb.ref);
        if (!local) { sb.synced = true; store.data.bookings.push(sb); }
        else if (String(sb.updatedAt || '') > String(local.updatedAt || '')) {
          var idx = store.data.bookings.indexOf(local);
          sb.synced = true;
          store.data.bookings[idx] = sb;
        }
      });
      // Merge cargo by bilty.
      (res.cargo || []).forEach(function (sc) {
        if (!findCargo(sc.bilty)) store.data.cargo.push(sc);
      });
      // Addas: the Master's list is the source of truth.
      if (Array.isArray(res.addas) && res.addas.length) {
        if (APP_MODE === 'client') store.data.addas = res.addas;
        else res.addas.forEach(function (sa) { if (!addaById(sa.id)) store.data.addas.push(sa); });
      }
      (store.data.bookings || []).forEach(function (b) { b.synced = true; });
      s.online.lastSync = new Date().toISOString();
      store.save();
      renderAll();
      toast('Sync complete.');
      return true;
    }).catch(function () {
      toast('Sync fail — internet / server check karein. Data phone par safe hai.');
      return false;
    });
  }

  /* ================= v2: SMS Outbox (Master) ================= */
  function renderSms() {
    var s = appSettings();
    var ch = $('sms-channel');
    if (ch) ch.value = s.smsChannel || 'sms';
    var outbox = store.data.smsOutbox || [];
    var queued = outbox.filter(function (e) { return e.status === 'queued'; }).length;
    var sent = outbox.filter(function (e) { return e.status === 'sent'; }).length;
    var st = $('sms-status');
    if (st) st.textContent = 'Queued: ' + queued + ' · Sent: ' + sent;
    var list = $('sms-list');
    if (list) {
      list.innerHTML = outbox.slice().reverse().map(function (e) {
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(e.to) + '</span>' +
          '<span class="tag ' + (e.status === 'sent' ? 'green' : 'amber') + '">' + esc(e.status) + '</span></div>' +
          '<div class="rc-sub">' + esc(e.kind) + ' · ' + esc(e.createdAt ? fmtPrintTime(new Date(e.createdAt)) : '') + '</div>' +
          '<div class="rc-line">' + esc(e.text) + '</div></div>';
      }).join('');
    }
    var empty = $('sms-empty');
    if (empty) empty.hidden = outbox.length > 0;
  }

  /* ================= v2: Bus Delay / Cancel (Master) ================= */
  function renderBusAlerts() {
    var dateEl = $('ba-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    fillDepartureSelect($('ba-time'), ($('ba-time') && $('ba-time').value) || state.depTime);
    var list = $('busalert-list');
    if (list) {
      var alerts = (store.data.busAlerts || []).slice().reverse();
      list.innerHTML = alerts.map(function (a) {
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(fmtDateShort(a.date)) + ' · ' + esc(a.time) + '</span>' +
          '<span class="tag ' + (a.kind === 'cancel' ? 'red' : 'amber') + '">' + (a.kind === 'cancel' ? 'CANCELLED' : 'LATE') + '</span></div>' +
          '<div class="rc-line">' + esc(a.reason) + '</div></div>';
      }).join('') || '<p class="hint">Koi alert nahi.</p>';
    }
  }
  function saveBusAlert() {
    var err = $('busalert-error');
    function fail(msg) { if (err) { err.textContent = msg; show(err); } }
    var date = $('ba-date').value || todayStr();
    var time = $('ba-time').value;
    var kind = $('ba-kind').value;
    var reason = $('ba-reason').value.trim();
    if (!reason) { fail('Reason likhein — ye passengers ko SMS jayega.'); return; }
    hide(err);
    store.data.busAlerts.push({ id: uid(), date: date, time: time, kind: kind, reason: reason, createdAt: new Date().toISOString() });
    var affected = (store.data.bookings || []).filter(function (b) {
      return b.date === date && b.time === time && (b.status === 'Confirmed' || b.status === 'Reserved');
    });
    var smsCount = 0;
    affected.forEach(function (b) {
      if (kind === 'cancel') {
        // Operator-cancelled bus: full refund, every seat freed.
        b.refundAmount = b.status === 'Confirmed' ? (b.net || 0) : 0;
        b.status = 'Cancelled';
        b.cancelledAt = new Date().toISOString();
        b.updatedAt = b.cancelledAt;
        b.synced = false;
      }
      if (b.phone) {
        queueSms(b.phone, 'Adil Express: Aap ki bus (' + date + ' ' + time + ') ' +
          (kind === 'cancel' ? 'cancelled' : 'delayed') + ' hai. Wajah: ' + reason + '. Helpline 0321-5858582', 'busalert');
        smsCount++;
      }
    });
    store.save();
    $('ba-reason').value = '';
    renderBusAlerts();
    toast('Alert saved. ' + smsCount + ' passenger(s) ko SMS queue ho gaya.' + (kind === 'cancel' ? ' ' + affected.length + ' booking(s) cancel ho gayi.' : ''));
  }

  /* ================= v2: Closing Excel + Vouchers ================= */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function exportClosingCsv(dateStr) {
    var cols = ['ref', 'bookingNo', 'date', 'time', 'busType', 'stop', 'seat', 'name', 'phone', 'cnic', 'fare', 'addFare', 'discount', 'total', 'net', 'partialPayment', 'status', 'source', 'addaId', 'boarded', 'refundAmount'];
    var lines = [cols.join(',')];
    bookingsOn(dateStr).forEach(function (b) {
      lines.push(cols.map(function (c) { return csvCell(b[c]); }).join(','));
    });
    lines.push('');
    lines.push('CARGO');
    var ccols = ['bilty', 'date', 'from', 'to', 'senderName', 'senderPhone', 'receiverName', 'receiverPhone', 'goods', 'weightKg', 'charges', 'payment', 'status', 'addaId', 'busTime'];
    lines.push(ccols.join(','));
    (store.data.cargo || []).filter(function (c) { return c.date === dateStr; }).forEach(function (c) {
      lines.push(ccols.map(function (k) { return csvCell(c[k]); }).join(','));
    });
    return lines.join('\n');
  }
  function parseCsvLine(line) {
    var out = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (inQ) {
        if (ch === '"') {
          if (line.charAt(i + 1) === '"') { cur += '"'; i++; }
          else inQ = false;
        } else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  function importClosingCsv(text) {
    var lines = String(text || '').split(/\r?\n/);
    var header = null, added = 0;
    var numFields = { fare: 1, addFare: 1, discount: 1, total: 1, net: 1, partialPayment: 1, refundAmount: 1 };
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) { header = null; continue; }
      if (line.trim() === 'CARGO') { header = null; continue; }
      var cells = parseCsvLine(line);
      if (cells[0] === 'ref') { header = cells; continue; }
      if (cells[0] === 'bilty') { header = null; continue; }
      if (!header) continue;
      var row = {};
      header.forEach(function (h, idx) { row[h] = cells[idx] != null ? cells[idx] : ''; });
      if (!row.ref || findBookingByRef(row.ref)) continue;
      var now = new Date();
      var b = {
        ref: row.ref, bookingNo: row.bookingNo || '', date: row.date || '', time: row.time || '',
        busType: row.busType || '', stop: row.stop || '', seat: row.seat || '',
        name: row.name || '', phone: row.phone || '', cnic: row.cnic || '',
        fare: num(row.fare, 0), addFare: num(row.addFare, 0), discount: num(row.discount, 0),
        total: num(row.total, 0), net: num(row.net, 0), partialPayment: num(row.partialPayment, 0),
        status: row.status || 'Confirmed', source: row.source || 'adda', addaId: row.addaId || '',
        boarded: row.boarded === 'true', refundAmount: num(row.refundAmount, 0),
        terminal: '', route: ROUTE, isPassport: false, remarks: '', discountType: '',
        qrPayment: false, tid: '', busNo: '', operator: 'Haji Mazhar',
        createdAt: now.toISOString(), printTime: '', issueTime: '',
        pickupPoint: '', boardedAt: '', cancelledAt: '', synced: false, updatedAt: now.toISOString()
      };
      Object.keys(numFields).forEach(function (k) { if (typeof b[k] !== 'number') b[k] = num(b[k], 0); });
      store.data.bookings.push(b);
      added++;
    }
    if (added) store.save();
    return added;
  }
  function voucherGroups(dateStr) {
    var groups = {};
    bookingsOn(dateStr).forEach(function (b) {
      var k = b.addaId || '';
      if (!groups[k]) groups[k] = { bookings: [], issued: 0, reserved: 0, refunds: 0, cargo: 0 };
      groups[k].bookings.push(b);
      if (b.status === 'Confirmed') groups[k].issued += (b.net || 0);
      if (b.status === 'Reserved') groups[k].reserved += (b.net || 0);
      if (isCancelled(b)) groups[k].refunds += (b.refundAmount || 0);
    });
    (store.data.cargo || []).filter(function (c) { return c.date === dateStr; }).forEach(function (c) {
      var k = c.addaId || '';
      if (!groups[k]) groups[k] = { bookings: [], issued: 0, reserved: 0, refunds: 0, cargo: 0 };
      groups[k].cargo += (c.charges || 0);
    });
    return groups;
  }
  function renderClosing() {
    var dateEl = $('cl-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    var importCard = $('closing-import-card');
    if (importCard) importCard.hidden = APP_MODE !== 'master';
    var date = (dateEl && dateEl.value) || todayStr();
    var groups = voucherGroups(date);
    var keys = Object.keys(groups);
    if (APP_MODE === 'client') {
      var mine = appSettings().myAddaId;
      if (mine) keys = keys.filter(function (k) { return k === mine; });
    }
    var box = $('cl-vouchers');
    if (box) {
      box.innerHTML = keys.length ? keys.map(function (k) {
        var g = groups[k];
        var a = addaById(k);
        var payable = g.issued + g.cargo - g.refunds;
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(a ? a.name : 'Counter/Unknown') + '</span>' +
          '<span class="tag green">' + rs(payable) + '</span></div>' +
          '<div class="rc-line">' + g.bookings.length + ' bookings · Issued ' + rs(g.issued) + ' · Reserved ' + rs(g.reserved) +
          ' · Refunds ' + rs(g.refunds) + ' · Cargo ' + rs(g.cargo) + '</div>' +
          '<div class="btn-row"><button class="btn small" data-voucher="' + esc(k) + '">Voucher</button></div></div>';
      }).join('') : '<p class="hint">Is date par koi booking nahi.</p>';
    }
  }
  function renderVoucher(addaId, dateStr) {
    state.voucherAddaId = addaId || '';
    state.voucherDate = dateStr || todayStr();
    var a = addaById(addaId);
    var groups = voucherGroups(state.voucherDate);
    var g = groups[addaId || ''] || { bookings: [], issued: 0, reserved: 0, refunds: 0, cargo: 0 };
    var payable = g.issued + g.cargo - g.refunds;
    var rows = g.bookings.map(function (b) {
      return '<div class="trow"><span class="k">' + esc(b.ref) + ' · Seat ' + esc(b.seat) + '</span><span class="v">' + rs(b.net) + ' · ' + esc(b.status) + '</span></div>';
    }).join('');
    $('voucher-body').innerHTML = '<div class="ticket">' +
      '<div class="t-center"><div class="logo">ADIL EXPRESS</div>' +
      '<div class="tagline">FINAL VOUCHER</div></div>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Adda</span><span class="v">' + esc(a ? a.name : 'Counter/Unknown') + '</span></div>' +
      '<div class="trow"><span class="k">Date</span><span class="v">' + esc(fmtDateShort(state.voucherDate)) + '</span></div>' +
      '<div class="trow"><span class="k">Bookings</span><span class="v">' + g.bookings.length + '</span></div>' +
      '<hr class="dash">' + rows +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Issued</span><span class="v">' + rs(g.issued) + '</span></div>' +
      '<div class="trow"><span class="k">Reserved</span><span class="v">' + rs(g.reserved) + '</span></div>' +
      '<div class="trow"><span class="k">Refunds</span><span class="v">' + rs(g.refunds) + '</span></div>' +
      '<div class="trow"><span class="k">Cargo</span><span class="v">' + rs(g.cargo) + '</span></div>' +
      '<div class="trow big"><span class="k">Net Payable</span><span class="v">' + rs(payable) + '</span></div>' +
      '<div class="foot"><b>ADIL EXPRESS</b><br>Helpline 0321-5858582</div>' +
      '</div>';
  }
  function voucherText() {
    var a = addaById(state.voucherAddaId);
    var groups = voucherGroups(state.voucherDate);
    var g = groups[state.voucherAddaId || ''] || { bookings: [], issued: 0, reserved: 0, refunds: 0, cargo: 0 };
    var payable = g.issued + g.cargo - g.refunds;
    return ['ADIL EXPRESS — FINAL VOUCHER', 'Adda: ' + (a ? a.name : 'Counter/Unknown'),
      'Date: ' + state.voucherDate, 'Bookings: ' + g.bookings.length,
      'Issued: ' + rs(g.issued), 'Reserved: ' + rs(g.reserved), 'Refunds: ' + rs(g.refunds),
      'Cargo: ' + rs(g.cargo), 'Net Payable: ' + rs(payable), 'Helpline 0321-5858582'].join('\n');
  }

  /* ================= Driver Voucher (per adda, per departure) ================= */
  // Har adda ka apna voucher — us departure ki sirf us adda ki Confirmed
  // bookings. Sale = fares ka total; us se 10% commission, phir operator
  // ke mix expenses (diesel, toll, khana) kat-te hain; baqi Driver Paid.
  function dvoucherKey(addaId, dateStr, timeStr, routeStr) {
    return (addaId || '') + '|' + dateStr + '|' + timeStr + '|' + routeStr;
  }
  function dvoucherExpenses(key) {
    if (!store.data.driverVouchers) store.data.driverVouchers = {};
    var e = store.data.driverVouchers[key] || { diesel: 0, toll: 0, khana: 0 };
    return { diesel: num(e.diesel, 0), toll: num(e.toll, 0), khana: num(e.khana, 0) };
  }
  function saveDvoucherExpenses(key, exp) {
    if (!store.data.driverVouchers) store.data.driverVouchers = {};
    store.data.driverVouchers[key] = { diesel: num(exp.diesel, 0), toll: num(exp.toll, 0), khana: num(exp.khana, 0) };
    store.save();
  }
  function dvoucherBookings(addaId, dateStr, timeStr, routeStr) {
    return (store.data.bookings || []).filter(function (b) {
      return b.date === dateStr && b.time === timeStr && b.route === routeStr &&
        (!addaId || b.addaId === addaId) && b.status === 'Confirmed';
    }).sort(function (a, b) { return String(a.seat).localeCompare(String(b.seat)); });
  }
  function renderDriverVoucherList() {
    var dateEl = $('dv-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    var date = (dateEl && dateEl.value) || todayStr();
    var timeSel = $('dv-time');
    var routeSel = $('dv-route');
    var time = (timeSel && timeSel.value) || state.dvoucherTime || '15:00';
    var route = (routeSel && routeSel.value) || state.dvoucherRoute || ROUTES[0].name;
    fillDepartureSelect(timeSel, time);
    if (routeSel && !routeSel.options.length) {
      routeSel.innerHTML = ROUTES.map(function (r) { return '<option>' + esc(r.name) + '</option>'; }).join('');
      routeSel.value = route;
    }
    state.dvoucherDate = date; state.dvoucherTime = time; state.dvoucherRoute = route;
    var list = (store.data.bookings || []).filter(function (b) {
      return b.date === date && b.time === time && b.route === route && b.status === 'Confirmed';
    });
    var addas = {};
    list.forEach(function (b) { var k = b.addaId || ''; if (!addas[k]) addas[k] = []; addas[k].push(b); });
    var keys = Object.keys(addas);
    if (APP_MODE === 'client') {
      var mine = appSettings().myAddaId;
      if (mine) keys = keys.filter(function (k) { return k === mine; });
    }
    var box = $('dvoucher-list');
    if (box) {
      box.innerHTML = keys.length ? keys.map(function (k) {
        var bs = addas[k];
        var sale = 0; bs.forEach(function (b) { sale += (b.fare || 0); });
        var a = addaById(k);
        return '<div class="rec-card"><div class="rc-head"><span class="rc-title">' + esc(a ? a.name : 'Counter/Unknown') + '</span>' +
          '<span class="tag green">' + rs(sale) + '</span></div>' +
          '<div class="rc-line">' + bs.length + ' seats · Sale ' + rs(sale) + '</div>' +
          '<div class="btn-row"><button class="btn small" data-dvoucher="' + esc(k) + '">Driver Voucher</button></div></div>';
      }).join('') : '<p class="hint">Is departure par koi confirmed booking nahi.</p>';
    }
    var body = $('dvoucher-body'); if (body) body.innerHTML = '';
    var expCard = $('dvoucher-expenses-card'); if (expCard) expCard.hidden = true;
    var pb = $('dvoucher-print-btn'); if (pb) pb.hidden = true;
    var sb = $('dvoucher-share-btn'); if (sb) sb.hidden = true;
  }
  function renderDriverVoucher(addaId, dateStr, timeStr, routeStr) {
    state.dvoucherAddaId = addaId || '';
    state.dvoucherDate = dateStr; state.dvoucherTime = timeStr; state.dvoucherRoute = routeStr;
    var a = addaById(addaId);
    var bs = dvoucherBookings(addaId, dateStr, timeStr, routeStr);
    var key = dvoucherKey(addaId, dateStr, timeStr, routeStr);
    var exp = dvoucherExpenses(key);
    var sale = 0; bs.forEach(function (b) { sale += (b.fare || 0); });
    var commission = Math.round(sale * 0.10);
    var mix = exp.diesel + exp.toll + exp.khana;
    var net = sale - commission - mix;
    var busNo = bs.length ? (bs[0].busNo || '-') : '-';
    var closedBy = bs.length ? (bs[0].operator || '-') : '-';
    var rows = bs.map(function (b) {
      var from = b.pickupPoint || ((addaById(b.addaId) || {}).name) || b.terminal || 'Counter';
      return '<tr><td>' + esc(b.seat) + '</td><td>' + esc(from) + '</td><td>' + esc(b.stop) + '</td><td class="r">' + rs(b.fare || 0) + '</td></tr>';
    }).join('');
    $('dvoucher-body').innerHTML = '<div class="ticket">' +
      '<div class="t-center"><img class="t-logo" src="logo.png" alt="Adil Express">' +
      '<div class="logo">ADIL EXPRESS</div>' +
      '<div class="tagline">DRIVER VOUCHER</div></div>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Terminal</span><span class="v">' + esc(a ? a.name : 'Counter/Unknown') + '</span></div>' +
      '<div class="trow"><span class="k">Date</span><span class="v">' + esc(fmtDateShort(dateStr)) + '</span></div>' +
      '<div class="trow"><span class="k">Departure</span><span class="v">' + esc(time12(timeStr)) + '</span></div>' +
      '<div class="trow"><span class="k">Route</span><span class="v">' + esc(routeStr) + '</span></div>' +
      '<div class="trow"><span class="k">Bus No.</span><span class="v">' + esc(busNo) + '</span></div>' +
      '<div class="trow"><span class="k">Closed By</span><span class="v">' + esc(closedBy) + '</span></div>' +
      '<hr class="dash">' +
      '<table class="dv-table"><tr><th>Seat</th><th>From</th><th>To</th><th class="r">Fare</th></tr>' + rows + '</table>' +
      '<hr class="dash">' +
      '<div class="trow"><span class="k">Total Seats</span><span class="v">' + bs.length + '</span></div>' +
      '<div class="trow"><span class="k">Total Amount (Sale)</span><span class="v">' + rs(sale) + '</span></div>' +
      '<div class="trow"><span class="k">Less: 10% Commission</span><span class="v">- ' + rs(commission) + '</span></div>' +
      '<div class="trow"><span class="k">Less: Diesel</span><span class="v">- ' + rs(exp.diesel) + '</span></div>' +
      '<div class="trow"><span class="k">Less: Toll</span><span class="v">- ' + rs(exp.toll) + '</span></div>' +
      '<div class="trow"><span class="k">Less: Khana</span><span class="v">- ' + rs(exp.khana) + '</span></div>' +
      '<div class="trow big"><span class="k">Net = Driver Paid</span><span class="v">' + rs(net) + '</span></div>' +
      '<hr class="dash">' +
      '<div class="sig-row"><span>Operator: ______________</span><span>Driver: ______________</span></div>' +
      '</div>';
    var expCard = $('dvoucher-expenses-card');
    if (expCard) {
      expCard.hidden = false;
      $('dv-diesel').value = exp.diesel; $('dv-toll').value = exp.toll; $('dv-khana').value = exp.khana;
    }
    var pb = $('dvoucher-print-btn'); if (pb) pb.hidden = false;
    var sb = $('dvoucher-share-btn'); if (sb) sb.hidden = false;
    try { window.scrollTo(0, $('dvoucher-body').offsetTop); } catch (e) { /* ignore */ }
  }
  function driverVoucherText() {
    var a = addaById(state.dvoucherAddaId);
    var bs = dvoucherBookings(state.dvoucherAddaId, state.dvoucherDate, state.dvoucherTime, state.dvoucherRoute);
    var key = dvoucherKey(state.dvoucherAddaId, state.dvoucherDate, state.dvoucherTime, state.dvoucherRoute);
    var exp = dvoucherExpenses(key);
    var sale = 0; bs.forEach(function (b) { sale += (b.fare || 0); });
    var commission = Math.round(sale * 0.10);
    var mix = exp.diesel + exp.toll + exp.khana;
    var net = sale - commission - mix;
    var lines = ['ADIL EXPRESS — DRIVER VOUCHER',
      'Terminal: ' + (a ? a.name : 'Counter/Unknown'),
      'Date: ' + state.dvoucherDate + ' · Departure: ' + state.dvoucherTime + ' · Route: ' + state.dvoucherRoute,
      'Bus No.: ' + (bs.length ? (bs[0].busNo || '-') : '-'),
      'Seats: ' + bs.length + ' · Sale: ' + rs(sale),
      'Less 10% Commission: ' + rs(commission),
      'Less Diesel: ' + rs(exp.diesel) + ' · Toll: ' + rs(exp.toll) + ' · Khana: ' + rs(exp.khana),
      'Net = Driver Paid: ' + rs(net)];
    bs.forEach(function (b) {
      var from = b.pickupPoint || ((addaById(b.addaId) || {}).name) || b.terminal || 'Counter';
      lines.push('Seat ' + b.seat + ' · ' + from + ' to ' + b.stop + ' · ' + rs(b.fare || 0));
    });
    return lines.join('\n');
  }

  /* ================= v2: My Hisab (Client) ================= */
  function renderHisab() {
    var dateEl = $('hs-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    var date = (dateEl && dateEl.value) || todayStr();
    var mine = appSettings().myAddaId;
    var list = bookingsOn(date).filter(function (b) { return !mine || b.addaId === mine; });
    var issued = sumNet(list, 'Confirmed');
    var reserved = sumNet(list, 'Reserved');
    var refunds = 0;
    list.forEach(function (b) { if (isCancelled(b)) refunds += (b.refundAmount || 0); });
    var cargoAmt = 0;
    (store.data.cargo || []).filter(function (c) { return c.date === date && (!mine || c.addaId === mine); })
      .forEach(function (c) { cargoAmt += (c.charges || 0); });
    var net = issued + cargoAmt - refunds;
    var body = $('hs-body');
    if (body) {
      body.innerHTML = kvTable([
        ['Bookings', String(list.length)],
        ['Issued', rs(issued)],
        ['Reserved', rs(reserved)],
        ['Refunds', rs(refunds)],
        ['Cargo', rs(cargoAmt)],
        ['Net Hisab', rs(net)]
      ]) + '<div class="rc-line" style="margin-top:10px">' + (list.map(function (b) {
        return esc(b.ref) + ' · Seat ' + esc(b.seat) + ' · To ' + esc(b.stop) + ' · ' + rs(b.net) + ' · ' + esc(b.status) + (b.source === 'raste' ? ' · Raste se' : '');
      }).join('<br>') || 'Is date par koi booking nahi.') + '</div>';
    }
  }

  /* ================= v2: Adda pick (Client first run) ================= */
  function renderAddaPick() {
    var box = $('addapick-list');
    if (!box) return;
    var actives = (store.data.addas || []).filter(function (a) { return a.active !== false; });
    box.innerHTML = actives.map(function (a) {
      return '<button class="pick-row" data-addapick="' + esc(a.id) + '"><b>' + esc(a.name) + '</b>' +
        '<span>' + esc(a.city || '') + (a.phone ? ' · ' + esc(a.phone) : '') + '</span></button>';
    }).join('') || '<p class="hint">Koi adda available nahi — Master se rabta karein: 0321-5858582</p>';
  }

  /* ================= Events ================= */
  function bindEvents() {
    // Lock / reg
    $('pin-setup-btn').addEventListener('click', setupPin);
    $('pin-unlock-btn').addEventListener('click', function () { tryPin($('pin-entry').value.trim()); });
    $('pin-entry').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryPin($('pin-entry').value.trim()); });
    $('bio-btn').addEventListener('click', tryBiometric);
    $('reg-activate-btn').addEventListener('click', tryActivateKey);
    // Web version: adda User ID + Password login (no monthly key on web).
    $('wl-login-btn').addEventListener('click', tryWebLogin);
    $('wl-pass').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryWebLogin(); });
    $('wl-user').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryWebLogin(); });
    $('adm-login-btn').addEventListener('click', tryAdminLogin);
    $('adm-pass').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryAdminLogin(); });
    $('adm-user').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryAdminLogin(); });
    $('adm-pass2').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryAdminLogin(); });
    $('adm-old-pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryAdminLogin(); });
    $('change-admin-pass-btn').addEventListener('click', changeAdminPassword);
    $('reg-key').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryActivateKey(); });
    $('reg-copy-id-btn').addEventListener('click', function () { copyText(regDeviceId(), 'Phone ID copied.'); });
    $('lock-btn').addEventListener('click', function () { lockApp(); });
    // About
    $('about-activate-btn').addEventListener('click', tryActivateAboutKey);
    $('about-copy-id-btn').addEventListener('click', function () { copyText(regDeviceId(), 'Phone ID copied.'); });
    $('about-back-btn').addEventListener('click', function () { showScreen('menu'); });
    // Settings
    $('settings-back-btn').addEventListener('click', function () { showScreen('menu'); });
    $('change-pin-btn').addEventListener('click', changePin);
    $('bio-toggle').addEventListener('change', function () { setBioEnabled($('bio-toggle').checked); toast($('bio-toggle').checked ? 'Fingerprint / Face unlock on.' : 'Fingerprint / Face unlock off.'); });
    // Home
    $('f-terminal').addEventListener('change', function () { state.terminal = $('f-terminal').value; renderHome(); });
    $('f-route').addEventListener('change', function () {
      state.route = $('f-route').value;
      // Default stop = the end destination of the chosen direction.
      state.stop = state.route === 'Rawalpindi To Karachi' ? 'Karachi' : 'Rawalpindi (Main)';
      state.seat = null;
      renderHome();
    });
    $('f-stop').addEventListener('change', function () { state.stop = $('f-stop').value; renderScheduleList(); });
    $('f-date').addEventListener('change', function () { if ($('f-date').value) state.date = $('f-date').value; renderScheduleList(); });
    $('schedule-list').addEventListener('click', function (e) {
      var t = e.target.closest('.trip');
      if (!t) return;
      state.depTime = t.getAttribute('data-time');
      state.seat = null;
      renderScheduleList();
    });
    $('home-continue-btn').addEventListener('click', function () {
      if (!depFor(state.depTime)) { toast('Pehle departure select karein.'); return; }
      state.seat = null;
      showScreen('seat');
    });
    // Seat map
    $('seat-back-btn').addEventListener('click', function () { showScreen('home'); });
    $('seat-bus').addEventListener('click', function (e) {
      var s = e.target.closest('.seat');
      if (!s) return;
      var id = s.getAttribute('data-seat');
      if (s.classList.contains('issued') || s.classList.contains('reserved')) { showSeatInfo(id); return; }
      state.seat = (state.seat === id) ? null : id;
      renderSeatMap();
    });
    $('seat-continue-btn').addEventListener('click', function () {
      if (!state.seat) { toast('Pehle seat select karein.'); return; }
      renderPax();
      showScreen('pax');
    });
    // Passenger details
    $('pax-back-btn').addEventListener('click', function () { showScreen('seat'); });
    $('p-discount-chk').addEventListener('change', function () {
      if ($('p-discount-chk').checked) show($('p-discount-row')); else hide($('p-discount-row'));
      paxMoney();
    });
    $('p-partial-chk').addEventListener('change', function () {
      if ($('p-partial-chk').checked) show($('p-partial-row')); else hide($('p-partial-row'));
      paxMoney();
    });
    $('p-passport-chk').addEventListener('change', function () {
      if ($('p-passport-chk').checked) { $('p-cnic-label').textContent = 'Passport'; $('p-cnic').placeholder = 'Passport number'; }
      else { $('p-cnic-label').textContent = 'CNIC'; $('p-cnic').placeholder = '00000-0000000-0'; }
    });
    $('p-qr-chk').addEventListener('change', function () {
      $('p-tid').disabled = !$('p-qr-chk').checked;
      if (!$('p-qr-chk').checked) $('p-tid').value = '';
    });
    ['p-discount-amt', 'p-addfare', 'p-partial-amt'].forEach(function (id) {
      $(id).addEventListener('input', paxMoney);
    });
    $('p-book-btn').addEventListener('click', function () { submitBooking('Confirmed'); });
    $('p-save-btn').addEventListener('click', function () { submitBooking('Reserved'); });
    // Ticket
    $('ticket-back-btn').addEventListener('click', function () { showScreen('bookings'); });
    $('ticket-print-btn').addEventListener('click', function () { try { window.print(); } catch (e) { toast('Print nahi ho saka.'); } });
    $('ticket-share-btn').addEventListener('click', function () {
      var b = findBookingByRef(state.ticketRef || '');
      if (!b) return;
      var text = ticketText(b);
      if (navigator.share) {
        navigator.share({ title: 'Adil Express Ticket ' + b.ref, text: text }).catch(function () { copyText(text, 'Ticket copied.'); });
      } else copyText(text, 'Ticket copied.');
    });
    $('ticket-new-btn').addEventListener('click', function () { state.seat = null; showScreen('home'); });
    // Bookings / fetch
    $('bookings-list').addEventListener('click', function (e) {
      var li = e.target.closest('li[data-ref]');
      if (!li) return;
      var b = findBookingByRef(li.getAttribute('data-ref'));
      if (b) { renderTicket(b); showScreen('ticket'); }
    });
    $('fetch-btn').addEventListener('click', runFetch);
    $('fetch-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') runFetch(); });
    $('fetch-results').addEventListener('click', function (e) {
      var li = e.target.closest('li[data-ref]');
      if (!li) return;
      var b = findBookingByRef(li.getAttribute('data-ref'));
      if (b) { renderTicket(b); showScreen('ticket'); }
    });
    // Fare change
    $('fare-back-btn').addEventListener('click', function () { showScreen('menu'); });
    $('fc-bus').addEventListener('change', function () { state.fareBus = $('fc-bus').value; $('fc-new').value = ''; renderFareCurrent(); });
    $('fc-stop').addEventListener('change', function () { state.fareStop = $('fc-stop').value; $('fc-new').value = ''; renderFareCurrent(); });
    $('fc-save-btn').addEventListener('click', saveFare);
    $('fc-cancel-btn').addEventListener('click', function () { showScreen('menu'); });
    // Menu + bottom nav
    document.querySelectorAll('.menu-row').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = btn.getAttribute('data-menu');
        if (m === 'logout') { if (isWebMaster()) adminLogout(); else webLogout(); return; }
        if (m === 'fare') openFareScreen();
        else showScreen(m);
      });
    });
    // Bottom nav (rendered per mode) — delegated so re-renders keep working.
    on('bottom-nav', 'click', function (e) {
      var btn = e.target.closest('.nav-btn');
      if (!btn) return;
      showScreen(btn.getAttribute('data-nav'));
    });
    // Ticket cancel (button rendered inside ticket-body)
    on('ticket-body', 'click', function (e) {
      if (!e.target || e.target.id !== 'ticket-cancel-btn') return;
      var b = findBookingByRef(state.ticketRef || '');
      if (!b) return;
      showModal('Booking ' + b.ref + ' cancel karein? Seat foran free ho jayegi.', [
        { label: 'Cancel Booking', cls: 'danger', onClick: function () {
          var res = cancelBooking(b.ref);
          if (res) {
            renderTicket(findBookingByRef(b.ref));
            toast('Booking cancelled. Refund ' + rs(res.refund) + '.');
          }
        } },
        { label: 'Keep Booking', onClick: null }
      ]);
    });
    // Home raste button
    on('home-raste-btn', 'click', function () { showScreen('raste'); });
    // Settings: my adda + refund
    on('s-myadda-save-btn', 'click', function () {
      appSettings().myAddaId = $('s-myadda').value || '';
      store.save();
      var a = myAdda();
      toast(a ? 'My Adda saved: ' + a.name : 'My Adda cleared.');
    });
    on('s-refund-save-btn', 'click', function () {
      var s = appSettings();
      s.refund.fullHours = Math.max(0, num($('s-refund-hours').value, 12));
      s.refund.partialPercent = Math.min(100, Math.max(0, num($('s-refund-pct').value, 50)));
      store.save();
      toast('Refund settings saved.');
    });
    // Addas
    on('addas-back-btn', 'click', function () { showScreen('menu'); });
    on('adda-save-btn', 'click', saveAdda);
    on('adda-cancel-btn', 'click', clearAddaForm);
    on('addas-list', 'click', function (e) {
      var editId = e.target.getAttribute && e.target.getAttribute('data-adda-edit');
      var removeId = e.target.getAttribute && e.target.getAttribute('data-adda-remove');
      var activateId = e.target.getAttribute && e.target.getAttribute('data-adda-activate');
      if (editId) { editAdda(editId); return; }
      if (removeId) {
        var a = addaById(removeId);
        showModal('Adda "' + (a ? a.name : removeId) + '" remove karein? Purani bookings safe rahengi.', [
          { label: 'Remove', cls: 'danger', onClick: function () {
            var x = addaById(removeId);
            if (x) { x.active = false; store.save(); renderAddas(); toast('Adda removed.'); }
          } },
          { label: 'Cancel', onClick: null }
        ]);
        return;
      }
      if (activateId) {
        var y = addaById(activateId);
        if (y) { y.active = true; store.save(); renderAddas(); toast('Adda active ho gaya.'); }
      }
    });
    // Loyalty
    on('loyalty-back-btn', 'click', function () { showScreen('menu'); });
    on('loy-search-btn', 'click', runLoyaltySearch);
    on('loy-search', 'keydown', function (e) { if (e.key === 'Enter') runLoyaltySearch(); });
    // Reports + expenses
    on('reports-back-btn', 'click', function () { showScreen('menu'); });
    on('rep-seg', 'click', function (e) {
      var btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.repMode = btn.getAttribute('data-rep') || 'daily';
      document.querySelectorAll('#rep-seg .seg-btn').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      renderReports();
    });
    on('rep-date', 'change', renderReports);
    on('exp-save-btn', 'click', saveExpense);
    on('exp-list', 'click', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-exp-del');
      if (!id) return;
      store.data.expenses = (store.data.expenses || []).filter(function (x) { return x.id !== id; });
      store.save();
      renderReports();
      toast('Expense deleted.');
    });
    // Cargo + bilty
    on('cargo-back-btn', 'click', function () { showScreen('menu'); });
    on('cargo-save-btn', 'click', saveCargo);
    on('cargo-list', 'click', function (e) {
      var biltyId = e.target.getAttribute && e.target.getAttribute('data-cargo-bilty');
      var statusId = e.target.getAttribute && e.target.getAttribute('data-cargo-status');
      var delId = e.target.getAttribute && e.target.getAttribute('data-cargo-del');
      if (biltyId) {
        var c = findCargo(biltyId);
        if (c) { renderBilty(c); showScreen('bilty'); }
        return;
      }
      if (statusId) {
        var c2 = findCargo(statusId);
        if (c2) {
          c2.status = c2.status === 'Booked' ? 'Loaded' : 'Delivered';
          store.save();
          renderCargo();
          toast('Cargo ' + c2.bilty + ': ' + c2.status);
        }
        return;
      }
      if (delId) {
        showModal('Cargo ' + delId + ' delete karein?', [
          { label: 'Delete', cls: 'danger', onClick: function () {
            store.data.cargo = (store.data.cargo || []).filter(function (x) { return x.bilty !== delId; });
            store.save();
            renderCargo();
            toast('Cargo deleted.');
          } },
          { label: 'Cancel', onClick: null }
        ]);
      }
    });
    on('bilty-back-btn', 'click', function () { showScreen('cargo'); });
    on('bilty-print-btn', 'click', function () { try { window.print(); } catch (e) { toast('Print nahi ho saka.'); } });
    on('bilty-share-btn', 'click', function () {
      var c = findCargo(state.biltyNo || '');
      if (!c) return;
      var text = biltyText(c);
      if (navigator.share) navigator.share({ title: 'Adil Express Cargo ' + c.bilty, text: text }).catch(function () { copyText(text, 'Bilty copied.'); });
      else copyText(text, 'Bilty copied.');
    });
    // Raste se Sawaari
    on('raste-back-btn', 'click', function () { showScreen('home'); });
    on('raste-save-btn', 'click', saveRaste);
    on('rs-date', 'change', rebuildRasteSeats);
    on('rs-time', 'change', function () { rebuildRasteSeats(); updateRasteFare(); });
    on('rs-stop', 'change', updateRasteFare);
    // Boarding
    on('boarding-back-btn', 'click', function () { showScreen('menu'); });
    on('bd-check-btn', 'click', function () { checkBoarding($('bd-input').value); });
    on('bd-input', 'keydown', function (e) { if (e.key === 'Enter') checkBoarding($('bd-input').value); });
    on('bd-scan-btn', 'click', startBoardingScan);
    on('bd-date', 'change', renderBoardingList);
    on('bd-time', 'change', renderBoardingList);
    // Online
    on('online-back-btn', 'click', function () { showScreen('menu'); });
    on('on-save-btn', 'click', saveOnlineSettings);
    on('on-sync-btn', 'click', function () { syncNow(); });
    on('on-test-btn', 'click', testOnlineConnection);
    // SMS
    on('sms-back-btn', 'click', function () { showScreen('menu'); });
    on('sms-channel', 'change', function () {
      appSettings().smsChannel = $('sms-channel').value;
      store.save();
      toast($('sms-channel').value === 'off' ? 'SMS off — koi SMS nahi jayega.' : 'SMS on — master number 0321-5858582 se jayega.');
    });
    on('sms-send-btn', 'click', function () {
      var n = sendQueuedSms();
      renderSms();
      toast(n ? n + ' SMS bhejne ki koshish ho rahi hai.' : 'Queue khali hai.');
    });
    // Bus alerts
    on('busalert-back-btn', 'click', function () { showScreen('menu'); });
    on('busalert-save-btn', 'click', saveBusAlert);
    // Closing + voucher
    on('closing-back-btn', 'click', function () { showScreen('menu'); });
    on('cl-date', 'change', renderClosing);
    on('cl-export-btn', 'click', function () {
      var date = ($('cl-date') && $('cl-date').value) || todayStr();
      var csv = exportClosingCsv(date);
      var done = false;
      try {
        var blob = new Blob([csv], { type: 'text/csv' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'adil-closing-' + date + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1000);
        done = true;
      } catch (e) { done = false; }
      if (done) toast('Closing file download ho gayi: adil-closing-' + date + '.csv');
      else copyText(csv, 'Closing data copied — file mein paste kar lein.');
    });
    on('cl-import-btn', 'click', function () {
      var input = $('cl-file');
      var files = input && input.files ? Array.prototype.slice.call(input.files) : [];
      if (!files.length) { toast('Pehle adda closing file(s) select karein.'); return; }
      var totalAdded = 0, pending = files.length;
      files.forEach(function (f) {
        var reader = new FileReader();
        reader.onload = function () {
          totalAdded += importClosingCsv(String(reader.result || ''));
          pending--;
          if (pending === 0) {
            var res = $('cl-import-result');
            if (res) res.innerHTML = '<p class="hint">' + totalAdded + ' bookings imported.</p>';
            renderClosing();
            toast(totalAdded + ' bookings imported.');
          }
        };
        reader.onerror = function () {
          pending--;
          if (pending === 0) toast('File parhne mein masla hua.');
        };
        reader.readAsText(f);
      });
    });
    on('cl-vouchers', 'click', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-voucher');
      if (id == null) return;
      renderVoucher(id, ($('cl-date') && $('cl-date').value) || todayStr());
      showScreen('voucher');
    });
    on('voucher-back-btn', 'click', function () { showScreen('closing'); });
    on('voucher-print-btn', 'click', function () { try { window.print(); } catch (e) { toast('Print nahi ho saka.'); } });
    on('voucher-share-btn', 'click', function () {
      var text = voucherText();
      if (navigator.share) navigator.share({ title: 'Adil Express Final Voucher', text: text }).catch(function () { copyText(text, 'Voucher copied.'); });
      else copyText(text, 'Voucher copied.');
    });
    // Driver Voucher
    on('dvoucher-back-btn', 'click', function () { showScreen('menu'); });
    on('dv-date', 'change', renderDriverVoucherList);
    on('dv-time', 'change', renderDriverVoucherList);
    on('dv-route', 'change', renderDriverVoucherList);
    on('dvoucher-list', 'click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-dvoucher]') : null;
      if (!t) return;
      renderDriverVoucher(t.getAttribute('data-dvoucher'), state.dvoucherDate, state.dvoucherTime, state.dvoucherRoute);
    });
    ['dv-diesel', 'dv-toll', 'dv-khana'].forEach(function (id) {
      on(id, 'change', function () {
        var key = dvoucherKey(state.dvoucherAddaId, state.dvoucherDate, state.dvoucherTime, state.dvoucherRoute);
        saveDvoucherExpenses(key, {
          diesel: num($('dv-diesel').value, 0),
          toll: num($('dv-toll').value, 0),
          khana: num($('dv-khana').value, 0)
        });
        renderDriverVoucher(state.dvoucherAddaId, state.dvoucherDate, state.dvoucherTime, state.dvoucherRoute);
      });
    });
    on('dvoucher-print-btn', 'click', function () { try { window.print(); } catch (e) { toast('Print nahi ho saka.'); } });
    on('dvoucher-share-btn', 'click', function () {
      var text = driverVoucherText();
      if (navigator.share) navigator.share({ title: 'Adil Express Driver Voucher', text: text }).catch(function () { copyText(text, 'Driver voucher copied.'); });
      else copyText(text, 'Driver voucher copied.');
    });
    // Hisab
    on('hisab-back-btn', 'click', function () { showScreen('menu'); });
    on('hs-date', 'change', renderHisab);
    // Adda pick
    on('addapick-list', 'click', function (e) {
      var btn = e.target.closest('[data-addapick]');
      if (!btn) return;
      appSettings().myAddaId = btn.getAttribute('data-addapick');
      store.save();
      var a = myAdda();
      toast('Adda selected: ' + (a ? a.name : ''));
      showScreen('home');
    });
  }
  function on(id, ev, fn) {
    var el = $(id);
    if (el) el.addEventListener(ev, fn);
  }

  function fillStaticSelects() {
    var stopSel = $('f-stop');
    stopSel.innerHTML = routeStops(state.route).map(function (s) { return '<option' + (s === state.stop ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    var routeSel = $('f-route');
    if (routeSel) routeSel.value = state.route;
    $('f-date').value = state.date;
    $('f-terminal').value = state.terminal;
    // v2 selects
    fillStopSelect($('cg-from'), 'Karachi', true);
    fillStopSelect($('cg-to'), 'Rawalpindi (Main)', true);
    fillDepartureSelect($('cg-bus'), '15:00');
    fillDepartureSelect($('exp-bus'), '15:00');
    fillDepartureSelect($('rs-time'), state.depTime);
    fillStopSelect($('rs-stop'), state.stop, false);
    fillDepartureSelect($('bd-time'), state.depTime);
    fillDepartureSelect($('ba-time'), state.depTime);
    ['rs-date', 'bd-date', 'ba-date', 'cl-date', 'hs-date', 'rep-date', 'exp-date'].forEach(function (id) {
      var el = $(id);
      if (el && !el.value) el.value = todayStr();
    });
  }

  /* ================= Boot ================= */
  function boot() {
    store.data = store.load();
    store.ensureSections();
    fillStaticSelects();
    renderBottomNav();
    applyModeUi();
    bindEvents();
    lockApp();
  }
  function bootSafe() {
    try { boot(); } catch (e) {
      try { lockApp(); } catch (e2) { /* last resort */ }
    }
  }
  try {
    loadPlugins().then(function () {
      return fetchNativeDeviceId();
    }).then(function () {
      bootSafe();
    }, function () { bootSafe(); });
  } catch (e) { bootSafe(); }
})();
