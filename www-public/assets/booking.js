/* Adil Express — public online booking (v2.0.7).
 *
 * Data below is copied from the counter app (POS study, 27 Nov 2026):
 * same stops, same departures, same fares. Online booking is open for
 * the 15:00 and 18:00 departures only (the POS marks 09:00 and 13:00
 * "Online Blocked").
 *
 * ONLINE SEATS: the owner decides which seats an online user may book.
 * Until he gives the seat numbers, the list is EMPTY and every seat
 * shows as "Counter only" — the page still shows live availability
 * and fares, and booking stays at the counter. Fill the lists below
 * (seat ids exactly as in the counter app, e.g. '12', '5 UP') and
 * online booking opens for those seats only.
 */
'use strict';

var ONLINE_SEATS = {
  'Luxury 49': [],
  'Sleeper': [],
  'Business Class Sleeper': []
};

var STOPS = ['Chakwal', 'Balkasar', 'Talagang', 'Kalarkahar', 'Bhera', 'Salam',
  'Faisalabad', 'Shorkot', 'Multan', 'Rawalpindi (Main)', 'Pindi Gheb',
  'Mianwali', 'Khanewal', 'Abdul Hakeem', 'Toba', 'Gojra', 'Sialmor',
  'Lillah inter change', 'Chakri interchange', 'Pindi Bhattian'];
var RETURN_STOPS = STOPS.slice().reverse().filter(function (s) { return s !== 'Rawalpindi (Main)'; }).concat(['Karachi']);
var ROUTES = {
  'Karachi To Rawalpindi': STOPS,
  'Rawalpindi To Karachi': RETURN_STOPS
};
var DEPARTURES = [
  { time: '09:00', busType: 'Luxury 49', online: 'Blocked' },
  { time: '13:00', busType: 'Sleeper', online: 'Blocked' },
  { time: '15:00', busType: 'Luxury 49', online: 'Active' },
  { time: '18:00', busType: 'Business Class Sleeper', online: 'Active' }
];
var VERIFIED_FARES = {
  'Luxury 49|Rawalpindi (Main)': 7000, 'Luxury 49|Multan': 7000, 'Luxury 49|Chakwal': 6500,
  'Sleeper|Rawalpindi (Main)': 14000, 'Sleeper|Multan': 8500, 'Sleeper|Faisalabad': 8500, 'Sleeper|Chakwal': 8500,
  'Business Class Sleeper|Rawalpindi (Main)': 14000
};
var PROVISIONAL_DEFAULT = { 'Luxury 49': 6500, 'Sleeper': 8500, 'Business Class Sleeper': 14000 };
var RETURN_END_FARE = { 'Luxury 49': 7000, 'Sleeper': 14000, 'Business Class Sleeper': 14000 };

function getFare(busType, stop, routeName) {
  var key = busType + '|' + stop;
  if (routeName === 'Rawalpindi To Karachi') {
    if (stop === 'Karachi') return { fare: RETURN_END_FARE[busType] || 0, verified: false };
    return { fare: PROVISIONAL_DEFAULT[busType] || 0, verified: false };
  }
  if (Object.prototype.hasOwnProperty.call(VERIFIED_FARES, key)) return { fare: VERIFIED_FARES[key], verified: true };
  return { fare: PROVISIONAL_DEFAULT[busType] || 0, verified: false };
}

/* Seat layouts — same as the counter app. */
function buildLuxurySeats() {
  var rows = [];
  for (var r = 0; r < 11; r++) {
    var b = r * 4;
    rows.push([
      { id: String(b + 4), kind: 'seat' }, { id: String(b + 3), kind: 'seat' }, 'aisle',
      { id: String(b + 2), kind: 'seat' }, { id: String(b + 1), kind: 'seat' }
    ]);
  }
  rows.push([
    { id: '49', kind: 'seat' }, { id: '48', kind: 'seat' }, { id: '47', kind: 'seat' },
    { id: '46', kind: 'seat' }, { id: '45', kind: 'seat' }
  ]);
  return rows;
}
function buildSleeperSeats() {
  var rows = [];
  for (var r = 0; r < 10; r++) {
    var b = r * 3, suf = (r % 2 === 0) ? 'UP' : 'Down';
    rows.push([{ id: (b + 3) + ' ' + suf, kind: 'seat' }, { id: (b + 2) + ' ' + suf, kind: 'seat' }, { id: (b + 1) + ' ' + suf, kind: 'seat' }]);
  }
  return rows;
}
function buildBusinessSeats() {
  var rows = [];
  for (var r = 0; r < 10; r++) {
    var b = r * 3, suf = (r % 2 === 0) ? 'DWON' : 'UP';
    rows.push([{ id: (b + 1) + ' ' + suf, kind: 'seat' }, 'gap', { id: (b + 2) + ' ' + suf, kind: 'seat' }, { id: (b + 3) + ' ' + suf, kind: 'seat' }]);
  }
  var dRoom = [], uRoom = [];
  for (var i = 31; i <= 35; i++) dRoom.push({ id: i + ' D.ROOM', kind: 'room' });
  for (var j = 36; j <= 40; j++) uRoom.push({ id: j + ' U.ROOM', kind: 'room' });
  rows.push(dRoom); rows.push(uRoom);
  return rows;
}
function buildSeatMap(busType) {
  if (busType === 'Luxury 49') return buildLuxurySeats();
  if (busType === 'Sleeper') return buildSleeperSeats();
  return buildBusinessSeats();
}

