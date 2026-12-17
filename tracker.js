/* أذكاري — منطق المتابعة (معرّف الشخص، طابور الإرسال، وقراءة حالة المشرف)
   كل الدوال هنا نقيّة قدر الإمكان عشان تنفع تتجرب لوحدها. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TRACKER = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ID_RE = /^[a-f0-9]{32}$/;

  function parsePersonId(search) {
    try {
      var q = new URLSearchParams(search || '');
      var v = (q.get('p') || '').toLowerCase();
      return ID_RE.test(v) ? v : null;
    } catch (e) { return null; }
  }

  function parseSupervisor(search) {
    try {
      var q = new URLSearchParams(search || '');
      if (q.get('view') !== 'supervisor') return null;
      var ids = (q.get('id') || '').toLowerCase().split(',').filter(function (x) { return ID_RE.test(x); });
      return ids.length ? ids : null;
    } catch (e) { return null; }
  }

  function stripParams(href, names) {
    try {
      var u = new URL(href);
      names.forEach(function (n) { u.searchParams.delete(n); });
      return u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : '') + u.hash;
    } catch (e) { return href; }
  }

  function newId() {
    var bytes = [];
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      bytes = Array.prototype.slice.call(crypto.getRandomValues(new Uint8Array(16)));
    } else {
      for (var i = 0; i < 16; i++) bytes.push(Math.floor(Math.random() * 256));
    }
    return bytes.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }

  function enqueue(queue, entry) {
    var out = (queue || []).filter(function (e) { return e.date !== entry.date; });
    out.push(entry);
    return out.slice(-30);
  }

  /* يرسل الطابور. fetchFn قابل للتبديل في الاختبار. بيرجع {sent, left, errors} */
  function flush(queue, opts, fetchFn) {
    var endpoint = opts.endpoint;
    var person = opts.person;
    var list = queue || [];
    if (!endpoint || !person || !list.length) {
      return Promise.resolve({ sent: 0, left: list.length, skipped: true });
    }
    var f = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return Promise.resolve({ sent: 0, left: list.length, skipped: true });

    var sent = 0;
    var errors = 0;
    var remaining = list.slice();

    function step() {
      if (!remaining.length) return Promise.resolve({ sent: sent, left: 0, errors: errors });
      var entry = remaining[0];
      var body = JSON.stringify({ id: person, date: entry.date });
      return Promise.resolve(f(endpoint.replace(/\/$/, '') + '/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        keepalive: true
      })).then(function (res) {
        if (res && res.ok) { sent += 1; remaining.shift(); return step(); }
        errors += 1;
        return { sent: sent, left: remaining.length, errors: errors };
      }).catch(function () {
        errors += 1;
        return { sent: sent, left: remaining.length, errors: errors };
      });
    }
    return step();
  }

  /* تجميع حالة المشرف من رد الخادم لشكل جاهز للعرض النصي */
  function summarize(remote, today) {
    if (!remote || typeof remote !== 'object') return null;
    var days = remote.days || {};
    var last7 = [];
    var d = today;
    for (var i = 0; i < 7; i++) {
      last7.push({ date: d, done: !!days[d] });
      d = shiftDate(d, -1);
    }
    var streak = 0;
    var cur = days[today] ? today : shiftDate(today, -1);
    while (days[cur]) { streak += 1; cur = shiftDate(cur, -1); }
    return { doneToday: !!days[today], streak: streak, last7: last7 };
  }

  function shiftDate(dateStr, delta) {
    var p = String(dateStr).split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  return {
    ID_RE: ID_RE,
    parsePersonId: parsePersonId,
    parseSupervisor: parseSupervisor,
    stripParams: stripParams,
    newId: newId,
    validDate: validDate,
    enqueue: enqueue,
    flush: flush,
    summarize: summarize,
    shiftDate: shiftDate
  };
}));
