/* أذكاري — منطق التطبيق */
(function () {
  'use strict';

  var DATA = window.ADHKAR || { sections: [] };
  var K = {
    progress: 'athkar.progress.v1',
    favs: 'athkar.favs.v1',
    font: 'athkar.font.v1',
    theme: 'athkar.theme.v1',
    start: 'athkar.startTab.v1',
    tashkeel: 'athkar.tashkeel.v1',
    tasbih: 'athkar.tasbih.v1',
    stats: 'athkar.stats.v1'
  };
  var BUILD = '1.1';

  function read(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function $(id) { return document.getElementById(id); }

  /* ---------- الحالة ---------- */
  var counts = read(K.progress, {}) || {};
  var favs = read(K.favs, []) || [];
  var tasbih = read(K.tasbih, { count: 0, target: 33 }) || { count: 0, target: 33 };
  var stats = read(K.stats, null) || { date: '', today: 0, total: 0 };
  var scale = read(K.font, 1) || 1;
  var theme = read(K.theme, 'dark') || 'dark';
  var startTab = read(K.start, 'home') || 'home';
  var tashkeel = read(K.tashkeel, true);

  var today = new Date().toISOString().slice(0, 10);
  if (stats.date !== today) { stats.date = today; stats.today = 0; save(K.stats, stats); }

  var live = $('live');
  var current = null;

  /* ---------- مساعدات ---------- */
  function countLabel(n) {
    if (n === 1) return 'مرة واحدة';
    if (n === 2) return 'مرتين';
    if (n >= 3 && n <= 10) return n + ' مرات';
    return n + ' مرة';
  }
  function cleanText(s) {
    if (tashkeel) return s;
    return s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  function preview(text) {
    var t = cleanText(text).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    return t.length <= 62 ? t : t.slice(0, 62).replace(/\s+\S*$/, '') + '…';
  }
  function announce(text) {
    live.textContent = '';
    window.setTimeout(function () { live.textContent = text; }, 80);
  }
  function focusTitle(view) {
    var h = view.querySelector('h1');
    if (!h) return;
    h.setAttribute('tabindex', '-1');
    h.focus();
  }
  function views() {
    return Array.prototype.slice.call(document.querySelectorAll('main .view'));
  }
  function show(name) {
    views().forEach(function (v) { v.hidden = (v.id !== 'view-' + name); });
  }
  function sectionById(id) {
    for (var i = 0; i < DATA.sections.length; i++) if (DATA.sections[i].id === id) return DATA.sections[i];
    return null;
  }
  function findItem(id) {
    for (var i = 0; i < DATA.sections.length; i++) {
      var s = DATA.sections[i];
      for (var j = 0; j < s.items.length; j++) if (s.items[j].id === id) return { item: s.items[j], section: s, index: j };
    }
    return null;
  }
  function isFav(id) { return favs.indexOf(id) !== -1; }
  function isDone(item) { return (counts[item.id] || 0) >= item.repeat; }
  function allItems() {
    var out = [];
    DATA.sections.forEach(function (s) { s.items.forEach(function (it) { out.push({ item: it, section: s }); }); });
    return out;
  }

  /* ---------- كارت ذكر ---------- */
  function dhikrCard(item, section) {
    var li = document.createElement('li');
    li.className = 'dhikr-card';

    var a = document.createElement('a');
    a.className = 'dhikr-link';
    a.href = '#/d/' + item.id;

    var p = document.createElement('span');
    p.className = 'dhikr-preview';
    p.textContent = preview(item.text);

    var m = document.createElement('span');
    m.className = 'dhikr-meta';
    var meta = 'الذكر ' + item.n + ' — يُقال ' + countLabel(item.repeat);
    if (isDone(item)) meta += ' — تم';
    m.textContent = meta;

    a.appendChild(p);
    a.appendChild(m);

    var actions = document.createElement('div');
    actions.className = 'card-actions';

    var play = document.createElement('button');
    play.type = 'button';
    play.className = 'icon-btn';
    play.disabled = true;
    play.setAttribute('aria-label', 'تشغيل الصوت، غير متاح حاليًا');
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5l11 7-11 7z"></path></svg>';

    var speed = document.createElement('button');
    speed.type = 'button';
    speed.className = 'chip chip-static';
    speed.disabled = true;
    speed.setAttribute('aria-label', 'سرعة التشغيل ١×، غير متاح حاليًا');
    speed.textContent = '1×';

    var fav = document.createElement('button');
    fav.type = 'button';
    fav.className = 'icon-btn fav-btn';
    fav.dataset.id = item.id;
    var on = isFav(item.id);
    fav.setAttribute('aria-pressed', on ? 'true' : 'false');
    fav.setAttribute('aria-label', on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
    fav.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="heart-path" d="M12 20s-7-4.4-7-9a4 4 0 017-2.6A4 4 0 0119 11c0 4.6-7 9-7 9z"></path></svg>';

    actions.appendChild(play);
    actions.appendChild(speed);
    actions.appendChild(fav);

    li.appendChild(a);
    li.appendChild(actions);
    return li;
  }

  function fillList(listEl, pairs) {
    listEl.innerHTML = '';
    pairs.forEach(function (pair) { listEl.appendChild(dhikrCard(pair.item, pair.section)); });
  }

  /* ---------- الرئيسية ---------- */
  function renderHome() {
    var wrap = $('home-sections');
    wrap.innerHTML = '';
    DATA.sections.forEach(function (s) {
      var done = s.items.filter(isDone).length;
      var a = document.createElement('a');
      a.className = 'card-link';
      a.href = '#/s/' + s.id;
      var t = document.createElement('span');
      t.className = 'card-title';
      t.textContent = s.title;
      var sub = document.createElement('span');
      sub.className = 'card-sub';
      sub.textContent = s.items.length + ' ذكرًا — تم ' + done + ' من ' + s.items.length;
      a.appendChild(t);
      a.appendChild(sub);
      wrap.appendChild(a);
    });
    var total = allItems().length;
    var doneAll = allItems().filter(function (p) { return isDone(p.item); }).length;
    $('home-summary').textContent = 'المحتوى الحالي مبدئي، والنصوص من «حصن المسلم». مكتمل ' + doneAll + ' من ' + total + ' ذكرًا.';
  }

  /* ---------- الأذكار ---------- */
  function renderAdhkar() {
    var wrap = $('adhkar-sections');
    wrap.innerHTML = '';
    DATA.sections.forEach(function (s) {
      var h = document.createElement('h2');
      h.textContent = s.title;
      h.setAttribute('tabindex', '-1');
      var hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = s.hint || '';
      var ul = document.createElement('ul');
      ul.className = 'cards-list';
      fillList(ul, s.items.map(function (it) { return { item: it, section: s }; }));
      wrap.appendChild(h);
      wrap.appendChild(hint);
      wrap.appendChild(ul);
    });
  }

  function renderSection(s) {
    show('section');
    document.title = s.title + ' — أذكاري';
    $('section-title').textContent = s.title;
    $('section-hint').textContent = s.hint || '';
    fillList($('section-list'), s.items.map(function (it) { return { item: it, section: s }; }));
    $('section-reset').onclick = function () {
      if (!window.confirm('تصفير عدادات قسم «' + s.title + '»؟')) return;
      s.items.forEach(function (it) { delete counts[it.id]; });
      save(K.progress, counts);
      renderSection(s);
      announce('تم تصفير عدادات القسم');
      focusTitle($('view-section'));
    };
    focusTitle($('view-section'));
  }

  /* ---------- المفضلة ---------- */
  function renderFav() {
    show('fav');
    document.title = 'المفضلة — أذكاري';
    var pairs = allItems().filter(function (p) { return isFav(p.item.id); });
    $('fav-empty').hidden = pairs.length > 0;
    fillList($('fav-list'), pairs);
    focusTitle($('view-fav'));
  }

  /* ---------- الذكر ---------- */
  function renderDhikr(found) {
    current = found;
    var item = found.item, section = found.section;
    show('dhikr');
    document.title = 'الذكر ' + item.n + ' — أذكاري';
    $('dhikr-title').textContent = 'الذكر ' + item.n;
    $('dhikr-meta').textContent = section.title + ' — يُقال ' + countLabel(item.repeat);
    $('dhikr-text').textContent = cleanText(item.text);

    var back = $('dhikr-back');
    back.href = '#/s/' + section.id;
    back.textContent = 'رجوع إلى ' + section.title;

    var fav = $('dhikr-fav');
    fav.dataset.id = item.id;
    var on = isFav(item.id);
    fav.setAttribute('aria-pressed', on ? 'true' : 'false');
    fav.setAttribute('aria-label', on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');

    var next = $('dhikr-next');
    var nx = section.items[found.index + 1];
    if (nx) { next.href = '#/d/' + nx.id; next.textContent = 'الذكر التالي'; }
    else { next.href = '#/s/' + section.id; next.textContent = 'آخر ذكر في القسم — رجوع'; }

    drawDhikrCounter();
    focusTitle($('view-dhikr'));
  }

  function drawDhikrCounter() {
    var item = current.item;
    var c = Math.min(counts[item.id] || 0, item.repeat);
    var btn = $('dhikr-count');
    $('dhikr-number').textContent = String(c);
    $('dhikr-status').textContent = c + ' من ' + item.repeat;
    $('dhikr-progress').max = item.repeat;
    $('dhikr-progress').value = c;
    if (c >= item.repeat) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-label', 'تم إكمال العدد');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.setAttribute('aria-label', 'أضف ذكرًا');
    }
  }

  /* ---------- المسبحة ---------- */
  function drawTasbih() {
    var c = tasbih.count, t = tasbih.target;
    $('tasbih-num').textContent = String(c);
    $('tasbih-status').textContent = t ? (c + ' من ' + t) : (c + ' تسبيحة');
    var bar = $('tasbih-progress');
    if (t) { bar.hidden = false; bar.max = t; bar.value = Math.min(c, t); }
    else { bar.hidden = true; }
    Array.prototype.forEach.call(document.querySelectorAll('.chips .chip'), function (b) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.target) === t));
    });
  }

  function renderTasbih() {
    show('tasbih');
    document.title = 'المسبحة — أذكاري';
    drawTasbih();
    focusTitle($('view-tasbih'));
  }

  /* ---------- الإحصائيات ---------- */
  function renderStats() {
    show('stats');
    document.title = 'الإحصائيات — أذكاري';
    var body = $('stats-body');
    body.innerHTML = '';

    var pairs = allItems();
    var doneAll = pairs.filter(function (p) { return isDone(p.item); }).length;
    var taps = pairs.reduce(function (sum, p) { return sum + (counts[p.item.id] || 0); }, 0);

    var grid = document.createElement('div');
    grid.className = 'stat-grid';
    [
      ['تسبيحات النهاردة', stats.today],
      ['إجمالي التسبيحات', stats.total],
      ['ضغطات عدادات الأذكار', taps],
      ['أذكار مكتملة', doneAll + ' من ' + pairs.length]
    ].forEach(function (row) {
      var d = document.createElement('div');
      d.className = 'stat';
      var n = document.createElement('span');
      n.className = 'stat-num';
      n.textContent = String(row[1]);
      var l = document.createElement('span');
      l.className = 'stat-label';
      l.textContent = row[0];
      d.appendChild(n); d.appendChild(l);
      grid.appendChild(d);
    });
    body.appendChild(grid);

    DATA.sections.forEach(function (s) {
      var done = s.items.filter(isDone).length;
      var row = document.createElement('div');
      row.className = 'stat-row';
      var name = document.createElement('span');
      name.textContent = s.title;
      var val = document.createElement('span');
      val.textContent = 'تم ' + done + ' من ' + s.items.length;
      row.appendChild(name); row.appendChild(val);
      body.appendChild(row);
    });

    var hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'العدّاد اليومي بيرجع صفر مع أول فتح كل يوم، والإجمالي بيفضل.';
    body.appendChild(hint);

    focusTitle($('view-stats'));
  }

  /* ---------- الإعدادات ---------- */
  function applyScale(v) {
    v = Math.min(1.6, Math.max(0.85, Math.round(v * 100) / 100));
    document.documentElement.style.setProperty('--scale', String(v));
    $('font-value').textContent = Math.round(v * 100) + '%';
    save(K.font, v);
    return v;
  }
  function applyTheme(v) {
    if (['auto', 'light', 'dark'].indexOf(v) === -1) v = 'dark';
    document.documentElement.setAttribute('data-theme', v);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', v === 'light' ? '#eef3ee' : '#0b3b26');
    save(K.theme, v);
  }
  function syncSettings() {
    ['theme', 'startTab'].forEach(function (name) {
      var val = name === 'theme' ? theme : startTab;
      var el = document.querySelector('input[name="' + name + '"][value="' + val + '"]');
      if (el) el.checked = true;
    });
    $('tashkeel').checked = tashkeel;
    $('font-value').textContent = Math.round(scale * 100) + '%';
    $('about-version').textContent = 'الإصدار ' + BUILD + ' — نسخة تجريبية';
  }
  function renderSettings() {
    show('settings');
    document.title = 'الإعدادات — أذكاري';
    syncSettings();
    $('settings-back').href = location.hash && location.hash.indexOf('#/settings') === 0 ? '#/' : '#/';
    focusTitle($('view-settings'));
  }

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.name === 'theme') {
      theme = el.value;
      applyTheme(theme);
      announce('الوضع: ' + el.parentNode.textContent.trim());
    } else if (el.name === 'startTab') {
      startTab = el.value;
      save(K.start, startTab);
      announce('تاب البداية: ' + el.parentNode.textContent.trim());
    } else if (el.id === 'tashkeel') {
      tashkeel = el.checked;
      save(K.tashkeel, tashkeel);
      announce(tashkeel ? 'التشكيل ظاهر' : 'النص من غير تشكيل');
    }
  });

  /* ---------- أحداث ---------- */
  document.addEventListener('click', function (e) {
    var fav = e.target.closest ? e.target.closest('.fav-btn') : null;
    if (fav) {
      var id = fav.dataset.id;
      var i = favs.indexOf(id);
      if (i === -1) { favs.push(id); } else { favs.splice(i, 1); }
      save(K.favs, favs);
      var on = i === -1;
      fav.setAttribute('aria-pressed', on ? 'true' : 'false');
      fav.setAttribute('aria-label', on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
      announce(on ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
      if (!$('view-fav').hidden) renderFav();
      return;
    }

    var chip = e.target.closest ? e.target.closest('.chips .chip') : null;
    if (chip) {
      tasbih.target = Number(chip.dataset.target);
      save(K.tasbih, tasbih);
      drawTasbih();
      announce(tasbih.target ? 'الهدف ' + tasbih.target : 'بلا هدف');
    }
  });

  $('tasbih-btn').addEventListener('click', function () {
    tasbih.count += 1;
    stats.today += 1;
    stats.total += 1;
    save(K.tasbih, tasbih);
    save(K.stats, stats);
    drawTasbih();
    if (tasbih.target && tasbih.count === tasbih.target) announce('تم، ' + tasbih.count + ' من ' + tasbih.target);
    else announce(String(tasbih.count));
  });

  $('tasbih-reset').addEventListener('click', function () {
    if (!window.confirm('تصفير المسبحة؟')) return;
    tasbih.count = 0;
    save(K.tasbih, tasbih);
    drawTasbih();
    announce('تم تصفير المسبحة');
  });

  $('dhikr-count').addEventListener('click', function () {
    if (!current) return;
    var item = current.item;
    var c = counts[item.id] || 0;
    if (c >= item.repeat) { announce('تم إكمال العدد'); return; }
    c += 1;
    counts[item.id] = c;
    save(K.progress, counts);
    drawDhikrCounter();
    announce(c >= item.repeat ? ('تم، ' + c + ' من ' + item.repeat) : String(c));
  });

  $('dhikr-reset').addEventListener('click', function () {
    if (!current) return;
    if (!window.confirm('تصفير عداد هذا الذكر؟')) return;
    delete counts[current.item.id];
    save(K.progress, counts);
    drawDhikrCounter();
    announce('تم تصفير العداد');
  });

  $('font-inc').addEventListener('click', function () { scale = applyScale(scale + 0.05); announce('حجم الخط ' + Math.round(scale * 100) + ' بالمئة'); });
  $('font-dec').addEventListener('click', function () { scale = applyScale(scale - 0.05); announce('حجم الخط ' + Math.round(scale * 100) + ' بالمئة'); });
  $('font-reset').addEventListener('click', function () { scale = applyScale(1); announce('حجم الخط الافتراضي'); });

  function resetAll() {
    counts = {};
    tasbih.count = 0;
    stats.today = 0;
    stats.total = 0;
    stats.date = today;
    save(K.progress, counts);
    save(K.tasbih, tasbih);
    save(K.stats, stats);
  }

  $('reset-all').addEventListener('click', function () {
    if (!window.confirm('إعادة ضبط كل العدادات والإحصائيات؟')) return;
    resetAll();
    announce('تم إعادة ضبط كل العدادات');
  });

  $('stats-reset').addEventListener('click', function () {
    if (!window.confirm('تصفير كل العدادات والإحصائيات؟')) return;
    resetAll();
    renderStats();
    announce('تم تصفير كل العدادات');
  });

  /* ---------- التوجيه ---------- */
  function setTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      if (name && t.dataset.tab === name) t.setAttribute('aria-current', 'page');
      else t.removeAttribute('aria-current');
    });
  }

  function route() {
    var hash = location.hash || '#/';
    var m;

    if (hash === '#/settings') { setTab(null); renderSettings(); return; }
    if (hash === '#/tasbih') { setTab('tasbih'); renderTasbih(); return; }
    if (hash === '#/stats') { setTab('stats'); renderStats(); return; }
    if (hash === '#/fav') { setTab('fav'); renderFav(); return; }
    if (hash === '#/adhkar') { setTab('adhkar'); show('adhkar'); document.title = 'الأذكار — أذكاري'; renderAdhkar(); focusTitle($('view-adhkar')); return; }

    m = hash.match(/^#\/s\/([A-Za-z0-9_-]+)$/);
    if (m) {
      var s = sectionById(m[1]);
      if (s) { setTab('adhkar'); renderSection(s); return; }
    }
    m = hash.match(/^#\/d\/([A-Za-z0-9_-]+)$/);
    if (m) {
      var found = findItem(m[1]);
      if (found) { setTab('adhkar'); renderDhikr(found); return; }
    }

    setTab('home');
    show('home');
    document.title = 'أذكاري';
    renderHome();
    focusTitle($('view-home'));
  }

  window.addEventListener('hashchange', route);

  /* ---------- بدء ---------- */
  applyTheme(theme);
  applyScale(scale);
  drawTasbih();

  if (!location.hash || location.hash === '#' || location.hash === '#/') {
    if (startTab && startTab !== 'home') location.replace('#/' + startTab);
    else location.replace('#/');
  }
  route();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