/* ---------- state ---------- */
var sel = { route: 'Karachi To Rawalpindi', stop: 'Rawalpindi (Main)', date: '', time: '', seat: null, busType: '' };
var taken = {}; // seat id -> true (issued or reserved, from the server)

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function todayStr(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function showMsg(html, cls) { var m = $('msg'); m.innerHTML = html ? '<div class="' + (cls || 'note') + '">' + html + '</div>' : ''; }

function fillStops() {
  var stops = ROUTES[sel.route];
  var s = $('bk-stop');
  s.innerHTML = stops.map(function (st) { return '<option value="' + esc(st) + '"' + (st === sel.stop ? ' selected' : '') + '>' + esc(st) + '</option>'; }).join('');
}
function fillTimes() {
  var box = $('bk-times');
  box.innerHTML = '';
  DEPARTURES.forEach(function (d) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = d.time + (d.online === 'Blocked' ? ' (counter)' : '');
    if (d.online === 'Blocked') b.disabled = true;
    if (sel.time === d.time) b.className = 'sel';
    b.onclick = function () { sel.time = d.time; sel.busType = d.busType; sel.seat = null; fillTimes(); loadSeats(); };
    box.appendChild(b);
  });
}

function loadSeats() {
  var hint = $('seat-hint'), map = $('seatmap'), legend = $('seat-legend');
  if (!sel.time) { hint.textContent = 'Choose a departure time to see the seat map.'; map.innerHTML = ''; legend.style.display = 'none'; updateFare(); return; }
  hint.textContent = 'Loading live seat map…';
  var url = '/api/bookings?date=' + encodeURIComponent(sel.date) + '&time=' + encodeURIComponent(sel.time) + '&route=' + encodeURIComponent(sel.route);
  fetch(url).then(function (r) { return r.json(); }).then(function (data) {
    taken = {};
    (data.bookings || []).forEach(function (b) {
      if (b.date === sel.date && b.time === sel.time && (b.route || 'Karachi To Rawalpindi') === sel.route) {
        if (b.status === 'Confirmed' || b.status === 'Reserved') taken[b.seat] = true;
      }
    });
    renderSeats();
  }).catch(function () {
    hint.textContent = 'Seat map could not be loaded. Please call the helpline 0321-5858582.';
    map.innerHTML = '';
  });
}

