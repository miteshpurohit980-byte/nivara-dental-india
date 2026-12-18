/* Demo booking widget. Runs entirely in the browser: invented slots, nothing is sent anywhere. Config: window.CLINIC (js/config.js). */
(function () {
  'use strict';
  var C = window.CLINIC, $ = function (s, r) { return (r || document).querySelector(s); };
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAYL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var money = new Intl.NumberFormat(C.locale, { style: 'currency', currency: C.currency, maximumFractionDigits: 0 });
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // "Now" in the clinic's own timezone, not the visitor's.
  function clinicNow() {
    var p = {}, f = new Intl.DateTimeFormat('en-GB', { timeZone: C.tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    f.formatToParts(new Date()).forEach(function (x) { p[x.type] = +x.value; });
    return { y: p.year, m: p.month, d: p.day, min: p.hour * 60 + p.minute };
  }
  function addDays(o, n) { var t = new Date(Date.UTC(o.y, o.m - 1, o.d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function dow(o) { return new Date(Date.UTC(o.y, o.m - 1, o.d)).getUTCDay(); }
  function key(o) { return o.y + '-' + pad(o.m) + '-' + pad(o.d); }
  function tlabel(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (!C.h12) return pad(h) + ':' + pad(m);
    return ((h % 12) || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'am' : 'pm');
  }
  function dlabel(o) { return DAY[dow(o)] + ' ' + o.d + ' ' + MON[o.m - 1]; }
  // Deterministic "already taken" pattern so the demo looks like a busy practice but is stable per day.
  function taken(o, min) {
    var s = key(o) + min, h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h % 100 < 38;
  }
  function slotsFor(o, now, dur) {
    var hrs = C.hours[dow(o)];
    if (!hrs) return [];
    var out = [], isToday = key(o) === key(now);
    for (var t = hrs[0]; t + dur <= hrs[1]; t += C.step) {
      if (isToday && t < now.min + 60) continue;
      if (!taken(o, t)) out.push(t);
    }
    return out;
  }
  function nextSlot(now, dur) {
    for (var i = 0; i < 14; i++) {
      var d = addDays(now, i), s = slotsFor(d, now, dur);
      if (s.length) return { d: d, t: s[0], i: i };
    }
    return null;
  }
  function when(sl) {
    var w = sl.i === 0 ? 'Today' : sl.i === 1 ? 'Tomorrow' : dlabel(sl.d);
    return w + ' at ' + tlabel(sl.t);
  }

  var now = clinicNow();

  // Open-now line and hours table highlighting.
  (function () {
    var hrs = C.hours[dow(now)], open = hrs && now.min >= hrs[0] && now.min < hrs[1], txt;
    if (open) txt = 'Open now · until ' + tlabel(hrs[1]);
    else {
      var nx = null;
      for (var i = 0; i < 8 && !nx; i++) { var d = addDays(now, i), h = C.hours[dow(d)]; if (h && (i > 0 || now.min < h[0])) nx = { i: i, h: h, d: d }; }
      txt = 'Closed now' + (nx ? ' · opens ' + (nx.i === 0 ? 'today' : nx.i === 1 ? 'tomorrow' : DAYL[dow(nx.d)]) + ' ' + tlabel(nx.h[0]) : '');
    }
    document.querySelectorAll('[data-open-now]').forEach(function (e) { e.innerHTML = '<span class="dot ' + (open ? 'on' : 'off') + '" aria-hidden="true"></span>' + esc(txt); });
    document.querySelectorAll('.hours tr[data-dow]').forEach(function (r) { if (+r.dataset.dow === dow(now)) r.classList.add('today'); });
    var ns = nextSlot(now, 30);
    document.querySelectorAll('[data-next-slot]').forEach(function (e) { e.textContent = ns ? when(ns) : 'Call us'; });
    document.querySelectorAll('[data-year]').forEach(function (e) { e.textContent = now.y; });
  })();

  var nav = $('.menu-btn'), mn = $('nav.main');
  if (nav) nav.addEventListener('click', function () { var o = mn.classList.toggle('open'); nav.setAttribute('aria-expanded', o); });

  var root = $('#book-widget');
  if (!root) return;
  var st = { step: 1, reason: null, day: null, time: null, name: '', phone: '' };
  var firstHash = (location.hash.match(/^#book-(.+)$/) || [])[1];

  function steps(n) {
    var l = ['Reason', 'Time', 'Confirm'];
    return '<ol class="steps" aria-label="Booking steps">' + l.map(function (x, i) { return '<li class="' + (i + 1 === n ? 'on' : i + 1 < n ? 'done' : '') + '"' + (i + 1 === n ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + x + '</li>'; }).join('') + '</ol>';
  }
  function priceOf(r) { return (r.from ? 'from ' : '') + money.format(r.price); }
  function render(focusSel) {
    var h = '<h2 id="book-h" tabindex="-1">' + esc(C.t.bookTitle) + '</h2>' + steps(Math.min(st.step, 3));
    if (st.step === 1) {
      h += (C.insurance ? C.insurance : '') + '<p class="hint" style="margin-top:0">' + esc(C.t.pickReason) + '</p><div class="tiles">' +
        C.reasons.map(function (r) {
          var ns = nextSlot(now, r.mins);
          return '<button class="tile" data-reason="' + r.id + '"><span><strong>' + esc(r.title) + '</strong><small>' + esc(r.sub) + ' · ' + r.mins + ' min' + (ns ? ' · next: ' + esc(when(ns)) : '') + '</small></span><span class="pr">' + esc(priceOf(r)) + '<small>sample price</small></span></button>';
        }).join('') + '</div>';
    } else if (st.step === 2) {
      var r = byId(st.reason);
      h += '<p class="sel">' + esc(r.title) + ' · ' + r.mins + ' min · ' + esc(priceOf(r)) + ' <button class="linkbtn" data-back="1">Change</button></p>';
      h += '<div class="days" role="group" aria-label="Choose a day">';
      var shown = 0;
      for (var i = 0; i < 14 && shown < 7; i++) {
        var d = addDays(now, i);
        if (!C.hours[dow(d)]) continue;
        if (!slotsFor(d, now, r.mins).length) continue;
        shown++;
        if (!st.day) st.day = key(d);
        h += '<button class="day" data-day="' + key(d) + '" aria-pressed="' + (key(d) === st.day) + '"><strong>' + (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY[dow(d)]) + '</strong><br><small>' + d.d + ' ' + MON[d.m - 1] + '</small></button>';
      }
      h += '</div><div class="slots" role="group" aria-label="Choose a time">';
      var dd = parseKey(st.day);
      slotsFor(dd, now, r.mins).forEach(function (t) { h += '<button class="slot' + (t >= 1020 || dow(dd) === 6 ? ' ev' : '') + '" data-time="' + t + '">' + tlabel(t) + '</button>'; });
      h += '</div><p class="hint">' + esc(C.t.slotHint) + '</p>';
    } else if (st.step === 3) {
      var r3 = byId(st.reason), dd3 = parseKey(st.day);
      h += '<p class="sel">' + esc(DAYL[dow(dd3)] + ' ' + dd3.d + ' ' + MON[dd3.m - 1] + ' at ' + tlabel(st.time)) + ' <button class="linkbtn" data-back="2">Change</button></p>' +
        '<div class="summary" aria-label="Summary"><div class="row"><span>' + esc(r3.title) + ' (' + r3.mins + ' min)</span><span>' + esc(priceOf(r3)) + '</span></div><div class="row"><span>Booking fee</span><span>' + esc(money.format(0)) + '</span></div><div class="row tot"><span>' + esc(C.t.payLine) + '</span><span>' + esc(priceOf(r3)) + '</span></div><p class="hint">' + esc(r3.note || '') + '</p></div>' +
        '<form id="bf" novalidate><label for="nm">Your name</label><input id="nm" type="text" autocomplete="name" value="' + esc(st.name) + '">' +
        '<label for="ph">Mobile number</label><input id="ph" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(st.phone) + '"><p class="hint">' + esc(C.t.phoneHint) + '</p>' +
        '<p id="er" class="err" role="alert" hidden></p><button class="btn btn-cta" style="width:100%;margin-top:14px" type="submit">' + esc(C.t.confirm) + ' · ' + esc(priceOf(r3)) + '</button></form>' +
        '<p class="hint">' + esc(C.t.demoNote) + '</p>';
    } else {
      var r4 = byId(st.reason), d4 = parseKey(st.day);
      h = '<div class="ok" role="status"><h3 tabindex="-1" id="done-h">' + esc(C.t.doneTitle) + '</h3><p><strong>' + esc(r4.title) + '</strong><br>' + esc(DAYL[dow(d4)] + ' ' + d4.d + ' ' + MON[d4.m - 1] + ', ' + tlabel(st.time)) + '<br>' + esc(C.name) + ', ' + esc(C.addrShort) + '</p><p>' + esc(priceOf(r4)) + ' · ' + esc(r4.note || '') + '</p>' +
        '<p>' + esc(C.t.doneNext.replace('{name}', st.name)) + '</p>' +
        '<div class="cta-row"><button class="btn btn-cta wide" data-ics="1">Add to calendar</button><button class="btn btn-line" data-back="2">Change time</button><button class="btn btn-line" data-cancel="1">Cancel booking</button></div></div>';
    }
    root.innerHTML = h;
    var f = focusSel ? $(focusSel, root) : $('#book-h', root);
    if (f && focusSel) f.focus();
  }
  function byId(id) { return C.reasons.filter(function (r) { return r.id === id; })[0]; }
  function parseKey(k) { var a = k.split('-'); return { y: +a[0], m: +a[1], d: +a[2] }; }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.reason) { st.reason = b.dataset.reason; st.day = null; st.step = 2; render('#book-h'); }
    else if (b.dataset.day) { st.day = b.dataset.day; render(); $('[data-day="' + st.day + '"]', root).focus(); }
    else if (b.dataset.time) { st.time = +b.dataset.time; st.step = 3; render('#nm'); }
    else if (b.dataset.back) { st.step = +b.dataset.back; if (st.step === 1) st.day = null; render('#book-h'); }
    else if (b.dataset.cancel) { st = { step: 1, reason: null, day: null, time: null, name: '', phone: '' }; render('#book-h'); root.insertAdjacentHTML('afterbegin', '<p class="note" role="status">Booking cancelled. Nothing was stored.</p>'); }
    else if (b.dataset.ics) { ics(); }
  });
  root.addEventListener('submit', function (e) {
    e.preventDefault();
    var nm = $('#nm', root).value.trim(), ph = $('#ph', root).value.trim(), er = $('#er', root), digits = ph.replace(/\D/g, '');
    st.name = nm; st.phone = ph;
    if (!nm) { er.textContent = 'Please enter your name.'; er.hidden = false; $('#nm', root).focus(); return; }
    if (digits.length < C.phoneMin) { er.textContent = C.t.phoneErr; er.hidden = false; $('#ph', root).focus(); return; }
    st.step = 4; render('#done-h');
  });
  function ics() {
    var r = byId(st.reason), d = parseKey(st.day), s = d.y + pad(d.m) + pad(d.d) + 'T' + pad(Math.floor(st.time / 60)) + pad(st.time % 60) + '00', e = st.time + r.mins,
      en = d.y + pad(d.m) + pad(d.d) + 'T' + pad(Math.floor(e / 60)) + pad(e % 60) + '00';
    var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Demo clinic//EN', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@demo.invalid', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;TZID=' + C.tz + ':' + s, 'DTEND;TZID=' + C.tz + ':' + en,
      'SUMMARY:' + r.title + ' - ' + C.name + ' (DEMO)', 'LOCATION:' + C.addrShort, 'DESCRIPTION:Demo booking only. Not a real appointment.', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' })); a.download = 'appointment.ics'; document.body.appendChild(a); a.click(); a.remove();
  }
  render();
  if (firstHash && byId(firstHash)) { st.reason = firstHash; st.step = 2; render(); }
})();
