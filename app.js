/* أذكاري — منطق التطبيق */
(function () {
  'use strict';

  var DATA = window.ADHKAR || { sections: [], waqf: [] };
  var K = {
    progress: 'athkar.progress.v1',
    favs: 'athkar.favs.v1',
    font: 'athkar.font.v1',
    theme: 'athkar.theme.v1',
    start: 'athkar.startTab.v1',
    tashkeel: 'athkar.tashkeel.v1',
    waqf: 'athkar.waqf.v1',
    tasbih: 'athkar.tasbih.v1',
    speed: 'athkar.speed.v1',
    person: 'athkar.person.v1',
    queue: 'athkar.queue.v1',
    stats: 'athkar.stats.v1'
  };
  var BUILD = '2.5';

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
  var waqf = read(K.waqf, false);

  /* يوم القاهرة: منتصف الليل بتوقيت القاهرة هو بداية اليوم */
  function cairoDate(d) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(d);
    } catch (e) {
      var t = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      return t.toISOString().slice(0, 10);
    }
  }
  function addDays(dateStr, delta) {
    var p = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }
  function dayLabel(dateStr) {
    var p = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
    try {
      var wd = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(d);
      var md = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
      return wd + ' ' + md;
    } catch (e) { return dateStr; }
  }

  var today = cairoDate(new Date());
  if (!stats.days) stats.days = {};
  if (stats.date !== today) { stats.date = today; stats.today = 0; save(K.stats, stats); }

  var live = $('live');
  var current = null;

  /* ---------- المتابعة: معرّف الشخص ولينك المشرف ---------- */
  var person = read(K.person, null);
  var supIds = null;
  var queue = read(K.queue, []) || [];
  var TRK = window.TRACKER || null;

  var supRequested = false;
  try { supRequested = new URLSearchParams(location.search).get('view') === 'supervisor'; } catch (e) { supRequested = false; }

  if (TRK) {
    var urlPerson = TRK.parsePersonId(location.search);
    if (urlPerson) { person = urlPerson; save(K.person, person); }
    supIds = TRK.parseSupervisor(location.search);
  }

  function trackerEndpoint() {
    var cfg = window.ATHKAR_CONFIG || {};
    return cfg.trackerEndpoint || '';
  }

  var flushing = false;

  function flushQueue() {
    if (!TRK || !person || flushing) return;
    var ep = trackerEndpoint();
    if (!ep || !queue.length) return;
    flushing = true;
    TRK.flush(queue, { endpoint: ep, person: person }).then(function (r) {
      if (r && typeof r.left === 'number') {
        var sentCount = queue.length - r.left;
        if (sentCount > 0) {
          if (!stats.sent) stats.sent = {};
          queue.slice(0, sentCount).forEach(function (en) { stats.sent[en.date] = true; });
          save(K.stats, stats);
        }
        queue = queue.slice(sentCount);
        save(K.queue, queue);
      }
      flushing = false;
    }).catch(function () { flushing = false; });
  }

  window.addEventListener('online', function () { flushQueue(); });

  /* ---------- فهرسة ---------- */
  var FLAT = [];
  DATA.sections.forEach(function (s) {
    (s.groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) { FLAT.push({ item: it, section: s, group: g }); });
    });
  });
  function byId(id) {
    for (var i = 0; i < FLAT.length; i++) if (FLAT[i].item.id === id) return FLAT[i];
    return null;
  }
  function sectionById(id) {
    for (var i = 0; i < DATA.sections.length; i++) if (DATA.sections[i].id === id) return DATA.sections[i];
    return null;
  }
  function sectionItems(s) {
    var out = [];
    (s.groups || []).forEach(function (g) { (g.items || []).forEach(function (it) { out.push(it); }); });
    return out;
  }

  /* ---------- مساعدات ---------- */
  function countLabel(n) {
    if (n === 1) return 'مرة واحدة';
    if (n === 2) return 'مرتين';
    if (n >= 3 && n <= 10) return n + ' مرات';
    return n + ' مرة';
  }
  function repeatLine(item) {
    var n = item.repeat;
    if (n === 1) return 'مرة واحدة';
    if (n === 2) return 'يتكرر مرتين';
    if (n >= 3 && n <= 10) return 'يتكرر ' + n + ' مرات';
    return 'يتكرر ' + n + ' مرة';
  }
  function stripTashkeel(s) {
    return s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  function displayText(item) {
    var t = item.text || '';
    if (!waqf && DATA.waqf) {
      DATA.waqf.forEach(function (m) { t = t.split(m).join(''); });
    }
    if (!tashkeel) t = stripTashkeel(t);
    return t.replace(/[ \t]{2,}/g, ' ').trim();
  }
  function previewOf(item) {
    var t = displayText(item).replace(/\s+/g, ' ');
    return t.length <= 70 ? t : t.slice(0, 70).replace(/\s+\S*$/, '') + '…';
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
  function show(name) {
    Array.prototype.forEach.call(document.querySelectorAll('main .view'), function (v) {
      v.hidden = (v.id !== 'view-' + name);
    });
  }
  function isFav(id) { return favs.indexOf(id) !== -1; }
  function isDone(item) { return (counts[item.id] || 0) >= item.repeat; }

  /* ---------- متابعة اليوم ---------- */
  function dayItems() {
    var s = sectionById('me');
    return s ? sectionItems(s) : [];
  }
  function sleepItems() {
    var s = sectionById('sl');
    return s ? sectionItems(s) : [];
  }
  function allDone(list) {
    return list.length > 0 && list.every(isDone);
  }
  function ensureToday() {
    var now = cairoDate(new Date());
    if (now !== today) { today = now; stats.date = now; stats.today = 0; }
    refreshDay();
  }
  function refreshDay() {
    if (!stats.days) stats.days = {};
    var complete = allDone(dayItems());
    if (complete) stats.days[today] = true;
    else delete stats.days[today];
    save(K.stats, stats);
    if (complete && person && TRK && !(stats.sent && stats.sent[today])) {
      queue = TRK.enqueue(queue, { date: today });
      save(K.queue, queue);
      flushQueue();
    }
  }
  function streakCount() {
    var days = stats.days || {};
    var cur = today;
    if (!days[cur]) cur = addDays(cur, -1);
    var n = 0;
    while (days[cur]) { n += 1; cur = addDays(cur, -1); }
    return n;
  }
  function daysLabel(n) {
    if (n === 0) return 'مفيش تتابع لسه';
    if (n === 1) return 'متتابع يوم واحد';
    if (n === 2) return 'متتابع يومين';
    if (n <= 10) return 'متتابع ' + n + ' أيام';
    return 'متتابع ' + n + ' يوم';
  }
  function renderDayBlock() {
    var block = $('day-block');
    var home = $('home-day');
    var list = dayItems();
    var done = list.filter(isDone).length;
    var complete = allDone(list);
    var streak = streakCount();

    if (home) {
      home.textContent = complete
        ? 'أذكار النهاردة: خلصتها — ' + daysLabel(streak)
        : 'أذكار النهاردة: لسه — فاضل ' + (list.length - done) + ' من ' + list.length + ' — ' + daysLabel(streak);
    }
    if (!block) return;

    block.innerHTML = '';

    var p = document.createElement('p');
    p.className = 'status';
    p.textContent = complete
      ? 'أذكار النهاردة: خلصتها كلها'
      : 'أذكار النهاردة: لسه، فاضل ' + (list.length - done) + ' من ' + list.length + ' ذكر';
    block.appendChild(p);

    var s2 = document.createElement('p');
    s2.textContent = daysLabel(streak);
    block.appendChild(s2);

    var sleep = sleepItems();
    var sleepDone = allDone(sleep);
    var p3 = document.createElement('p');
    p3.textContent = 'أذكار النوم: ' + (sleepDone ? 'خلصتها' : 'لسه');
    block.appendChild(p3);

    var h = document.createElement('h3');
    h.className = 'group-title';
    h.textContent = 'آخر ٧ أيام';
    block.appendChild(h);

    var ul = document.createElement('ul');
    ul.className = 'day-list';
    for (var i = 0; i < 7; i++) {
      var d = addDays(today, -i);
      var li = document.createElement('li');
      var state = (stats.days && stats.days[d]) ? 'خلصتها' : 'لسه';
      li.textContent = (i === 0 ? 'النهاردة ' : '') + dayLabel(d) + ' — ' + state;
      if (state === 'خلصتها') li.className = 'done';
      ul.appendChild(li);
    }
    block.appendChild(ul);

    var actions = document.createElement('p');
    actions.className = 'day-actions';
    var clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'btn btn-quiet';
    clear.textContent = 'مسح سجل الأيام';
    clear.addEventListener('click', function () {
      if (!window.confirm('مسح سجل الأيام كلها؟ العدادات هتفضل زي ما هي.')) return;
      stats.days = {};
      save(K.stats, stats);
      refreshDay();
      renderDayBlock();
      announce('اتمسح سجل الأيام');
    });
    actions.appendChild(clear);
    block.appendChild(actions);
  }

  /* ---------- كارت ذكر ---------- */
  function dhikrCard(entry) {
    var item = entry.item;
    var li = document.createElement('li');
    li.className = 'dhikr-card';

    var a = document.createElement('a');
    a.className = 'dhikr-link';
    a.href = '#/d/' + item.id;

    if (item.title) {
      var h = document.createElement('span');
      h.className = 'dhikr-title';
      h.textContent = item.title;
      a.appendChild(h);
    }

    var rep = document.createElement('span');
    rep.className = 'dhikr-repeat';
    var repText = repeatLine(item);
    if (item.repeatNote) repText += ' — ' + item.repeatNote;
    if (isDone(item)) repText += ' — تم';
    rep.textContent = repText;
    a.appendChild(rep);

    var p = document.createElement('span');
    p.className = 'dhikr-preview';
    p.textContent = previewOf(item);
    a.appendChild(p);

    var actions = document.createElement('div');
    actions.className = 'card-actions';

    var play = document.createElement('button');
    play.type = 'button';
    play.className = 'icon-btn play-btn';
    play.dataset.id = item.id;
    if (hasAudio(item)) {
      play.setAttribute('aria-pressed', 'false');
      setPlayButton(play, false);
    } else {
      play.disabled = true;
      play.innerHTML = ICON_PLAY;
      var na = document.createElement('span');
      na.className = 'sr-only';
      na.textContent = 'الصوت مش متاح للنسخة دي';
      play.appendChild(na);
    }

    var speed = document.createElement('button');
    speed.type = 'button';
    speed.className = 'chip speed-btn';
    setSpeedButton(speed);

    var fav = document.createElement('button');
    fav.type = 'button';
    fav.className = 'icon-btn fav-btn';
    fav.dataset.id = item.id;
    var on = isFav(item.id);
    fav.setAttribute('aria-pressed', on ? 'true' : 'false');
    fav.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="heart-path" d="M12 20s-7-4.4-7-9a4 4 0 017-2.6A4 4 0 0119 11c0 4.6-7 9-7 9z"></path></svg>';
    var favLabel = document.createElement('span');
    favLabel.className = 'sr-only';
    favLabel.textContent = on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة';
    fav.appendChild(favLabel);

    actions.appendChild(play);
    actions.appendChild(speed);
    actions.appendChild(fav);

    li.appendChild(a);
    li.appendChild(actions);
    return li;
  }

  function fillList(listEl, entries) {
    listEl.innerHTML = '';
    entries.forEach(function (e) { listEl.appendChild(dhikrCard(e)); });
  }

  function renderSectionBody(s, container) {
    container.innerHTML = '';
    (s.groups || []).forEach(function (g) {
      if (g.title) {
        var h = document.createElement('h3');
        h.className = 'group-title';
        h.textContent = g.title + ' (' + g.items.length + ')';
        container.appendChild(h);
      }
      var ul = document.createElement('ul');
      ul.className = 'cards-list';
      fillList(ul, g.items.map(function (it) { return { item: it, section: s, group: g }; }));
      container.appendChild(ul);
    });
  }

  /* ---------- الترحيب ---------- */
  function greetingText(h) {
    if (h >= 5 && h < 12) return 'صباح الخير يا هنا';
    if (h >= 12 && h < 18) return 'أهلاً هنا، مساء الخير';
    if (h >= 18 && h < 23) return 'يا هلا هنا، وذكر هادي في آخر اليوم';
    return 'سهرة هادية يا هنا';
  }
  function renderGreeting() {
    var el = $('greeting');
    if (el) el.textContent = greetingText(new Date().getHours());
  }


  /* ---------- الصوت ---------- */
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5l11 7-11 7z"></path></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5h3v14H8zM13 5h3v14h-3z"></path></svg>';
  var SPEEDS = [1, 1.25, 1.5, 2];
  var speedIdx = read(K.speed, 0) || 0;
  if (speedIdx < 0 || speedIdx >= SPEEDS.length) speedIdx = 0;

  var audioEl = $('player');
  var playState = { id: null, idx: 0, list: [] };

  function hasAudio(item) { return !!(item && item.audio && item.audio.srcs && item.audio.srcs.length); }

  function setPlayButton(btn, playing) {
    btn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    var label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = playing ? 'إيقاف الصوت' : 'تشغيل الصوت';
    btn.appendChild(label);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  }

  function setSpeedButton(btn) {
    btn.innerHTML = '';
    var lbl = document.createElement('span');
    lbl.className = 'sr-only';
    lbl.textContent = 'سرعة التشغيل';
    var val = document.createElement('span');
    val.textContent = ' ' + speedLabel();
    btn.appendChild(lbl);
    btn.appendChild(val);
  }
  function speedLabel() { return SPEEDS[speedIdx] + '×'; }
  function speedAria() { return String(SPEEDS[speedIdx]).replace('.', ' فاصلة '); }

  function syncPlayButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.play-btn'), function (b) {
      if (b.disabled) return;
      var on = playState.id && b.dataset.id === playState.id && audioEl && !audioEl.paused;
      setPlayButton(b, !!on);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.speed-btn'), function (b) {
      setSpeedButton(b);
    });
  }

  function prefetch(list) {
    if (!('fetch' in window)) return;
    list.forEach(function (u) {
      try { fetch(u, { mode: 'cors', cache: 'default' }).catch(function () {}); } catch (e) {}
    });
  }

  function stopAudio(silent) {
    if (!audioEl) return;
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
    playState = { id: null, idx: 0, list: [] };
    syncPlayButtons();
    if (!silent) announce('اتوقف الصوت');
  }

  function playItem(id) {
    var entry = byId(id);
    if (!entry || !hasAudio(entry.item)) { announce('الصوت مش متاح للنسخة دي'); return; }
    if (!audioEl) return;

    if (playState.id === id && audioEl.src) {
      if (audioEl.paused) { audioEl.play(); }
      else { audioEl.pause(); }
      return;
    }
    playState = { id: id, idx: 0, list: entry.item.audio.srcs.slice() };
    prefetch(playState.list);
    audioEl.src = playState.list[0];
    audioEl.playbackRate = SPEEDS[speedIdx];
    var p = audioEl.play();
    if (p && p.catch) p.catch(function () { announce('الصوت مش متاح دلوقتي'); });
  }

  if (audioEl) {
    audioEl.addEventListener('playing', function () { syncPlayButtons(); announce('بيتشغل'); });
    audioEl.addEventListener('pause', function () { syncPlayButtons(); });
    audioEl.addEventListener('ended', function () {
      if (playState.id && playState.idx + 1 < playState.list.length) {
        playState.idx += 1;
        prefetch(playState.list.slice(playState.idx));
        audioEl.src = playState.list[playState.idx];
        audioEl.playbackRate = SPEEDS[speedIdx];
        var p = audioEl.play();
        if (p && p.catch) p.catch(function () {});
        return;
      }
      playState = { id: null, idx: 0, list: [] };
      syncPlayButtons();
      announce('خلص الصوت');
    });
    audioEl.addEventListener('error', function () {
      if (!playState.id) return;
      playState = { id: null, idx: 0, list: [] };
      syncPlayButtons();
      announce('الصوت مش متاح دلوقتي');
    });
  }

  /* ---------- الرئيسية ---------- */
  function renderHome() {
    ensureToday();
    var invite = $('home-invite');
    if (invite) {
      var standalone = false;
      try {
        standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
      } catch (e) {}
      invite.hidden = standalone;
      invite.textContent = standalone ? '' : 'لو حابب، ضيف الصفحة على الشاشة الرئيسية من زر المشاركة في سفاري، عشان تفتح بسرعة من غير ما تدور عليها. مش شرط عشان التطبيق يشتغل.';
    }
    renderGreeting();
    renderDayBlock();
    var wrap = $('home-sections');
    wrap.innerHTML = '';
    DATA.sections.forEach(function (s) {
      var items = sectionItems(s);
      var done = items.filter(isDone).length;
      var a = document.createElement('a');
      a.className = 'card-link';
      a.href = '#/s/' + s.id;
      var t = document.createElement('span');
      t.className = 'card-title';
      t.textContent = s.title;
      var sub = document.createElement('span');
      sub.className = 'card-sub';
      sub.textContent = items.length + ' ذكرًا — تم ' + done + ' من ' + items.length;
      a.appendChild(t);
      a.appendChild(sub);
      wrap.appendChild(a);
    });
    var doneAll = FLAT.filter(function (e) { return isDone(e.item); }).length;
    $('home-summary').textContent = 'المحتوى من «حصن المسلم». مكتمل ' + doneAll + ' من ' + FLAT.length + ' ذكرًا.';
  }

  /* ---------- الأذكار ---------- */
  function renderAdhkar() {
    var wrap = $('adhkar-sections');
    wrap.innerHTML = '';
    DATA.sections.forEach(function (s) {
      var h = document.createElement('h2');
      h.textContent = s.title;
      wrap.appendChild(h);
      if (s.hint) {
        var hint = document.createElement('p');
        hint.className = 'hint';
        hint.textContent = s.hint;
        wrap.appendChild(hint);
      }
      var box = document.createElement('div');
      renderSectionBody(s, box);
      wrap.appendChild(box);
    });
  }

  function renderSection(s) {
    show('section');
    document.title = s.title + ' — أذكاري';
    $('section-title').textContent = s.title;
    $('section-hint').textContent = s.hint || '';
    renderSectionBody(s, $('section-body'));
    $('section-reset').onclick = function () {
      if (!window.confirm('تصفير عدادات قسم «' + s.title + '»؟')) return;
      sectionItems(s).forEach(function (it) { delete counts[it.id]; });
      save(K.progress, counts);
      refreshDay();
      renderSection(s);
      announce('تم تصفير عدادات القسم');
    };
    focusTitle($('view-section'));
  }

  /* ---------- المفضلة ---------- */
  function renderFav() {
    show('fav');
    document.title = 'المفضلة — أذكاري';
    var entries = FLAT.filter(function (e) { return isFav(e.item.id); });
    $('fav-empty').hidden = entries.length > 0;
    fillList($('fav-list'), entries);
    focusTitle($('view-fav'));
  }

  /* ---------- الذكر ---------- */
  function renderDhikr(entry) {
    current = entry;
    var item = entry.item, s = entry.section;
    show('dhikr');
    document.title = (item.title || ('الذكر ' + item.n)) + ' — أذكاري';
    $('dhikr-title').textContent = item.title || ('الذكر ' + item.n);

    var pill = document.getElementById('dhikr-repeat');
    if (!pill) {
      pill = document.createElement('p');
      pill.id = 'dhikr-repeat';
      pill.className = 'repeat-pill';
      var metaEl = $('dhikr-meta');
      metaEl.parentNode.insertBefore(pill, metaEl);
    }
    pill.textContent = repeatLine(item) + (item.repeatNote ? ' — ' + item.repeatNote : '');
    $('dhikr-meta').textContent = s.title + (entry.group && entry.group.title ? ' — ' + entry.group.title : '');

    var instr = $('dhikr-instruction');
    if (item.instruction) { instr.textContent = item.instruction; instr.hidden = false; }
    else { instr.textContent = ''; instr.hidden = true; }

    $('dhikr-text').textContent = displayText(item);
    $('dhikr-ref').textContent = item.ref || '';

    var back = $('dhikr-back');
    back.href = '#/s/' + s.id;
    back.textContent = 'رجوع إلى ' + s.title;

    var dplay = $('dhikr-play');
    if (dplay) {
      dplay.dataset.id = item.id;
      if (hasAudio(item)) { dplay.disabled = false; setPlayButton(dplay, false); }
      else {
        dplay.disabled = true;
        dplay.innerHTML = ICON_PLAY;
        var na2 = document.createElement('span');
        na2.className = 'sr-only';
        na2.textContent = 'الصوت مش متاح للنسخة دي';
        dplay.appendChild(na2);
      }
    }

    var fav = $('dhikr-fav');
    fav.dataset.id = item.id;
    var on = isFav(item.id);
    fav.setAttribute('aria-pressed', on ? 'true' : 'false');
    var favText = fav.querySelector('.sr-only');
    if (favText) favText.textContent = on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة';

    var idx = FLAT.indexOf(entry);
    var next = $('dhikr-next');
    if (idx > -1 && FLAT[idx + 1]) {
      next.href = '#/d/' + FLAT[idx + 1].item.id;
      next.textContent = 'الذكر التالي';
    } else {
      next.href = '#/adhkar';
      next.textContent = 'آخر ذكر — رجوع للأذكار';
    }

    drawDhikrCounter();
    syncPlayButtons();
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
    ensureToday();
    renderDayBlock();
    show('stats');
    document.title = 'الإحصائيات — أذكاري';
    var body = $('stats-body');
    body.innerHTML = '';

    var doneAll = FLAT.filter(function (e) { return isDone(e.item); }).length;
    var taps = FLAT.reduce(function (sum, e) { return sum + (counts[e.item.id] || 0); }, 0);

    var grid = document.createElement('div');
    grid.className = 'stat-grid';
    [
      ['تسبيحات النهاردة', stats.today],
      ['إجمالي التسبيحات', stats.total],
      ['ضغطات عدادات الأذكار', taps],
      ['أذكار مكتملة', doneAll + ' من ' + FLAT.length]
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
      var items = sectionItems(s);
      var done = items.filter(isDone).length;
      var row = document.createElement('div');
      row.className = 'stat-row';
      var name = document.createElement('span');
      name.textContent = s.title;
      var val = document.createElement('span');
      val.textContent = 'تم ' + done + ' من ' + items.length;
      row.appendChild(name); row.appendChild(val);
      body.appendChild(row);
    });

    var hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'عدّاد النهاردة بيرجع صفر مع أول فتح كل يوم، والإجمالي بيفضل.';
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
    [['theme', theme], ['startTab', startTab]].forEach(function (pair) {
      var el = document.querySelector('input[name="' + pair[0] + '"][value="' + pair[1] + '"]');
      if (el) el.checked = true;
    });
    $('tashkeel').checked = tashkeel;
    $('waqf').checked = waqf;
    $('font-value').textContent = Math.round(scale * 100) + '%';
    $('about-version').textContent = 'الإصدار ' + BUILD + ' — المحتوى ' + (DATA.version || '');
  }
  function renderSettings() {
    show('settings');
    document.title = 'الإعدادات — أذكاري';
    syncSettings();
    focusTitle($('view-settings'));
  }

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.name === 'theme') { theme = el.value; applyTheme(theme); announce('الوضع: ' + el.parentNode.textContent.trim()); }
    else if (el.name === 'startTab') { startTab = el.value; save(K.start, startTab); announce('تاب البداية: ' + el.parentNode.textContent.trim()); }
    else if (el.id === 'tashkeel') { tashkeel = el.checked; save(K.tashkeel, tashkeel); announce(tashkeel ? 'التشكيل ظاهر' : 'النص من غير تشكيل'); }
    else if (el.id === 'waqf') { waqf = el.checked; save(K.waqf, waqf); announce(waqf ? 'علامات الوقف ظاهرة' : 'علامات الوقف مخفية'); }
  });

  /* ---------- أحداث ---------- */
  document.addEventListener('click', function (e) {
    var fav = e.target.closest ? e.target.closest('.fav-btn') : null;
    if (fav) {
      var id = fav.dataset.id;
      var i = favs.indexOf(id);
      if (i === -1) favs.push(id); else favs.splice(i, 1);
      save(K.favs, favs);
      var on = i === -1;
      fav.setAttribute('aria-pressed', on ? 'true' : 'false');
      var favSpan = fav.querySelector('.sr-only');
      if (favSpan) favSpan.textContent = on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة';
      announce(on ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
      if (!$('view-fav').hidden) renderFav();
      return;
    }
    var playBtn = e.target.closest ? e.target.closest('.play-btn') : null;
    if (playBtn) { playItem(playBtn.dataset.id); return; }

    var speedBtn = e.target.closest ? e.target.closest('.speed-btn') : null;
    if (speedBtn) {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      save(K.speed, speedIdx);
      if (audioEl) audioEl.playbackRate = SPEEDS[speedIdx];
      syncPlayButtons();
      announce('السرعة ' + speedLabel());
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
    refreshDay();
    drawDhikrCounter();
    announce(c >= item.repeat ? ('تم، ' + c + ' من ' + item.repeat) : String(c));
  });

  $('dhikr-reset').addEventListener('click', function () {
    if (!current) return;
    if (!window.confirm('تصفير عداد هذا الذكر؟')) return;
    delete counts[current.item.id];
    save(K.progress, counts);
    refreshDay();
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
    refreshDay();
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

  /* ---------- شاشة المتابعة ---------- */
  function supDayLabel(dateStr) {
    var p = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
    try {
      var wd = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(d);
      var md = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
      return wd + ' ' + md;
    } catch (e) { return dateStr; }
  }

  function arDigits(n) {
    var ar = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    return String(n).replace(/[0-9]/g, function (d) { return ar[Number(d)]; });
  }

  function renderSupervisor() {
    show('supervisor');
    document.title = 'المتابعة — أذكاري';
    var body = $('sup-body');
    body.innerHTML = '';

    var p1 = document.createElement('p');
    p1.className = 'hint';
    p1.textContent = 'بيانات الأيام بس: خلص اليوم ولا لأ. مفيش أي تفاصيل عن الأذكار.';
    body.appendChild(p1);

    if (!supIds || !supIds.length) {
      var bad = document.createElement('p');
      bad.className = 'alert';
      bad.setAttribute('role', 'alert');
      bad.textContent = 'الكود اللي في اللينك مش صح. اطلب اللينك الصح من صاحب التطبيق.';
      body.appendChild(bad);
      announce('الكود اللي في اللينك مش صح');
      focusTitle($('view-supervisor'));
      return;
    }

    var ep = trackerEndpoint();
    if (!ep) {
      var off = document.createElement('p');
      off.className = 'alert';
      off.setAttribute('role', 'alert');
      off.textContent = 'خدمة المتابعة مش مفعّلة عند صاحب التطبيق، فمفيش بيانات تتقرا.';
      body.appendChild(off);
      announce('خدمة المتابعة مش مفعّلة');
      focusTitle($('view-supervisor'));
      return;
    }

    var names = (TRK && TRK.parseNames) ? TRK.parseNames(location.search, supIds.length) : [];
    var cards = supIds.map(function (id, idx) {
      var card = document.createElement('section');
      card.className = 'card';
      var h = document.createElement('h2');
      h.textContent = (names[idx] ? names[idx] : 'متابَع ' + arDigits(idx + 1));
      card.appendChild(h);
      var slot = document.createElement('div');
      card.appendChild(slot);
      body.appendChild(card);
      return { id: id, slot: slot };
    });

    function setLoading(target) {
      target.slot.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'status';
      p.setAttribute('role', 'status');
      p.textContent = 'بجيب البيانات...';
      target.slot.appendChild(p);
    }

    function setFailed(target) {
      target.slot.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'alert';
      p.setAttribute('role', 'alert');
      p.textContent = 'مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد شوية.';
      target.slot.appendChild(p);

      var acts = document.createElement('p');
      acts.className = 'actions';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'إعادة المحاولة';
      btn.addEventListener('click', function () { loadOne(target); });
      acts.appendChild(btn);
      target.slot.appendChild(acts);
      announce('مش قادر أوصل للسيرفر دلوقتي. فيه زرار إعادة المحاولة.');
    }

    function setNotFound(target) {
      target.slot.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'alert';
      p.setAttribute('role', 'alert');
      p.textContent = 'الكود مش موجود. اتأكد من اللينك اللي وصلك.';
      target.slot.appendChild(p);

      var hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = 'لو الكود جديد، صاحبه لسه ما سجّلش أي يوم.';
      target.slot.appendChild(hint);
      announce('الكود مش موجود');
    }

    function setData(target, data) {
      var sum = TRK ? TRK.summarize(data, today) : null;
      if (!sum) { setFailed(target); return; }
      target.slot.innerHTML = '';

      var l1 = document.createElement('p');
      l1.className = 'status';
      l1.textContent = sum.doneToday ? 'خلص النهاردة: أيوه' : 'خلص النهاردة: لأ';
      target.slot.appendChild(l1);

      var l2 = document.createElement('p');
      l2.textContent = daysLabel(sum.streak);
      target.slot.appendChild(l2);

      var h3 = document.createElement('h3');
      h3.className = 'group-title';
      h3.textContent = 'آخر ٧ أيام';
      target.slot.appendChild(h3);

      var ul = document.createElement('ul');
      ul.className = 'day-list';
      sum.last7.forEach(function (row, i) {
        var li = document.createElement('li');
        li.textContent = (i === 0 ? 'النهاردة ' : '') + supDayLabel(row.date) + ' — ' + (row.done ? 'خلص' : 'لأ');
        if (row.done) li.className = 'done';
        ul.appendChild(li);
      });
      target.slot.appendChild(ul);
    }

    function loadOne(target) {
      setLoading(target);
      if (!TRK || !TRK.loadStatus) { setFailed(target); return; }
      TRK.loadStatus(ep, target.id).then(function (res) {
        if (!res || !res.ok) { setFailed(target); return; }
        if (res.data && res.data.exists === false) { setNotFound(target); return; }
        setData(target, res.data);
      });
    }

    cards.forEach(loadOne);
    focusTitle($('view-supervisor'));
  }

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

    if (hash === '#/supervisor') { setTab(null); renderSupervisor(); return; }
    if (hash === '#/settings') { setTab(null); renderSettings(); return; }
    if (hash === '#/tasbih') { setTab('tasbih'); renderTasbih(); return; }
    if (hash === '#/stats') { setTab('stats'); renderStats(); return; }
    if (hash === '#/fav') { setTab('fav'); renderFav(); return; }
    if (hash === '#/adhkar') { setTab('adhkar'); show('adhkar'); document.title = 'الأذكار — أذكاري'; renderAdhkar(); focusTitle($('view-adhkar')); return; }

    m = hash.match(/^#\/s\/([A-Za-z0-9_-]+)$/);
    if (m) { var s = sectionById(m[1]); if (s) { setTab('adhkar'); renderSection(s); return; } }

    m = hash.match(/^#\/d\/([A-Za-z0-9_-]+)$/);
    if (m) { var entry = byId(m[1]); if (entry) { setTab('adhkar'); renderDhikr(entry); return; } }

    setTab('home');
    show('home');
    document.title = 'أذكاري';
    renderHome();
    var g = $('greeting');
    if (g) { g.setAttribute('tabindex', '-1'); g.focus(); }
    else focusTitle($('view-home'));
  }

  window.addEventListener('hashchange', route);

  /* ---------- الإعلانات ---------- */
  function applyAds() {
    var cfg = window.ATHKAR_CONFIG || {};
    var slot = $('ad-slot');
    if (!slot) return;
    if (cfg.adsEnabled === true) slot.hidden = false;
    else slot.hidden = true;
  }

  /* ---------- بدء ---------- */
  applyAds();
  applyTheme(theme);
  applyScale(scale);
  drawTasbih();

  if (supIds || supRequested) {
    if (location.hash !== '#/supervisor') location.replace('#/supervisor');
  } else if (!location.hash || location.hash === '#' || location.hash === '#/') {
    if (startTab && startTab !== 'home') location.replace('#/' + startTab);
    else location.replace('#/');
  }
  route();
  flushQueue();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