function renderSeats() {
  var hint = $('seat-hint'), map = $('seatmap'), legend = $('seat-legend');
  var pool = ONLINE_SEATS[sel.busType] || [];
  var rows = buildSeatMap(sel.busType);
  map.innerHTML = '';
  rows.forEach(function (row) {
    var div = document.createElement('div');
    div.className = 'srow';
    row.forEach(function (c) {
      if (c === 'aisle') { var a = document.createElement('span'); a.className = 'aisle'; div.appendChild(a); return; }
      if (c === 'gap') { var g = document.createElement('span'); g.className = 'gap'; div.appendChild(g); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.id;
      b.className = 'seat' + (c.kind === 'room' ? ' room' : '');
      if (taken[c.id]) { b.classList.add('booked'); b.disabled = true; b.title = 'Booked'; }
      else if (pool.indexOf(c.id) === -1) { b.classList.add('counter'); b.disabled = true; b.title = 'Counter only — book at the terminal'; }
      else {
        b.classList.add('free');
        if (sel.seat === c.id) b.classList.add('sel');
        b.onclick = function () { sel.seat = c.id; renderSeats(); updateFare(); };
      }
      div.appendChild(b);
    });
    map.appendChild(div);
  });
  legend.style.display = 'flex';
  if (pool.length === 0) {
    hint.innerHTML = 'Online booking seats are being set up — every seat on this bus is <b>counter only</b> for now. Please book at the terminal or call <b>0321-5858582</b>.';
  } else {
    var free = 0;
    rows.forEach(function (row) { row.forEach(function (c) { if (c && c !== 'aisle' && c !== 'gap' && !taken[c.id] && pool.indexOf(c.id) !== -1) free++; }); });
    hint.textContent = free + ' seat(s) available online on this bus. Grey-blue seats are counter only.';
  }
  updateFare();
}

function updateFare() {
  var box = $('fare-box'), btn = $('bk-confirm');
  if (!sel.seat) { box.textContent = 'Select a seat to see your fare.'; btn.disabled = true; return; }
  var f = getFare(sel.busType, sel.stop, sel.route);
  box.innerHTML = 'Seat <b>' + esc(sel.seat) + '</b> &middot; ' + esc(sel.busType) + ' &middot; <b>Rs ' + f.fare.toLocaleString('en-US') + '</b>' +
    (f.verified ? '' : ' <span class="tag">provisional — confirm at counter</span>') +
    '<br><span class="muted">Pay at the counter. Your booking is saved as Reserved.</span>';
  btn.disabled = false;
}

$('bk-confirm').onclick = function () {
  var name = $('bk-name').value.trim();
  var phone = $('bk-phone').value.trim();
  if (!sel.seat) { showMsg('Please select a seat first.', 'err'); return; }
  if (!name) { showMsg('Please enter the passenger name.', 'err'); return; }
  if (!phone) { showMsg('Please enter a phone number.', 'err'); return; }
  var f = getFare(sel.busType, sel.stop, sel.route);
  var d = sel.date.replace(/-/g, '');
  var ref = 'AX-' + d + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  var booking = {
    ref: ref, date: sel.date, time: sel.time, busType: sel.busType, seat: sel.seat,
    stop: sel.stop, route: sel.route, name: name, phone: phone, fare: f.fare,
    status: 'Reserved', addaId: 'ONLINE',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  $('bk-confirm').disabled = true;
  $('bk-confirm').textContent = 'Saving…';
  fetch('/api/sync', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookings: [booking], cargo: [], addas: [] })
  }).then(function (r) { return r.json(); }).then(function (res) {
    if (!res || !res.ok) throw new Error('save failed');
    $('form-card').style.display = 'none';
    $('done-ref').textContent = ref;
    $('done-kv').innerHTML =
      '<span>Passenger</span><b>' + esc(name) + '</b>' +
      '<span>Phone</span><b>' + esc(phone) + '</b>' +
      '<span>Route</span><b>' + esc(sel.route) + '</b>' +
      '<span>Stop</span><b>' + esc(sel.stop) + '</b>' +
      '<span>Date</span><b>' + esc(sel.date) + '</b>' +
      '<span>Departure</span><b>' + esc(sel.time) + ' &middot; ' + esc(sel.busType) + '</b>' +
      '<span>Seat</span><b>' + esc(sel.seat) + '</b>' +
      '<span>Fare</span><b>Rs ' + f.fare.toLocaleString('en-US') + (f.verified ? '' : ' (provisional)') + '</b>' +
      '<span>Status</span><b>Reserved — pay at counter</b>';
    $('done-card').style.display = 'block';
    showMsg('', '');
    window.scrollTo(0, 0);
  }).catch(function () {
    showMsg('Booking could not be saved. Please try again or call the helpline 0321-5858582.', 'err');
    $('bk-confirm').disabled = false;
    $('bk-confirm').textContent = 'Confirm Booking';
  });
};

$('done-again').onclick = function () {
  $('done-card').style.display = 'none';
  $('form-card').style.display = 'block';
  sel.seat = null;
  $('bk-name').value = '';
  $('bk-phone').value = '';
  $('bk-confirm').textContent = 'Confirm Booking';
  loadSeats();
};

/* ---------- init ---------- */
(function init() {
  var q = new URLSearchParams(window.location.search);
  var r = q.get('route');
  if (r && ROUTES[r]) sel.route = r;
  sel.stop = sel.route === 'Rawalpindi To Karachi' ? 'Karachi' : 'Rawalpindi (Main)';
  sel.date = todayStr();
  var dt = $('bk-date');
  dt.value = sel.date;
  dt.min = sel.date;
  var max = new Date(); max.setDate(max.getDate() + 30);
  dt.max = todayStr(max);
  dt.onchange = function () { if (dt.value) { sel.date = dt.value; sel.seat = null; loadSeats(); } };
  $('bk-route').value = sel.route;
  $('bk-route').onchange = function () {
    sel.route = $('bk-route').value;
    sel.stop = sel.route === 'Rawalpindi To Karachi' ? 'Karachi' : 'Rawalpindi (Main)';
    sel.seat = null;
    fillStops(); loadSeats();
  };
  $('bk-stop').onchange = function () { sel.stop = $('bk-stop').value; sel.seat = null; updateFare(); };
  fillStops();
  fillTimes();
})();
