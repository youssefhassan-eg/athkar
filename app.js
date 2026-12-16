/* أذكاري — منطق التطبيق */
(function () {
  'use strict';

  var DATA = window.ADHKAR || { sections: [] };
  var KEY = {
    progress: 'athkar.progress.v1',
    font: 'athkar.font.v1',
    theme: 'athkar.theme.v1',
    start: 'athkar.start.v1'
  };
  var BUILD = '1.0';

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  var counts = read(KEY.progress, {}) || {};

  /* ---------- عناصر ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var views = {
    home: $('view-home'),
    section: $('view-section'),
    dhikr: $('view-dhikr'),
    settings: $('view-settings')
  };
  var live = $('live');

  /* ---------- مساعدات ---------- */
  function countLabel(n) {
    if (n === 1) return 'مرة واحدة';
    if (n === 2) return 'مرتين';
    if (n >= 3 && n <= 10) return n + ' مرات';
    return n + ' مرة';
  }
  function preview(text) {
    var t = text.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length <= 60) return t;
    return t.slice(0, 60).replace(/\s+\S*$/, '') + '…';
  }
  function announce(text) {
    live.textContent = '';
    window.setTimeout(function () { live.textContent = text; }, 80);
  }
  function focusHeading(el) {
    if (!el) return;
    el.setAttribute('tabindex', '-1');
    el.focus();
  }
  function sectionById(id) {
    for (var i = 0; i < DATA.sections.length; i++) {
      if (DATA.sections[i].id === id) return DATA.sections[i];
    }
    return null;
  }
  function findItem(id) {
    for (var i = 0; i < DATA.sections.length; i++) {
      var s = DATA.sections[i];
      for (var j = 0; j < s.items.length; j++) {
        if (s.items[j].id === id) return { item: s.items[j], section: s, index: j };
      }
    }
    return null;
  }
  function isDone(item) {
    return (counts[item.id] || 0) >= item.repeat;
  }
  function setView(name) {
    Object.keys(views).forEach(function (k) {
      if (views[k]) views[k].hidden = (k !== name);
    });
  }

  /* ---------- الشاشة الرئيسية ---------- */
  function renderHome() {
    var wrap = $('home-sections');
    wrap.innerHTML = '';
    DATA.sections.forEach(function (s) {
      var done = s.items.filter(isDone).length;
      var a = document.createElement('a');
      a.className = 'card';
      a.href = '#/s/' + s.id;
      var title = document.createElement('span');
      title.className = 'card-title';
      title.textContent = s.title;
      var sub = document.createElement('span');
      sub.className = 'card-sub';
      sub.textContent = s.items.length + ' ذكرًا — تم ' + done + ' من ' + s.items.length;
      a.appendChild(title);
      a.appendChild(sub);
      wrap.appendChild(a);
    });
    $('home-note').textContent = 'المحتوى الحالي مبدئي، والنصوص من «حصن المسلم».';
  }

  /* ---------- شاشة القسم ---------- */
  function renderSection(s) {
    setView('section');
    document.title = s.title + ' — أذكاري';
    $('section-title').textContent = s.title;
    $('section-hint').textContent = s.hint || '';
    $('section-back').href = '#/';

    var list = $('section-list');
    list.innerHTML = '';
    s.items.forEach(function (item) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.className = 'item';
      a.href = '#/d/' + item.id;
      a.dataset.itemId = item.id;

      var num = document.createElement('span');
      num.className = 'item-num';
      num.textContent = String(item.n);
      num.setAttribute('aria-hidden', 'true');

      var body = document.createElement('span');
      body.className = 'item-body';
      var prev = document.createElement('span');
      prev.className = 'item-preview';
      prev.textContent = preview(item.text);
      var meta = document.createElement('span');
      meta.className = 'item-meta';
      var metaText = 'الذكر ' + item.n + ' — يُقال ' + countLabel(item.repeat);
      if (isDone(item)) metaText += ' — تم';
      meta.textContent = metaText;
      body.appendChild(prev);
      body.appendChild(meta);

      a.appendChild(num);
      a.appendChild(body);
      li.appendChild(a);
      list.appendChild(li);
    });

    $('section-reset').onclick = function () {
      var ok = window.confirm('تصفير عدادات قسم «' + s.title + '»؟');
      if (!ok) return;
      s.items.forEach(function (item) { delete counts[item.id]; });
      save(KEY.progress, counts);
      renderSection(s);
      announce('تم تصفير عدادات القسم');
      focusHeading($('section-title'));
    };

    focusHeading($('section-title'));
  }

  /* ---------- شاشة الذكر ---------- */
  var current = null;

  function renderDhikr(found) {
    var item = found.item, section = found.section;
    current = found;
    setView('dhikr');
    document.title = 'الذكر ' + item.n + ' — أذكاري';

    $('dhikr-title').textContent = 'الذكر ' + item.n;
    $('dhikr-meta').textContent = section.title + ' — يُقال ' + countLabel(item.repeat);
    $('dhikr-text').textContent = item.text;

    var back = $('dhikr-back');
    back.href = '#/s/' + section.id;
    back.textContent = 'رجوع إلى ' + section.title;

    var next = $('dhikr-next');
    var nextItem = section.items[found.index + 1];
    if (nextItem) {
      next.href = '#/d/' + nextItem.id;
      next.textContent = 'الذكر التالي';
    } else {
      next.href = '#/s/' + section.id;
      next.textContent = 'آخر ذكر في القسم — رجوع';
    }

    drawCounter();
    focusHeading($('dhikr-title'));
  }

  function drawCounter() {
    var item = current.item;
    var c = counts[item.id] || 0;
    if (c > item.repeat) c = item.repeat;
    var btn = $('dhikr-count');
    $('dhikr-number').textContent = String(c);
    $('dhikr-status').textContent = c + ' من ' + item.repeat;
    var bar = $('dhikr-progress');
    bar.max = item.repeat;
    bar.value = c;
    if (c >= item.repeat) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-label', 'تم إكمال العدد');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.setAttribute('aria-label', 'أضف ذكرًا');
    }
  }

  $('dhikr-count').addEventListener('click', function () {
    if (!current) return;
    var item = current.item;
    var c = counts[item.id] || 0;
    if (c >= item.repeat) {
      announce('تم إكمال العدد');
      return;
    }
    c += 1;
    counts[item.id] = c;
    save(KEY.progress, counts);
    drawCounter();
    if (c >= item.repeat) {
      announce('تم، ' + c + ' من ' + item.repeat);
    } else {
      announce(String(c));
    }
  });

  $('dhikr-reset').addEventListener('click', function () {
    if (!current) return;
    var ok = window.confirm('تصفير عداد هذا الذكر؟');
    if (!ok) return;
    delete counts[current.item.id];
    save(KEY.progress, counts);
    drawCounter();
    announce('تم تصفير العداد');
  });

  /* ---------- الإعدادات ---------- */
  var MIN_SCALE = 0.85, MAX_SCALE = 1.6, STEP = 0.05;

  function applyScale(scale) {
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(scale * 100) / 100));
    document.documentElement.style.setProperty('--scale', String(scale));
    $('font-value').textContent = Math.round(scale * 100) + '%';
    save(KEY.font, scale);
    return scale;
  }
  function applyTheme(mode) {
    if (['auto', 'light', 'dark'].indexOf(mode) === -1) mode = 'auto';
    document.documentElement.setAttribute('data-theme', mode);
    save(KEY.theme, mode);
  }

  var scale = read(KEY.font, 1) || 1;
  var theme = read(KEY.theme, 'auto') || 'auto';
  var startSection = read(KEY.start, 'ask') || 'ask';

  function syncSettingsUI() {
    var t = document.querySelector('input[name="theme"][value="' + theme + '"]');
    if (t) t.checked = true;
    var s = document.querySelector('input[name="startSection"][value="' + startSection + '"]');
    if (s) s.checked = true;
    $('font-value').textContent = Math.round(scale * 100) + '%';
  }

  function renderSettings() {
    setView('settings');
    document.title = 'الإعدادات — أذكاري';
    syncSettingsUI();
    $('about-version').textContent = 'الإصدار ' + BUILD + ' — نسخة تجريبية';
    focusHeading(document.querySelector('#view-settings h1'));
  }

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.name === 'theme') {
      theme = el.value;
      applyTheme(theme);
      announce('الوضع الليلي: ' + el.parentNode.textContent.trim());
    } else if (el.name === 'startSection') {
      startSection = el.value;
      save(KEY.start, startSection);
      announce('القسم الافتراضي: ' + el.parentNode.textContent.trim());
    }
  });

  $('font-inc').addEventListener('click', function () {
    scale = applyScale(scale + STEP);
    announce('حجم الخط ' + Math.round(scale * 100) + ' بالمئة');
  });
  $('font-dec').addEventListener('click', function () {
    scale = applyScale(scale - STEP);
    announce('حجم الخط ' + Math.round(scale * 100) + ' بالمئة');
  });
  $('font-reset').addEventListener('click', function () {
    scale = applyScale(1);
    announce('حجم الخط الافتراضي، مئة بالمئة');
  });

  $('reset-all').addEventListener('click', function () {
    var ok = window.confirm('إعادة ضبط كل العدادات في التطبيق؟');
    if (!ok) return;
    counts = {};
    save(KEY.progress, counts);
    announce('تم إعادة ضبط كل العدادات');
  });

  /* ---------- التوجيه ---------- */
  function route() {
    var hash = location.hash || '#/';
    var mDhikr = hash.match(/^#\/d\/([A-Za-z0-9_-]+)$/);
    var mSection = hash.match(/^#\/s\/([A-Za-z0-9_-]+)$/);

    if (hash === '#/settings') { renderSettings(); return; }

    if (mDhikr) {
      var found = findItem(mDhikr[1]);
      if (found) { renderDhikr(found); return; }
    }
    if (mSection) {
      var s = sectionById(mSection[1]);
      if (s) { renderSection(s); return; }
    }
    setView('home');
    document.title = 'أذكاري';
    renderHome();
    var h1 = $('home-title');
    h1.setAttribute('tabindex', '-1');
    if (location.hash && location.hash !== '#/') h1.focus();
  }

  window.addEventListener('hashchange', route);

  /* ---------- بدء ---------- */
  applyTheme(theme);
  applyScale(scale);

  if (!location.hash || location.hash === '#') {
    if (startSection === 'me' || startSection === 'sl') {
      location.replace('#/s/' + startSection);
    } else {
      location.replace('#/');
    }
  }
  route();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
