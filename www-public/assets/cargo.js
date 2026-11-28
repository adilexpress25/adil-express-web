/* Adil Express — public cargo tracking (preview: booking removed).
 * Passengers can only TRACK by bilty number. Cargo booking is done
 * at the counter by the admin or the adda. */
'use strict';

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function trackCargo() {
  var bilty = $('cg-track').value.trim().toUpperCase();
  var out = $('cg-result');
  if (!bilty) { out.innerHTML = '<p class="muted">Enter a bilty number to track your parcel.</p>'; return; }
  out.innerHTML = '<p class="muted">Searching…</p>';
  fetch('/api/cargo').then(function (r) { return r.json(); }).then(function (data) {
    var found = null;
    (data.cargo || []).forEach(function (c) { if (String(c.bilty).toUpperCase() === bilty) found = c; });
    if (!found) { out.innerHTML = '<div class="err">No parcel found with bilty <b>' + esc(bilty) + '</b>. Check the number and try again.</div>'; return; }
    out.innerHTML = '<div class="ticket"><div class="ref">' + esc(found.bilty) + '</div>' +
      '<div class="kv">' +
      '<span>Status</span><b>' + esc(found.status || 'Booked') + '</b>' +
      '<span>Route</span><b>' + esc(found.from) + ' &rarr; ' + esc(found.to) + '</b>' +
      '<span>Date</span><b>' + esc(found.date || '') + '</b>' +
      '<span>Bus</span><b>' + esc(found.busTime || '') + '</b>' +
      '<span>Parcel</span><b>' + esc(found.goods || '') + '</b>' +
      '<span>Weight</span><b>' + esc(found.weightKg || 0) + ' kg</b>' +
      '<span>Receiver</span><b>' + esc(found.receiverName || '') + '</b>' +
      '</div></div>';
  }).catch(function () {
    out.innerHTML = '<div class="err">Tracking is unavailable right now. Please call the helpline 0321-5858582.</div>';
  });
}
$('cg-track-btn').onclick = trackCargo;
$('cg-track').addEventListener('keydown', function (e) { if (e.key === 'Enter') trackCargo(); });
