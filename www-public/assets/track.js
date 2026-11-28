/* Adil Express — public ticket tracking (preview: name/phone search).
 * One box searches by booking reference (exact), passenger name
 * (partial, case-insensitive, min 3 letters) or mobile number
 * (digits, dashes/spaces ignored, min 6 digits). */
'use strict';

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function digits(s) { return String(s || '').replace(/\D/g, ''); }

function showTicket(b) {
  var out = $('tr-result');
  var fare = b.fare != null ? 'Rs ' + Number(b.fare).toLocaleString('en-US') : '—';
  out.innerHTML = '<div class="ticket"><div class="ref">' + esc(b.ref) + '</div>' +
    '<div class="kv">' +
    '<span>Passenger</span><b>' + esc(b.name || b.passenger || '') + '</b>' +
    '<span>Phone</span><b>' + esc(b.phone || '') + '</b>' +
    '<span>Route</span><b>' + esc(b.route || 'Karachi To Rawalpindi') + '</b>' +
    '<span>Stop</span><b>' + esc(b.stop || '') + '</b>' +
    '<span>Date</span><b>' + esc(b.date || '') + '</b>' +
    '<span>Departure</span><b>' + esc(b.time || '') + ' &middot; ' + esc(b.busType || '') + '</b>' +
    '<span>Seat</span><b>' + esc(b.seat || '') + '</b>' +
    '<span>Fare</span><b>' + fare + '</b>' +
    '<span>Status</span><b>' + esc(b.status || '') + '</b>' +
    '</div></div>' +
    (b.status === 'Reserved'
      ? '<p class="muted" style="margin-top:12px">Status is Reserved — pay at the counter to collect your ticket.</p>'
      : '');
}

function track() {
  var q = $('tr-ref').value.trim();
  var out = $('tr-result');
  if (!q) { out.innerHTML = '<p class="muted">Enter a booking reference, name or mobile number.</p>'; return; }
  var qUp = q.toUpperCase();
  var qDigits = digits(q);
  var isPhone = qDigits.length >= 6 && qDigits.length === q.replace(/[\s\-]/g, '').length;
  if (!isPhone && q.length < 3) { out.innerHTML = '<p class="muted">Type at least 3 letters of the name.</p>'; return; }
  out.innerHTML = '<p class="muted">Searching…</p>';
  fetch('/api/bookings').then(function (r) { return r.json(); }).then(function (data) {
    var list = data.bookings || [];
    var matches = list.filter(function (b) {
      if (String(b.ref).toUpperCase() === qUp) return true;
      if (isPhone) {
        var ph = digits(b.phone);
        if (ph && ph.indexOf(qDigits) !== -1) return true;
      } else {
        var name = String(b.name || b.passenger || '').toUpperCase();
        if (name && name.indexOf(qUp) !== -1) return true;
      }
      return false;
    });
    if (!matches.length) {
      out.innerHTML = '<div class="err">No booking found for <b>' + esc(q) + '</b>. Check it and try again, or call the helpline 0321-5858582.</div>';
      return;
    }
    if (matches.length === 1) { showTicket(matches[0]); return; }
    var html = '<p style="margin-bottom:10px">Found <b>' + matches.length + '</b> bookings. Choose one:</p>';
    matches.forEach(function (b, i) {
      html += '<div class="card" style="margin-bottom:8px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px">' +
        '<div><b>' + esc(b.name || b.passenger || '') + '</b> &middot; ' + esc(b.ref) + '<br>' +
        '<span class="muted">' + esc(b.date || '') + ' &middot; ' + esc(b.time || '') + ' &middot; Seat ' + esc(b.seat || '') + ' &middot; ' + esc(b.stop || '') + '</span></div>' +
        '<button class="btn" data-i="' + i + '">View</button></div>';
    });
    out.innerHTML = html;
    out.querySelectorAll('button[data-i]').forEach(function (btn) {
      btn.onclick = function () { showTicket(matches[Number(btn.getAttribute('data-i'))]); };
    });
  }).catch(function () {
    out.innerHTML = '<div class="err">Tracking is unavailable right now. Please call the helpline 0321-5858582.</div>';
  });
}
$('tr-btn').onclick = track;
$('tr-ref').addEventListener('keydown', function (e) { if (e.key === 'Enter') track(); });
(function init() {
  var q = new URLSearchParams(window.location.search);
  var r = q.get('ref');
  if (r) { $('tr-ref').value = r; track(); }
})();
