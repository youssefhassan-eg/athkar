/* أذكاري — منطق المتابعة (معرّف الشخص، إرسال اليوم، وقراءة حالة المشرف)
   كل الدوال هنا نقيّة قدر الإمكان عشان تنفع تتجرب لوحدها.

   ملاحظة مهمة: القراءة بتتم عن طريق وسم سكربت (JSONP) والإرسال عن طريق
   navigator.sendBeacon، مش عن طريق fetch عادي. السبب إن بعض الشبكات
   والمتصفحات بتمنع طلبات fetch بين نطاقين (CORS) لخدمة المتابعة،
   وكانت الصفحة بتظهر رسالة فشل رغم إن الخدمة شغالة. الوسم والإرسال
   الخلفي مش بيخضعوا لنفس المنع. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TRACKER = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var G = (typeof self !== 'undefined' && self) ? self
        : (typeof globalThis !== 'undefined' ? globalThis : {});

  var ID_RE = /^[a-f0-9]{32}$/;
  var CB_RE = /^[A-Za-z_$][A-Za-z0-9_$]{0,60}$/;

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

  /* أسماء اختيارية للمتابعين في نفس ترتيب المعرّفات: ?view=supervisor&id=..,..&name=أحمد,سارة */
  function parseNames(search, count) {
    var out = [];
    try {
      var q = new URLSearchParams(search || '');
      var raw = (q.get('name') || '').split(',');
      for (var i = 0; i < count; i++) out.push((raw[i] || '').trim());
    } catch (e) { out = []; }
    return out;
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

  /* ---------- قراءة حالة شخص (JSONP) ---------- */

  /* بيرجع { ok: true, data } أو { ok: false, reason: 'timeout' | 'network' | 'bad' } */
  function loadStatus(endpoint, id, opts) {
    var o = opts || {};
    var doc = o.document || (typeof document !== 'undefined' ? document : null);
    var timeout = o.timeoutMs || 12000;
    if (!endpoint || !ID_RE.test(String(id || ''))) {
      return Promise.resolve({ ok: false, reason: 'bad' });
    }
    if (!doc) return Promise.resolve({ ok: false, reason: 'network' });

    return new Promise(function (resolve) {
      var done = false;
      var cbName = '__athkarStatus' + Math.floor(Math.random() * 1e9);
      var script = doc.createElement('script');
      var timer = null;

      function finish(result) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        try { delete G[cbName]; } catch (e) { G[cbName] = undefined; }
        if (script && script.parentNode) script.parentNode.removeChild(script);
        resolve(result);
      }

      G[cbName] = function (data) {
        if (data && typeof data === 'object') finish({ ok: true, data: data });
        else finish({ ok: false, reason: 'network' });
      };

      script.onerror = function () { finish({ ok: false, reason: 'network' }); };
      timer = setTimeout(function () { finish({ ok: false, reason: 'timeout' }); }, timeout);

      var sep = endpoint.indexOf('?') === -1 ? '?' : '&';
      script.src = endpoint.replace(/\/$/, '') + '/status' + sep +
        'id=' + encodeURIComponent(id) + '&cb=' + cbName + '&_=' + Date.now();
      script.async = true;
      (doc.head || doc.documentElement).appendChild(script);
    });
  }

  /* ---------- إرسال يوم واحد ---------- */

  function sendOne(endpoint, person, date, fetchFn) {
    var url = String(endpoint || '').replace(/\/$/, '') + '/track';
    var body = JSON.stringify({ id: person, date: date });
    var nav = (typeof navigator !== 'undefined' && !fetchFn) ? navigator : null;

    if (nav && typeof nav.sendBeacon === 'function') {
      try {
        var blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        if (nav.sendBeacon(url, blob)) return Promise.resolve(true);
      } catch (e) { /* بنكمل على الخطة اللي بعدها */ }
    }
    var f = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!f) return Promise.resolve(false);
    try {
      return f(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: body,
        keepalive: true
      }).then(function () { return true; }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }

  /* يرسل الطابور بالترتيب. بيرجع {sent, left, errors} */
  function flush(queue, opts, fetchFn) {
    var endpoint = opts.endpoint;
    var person = opts.person;
    var list = queue || [];
    if (!endpoint || !person || !list.length) {
      return Promise.resolve({ sent: 0, left: list.length, skipped: true });
    }

    var sent = 0;
    var errors = 0;
    var remaining = list.slice();

    function step() {
      if (!remaining.length) return Promise.resolve({ sent: sent, left: 0, errors: errors });
      var entry = remaining[0];
      return sendOne(endpoint, person, entry.date, fetchFn).then(function (ok) {
        if (ok) { sent += 1; remaining.shift(); return step(); }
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
    CB_RE: CB_RE,
    parsePersonId: parsePersonId,
    parseSupervisor: parseSupervisor,
    parseNames: parseNames,
    stripParams: stripParams,
    newId: newId,
    validDate: validDate,
    enqueue: enqueue,
    loadStatus: loadStatus,
    sendOne: sendOne,
    flush: flush,
    summarize: summarize,
    shiftDate: shiftDate
  };
}));
