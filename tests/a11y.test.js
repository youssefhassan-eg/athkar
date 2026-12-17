/* اختبار الأسماء المقروءة: بيفشل لو أي عنصر تفاعلي مالوش اسم يتقري.
   الاسم بيتحسب من: aria-labelledby، أو aria-label، أو نص العنصر (بما فيه النص المخفي).
   title مش كفاية. */
const { JSDOM } = require('jsdom');
const path = require('path'); const fs = require('fs'); const http = require('http');
const SITE = path.join(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = path.join(SITE, u.pathname === '/' ? 'index.html' : u.pathname);
  fs.readFile(p, (e, b) => {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(b);
  });
});

function accessibleName(el, doc) {
  const lb = el.getAttribute('aria-labelledby');
  if (lb) {
    const t = lb.split(/\s+/).map(id => { const n = doc.getElementById(id); return n ? n.textContent : ''; }).join(' ').replace(/\s+/g, ' ').trim();
    if (t) return t;
  }
  const al = el.getAttribute('aria-label');
  if (al && al.trim()) return al.trim();
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text;
  const wrap = el.closest ? el.closest('label') : null;
  if (wrap) {
    const wt = (wrap.textContent || '').replace(/\s+/g, ' ').trim();
    if (wt) return wt;
  }
  const img = el.querySelector('img[alt]:not([alt=""])');
  if (img) return img.getAttribute('alt').trim();
  const t2 = el.querySelector('svg > title');
  if (t2 && t2.textContent.trim()) return t2.textContent.trim();
  return '';
}

const INTERACTIVE = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button]';
const wait = ms => new Promise(r => setTimeout(r, ms));

server.listen(0, async () => {
  const port = server.address().port;
  let problems = 0, checked = 0;

  const dom = new JSDOM(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), {
    url: 'http://127.0.0.1:' + port + '/index.html',
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => Promise.resolve({ ok: true, json: () => ({ days: {} }) });
      w.confirm = () => true;
      const proto = w.HTMLMediaElement.prototype;
      proto.play = function () {
        Object.defineProperty(this, 'paused', { value: false, configurable: true });
        this.dispatchEvent(new w.Event('playing'));
        return Promise.resolve();
      };
      proto.pause = function () {
        Object.defineProperty(this, 'paused', { value: true, configurable: true });
        this.dispatchEvent(new w.Event('pause'));
      };
      proto.load = function () {};
    }
  });
  await wait(1200);
  const w = dom.window, doc = w.document;

  const routes = ['#/', '#/adhkar', '#/s/me', '#/s/rq', '#/d/me-01', '#/d/rq-05', '#/d/rq-07', '#/fav', '#/tasbih', '#/stats', '#/settings', '#/supervisor'];
  for (const r of routes) {
    w.location.hash = r;
    await wait(140);
    const els = Array.from(doc.querySelectorAll(INTERACTIVE));
    const missing = els.filter(el => !accessibleName(el, doc));
    checked += els.length;
    if (missing.length) {
      problems += missing.length;
      console.log('FAIL route', r, '— عناصر من غير اسم:', missing.map(e => e.outerHTML.slice(0, 90)).join(' | '));
    } else {
      console.log('PASS route', r, '(' + els.length + ' عنصر)');
    }
  }

  w.location.hash = '#/d/me-01';
  await wait(200);
  const play = doc.getElementById('dhikr-play');
  const before = accessibleName(play, doc);
  play.click();
  await wait(250);
  const after = accessibleName(play, doc);
  const okToggle = before.includes('تشغيل') && after.includes('إيقاف');
  console.log((okToggle ? 'PASS' : 'FAIL') + ' زرار الصوت: ' + before + ' ← ' + after);
  if (!okToggle) problems++;

  const speed = doc.querySelector('.speed-btn');
  const speedName = accessibleName(speed, doc);
  const okSpeed = speedName.includes('سرعة') && /\d/.test(speedName);
  console.log((okSpeed ? 'PASS' : 'FAIL') + ' اسم السرعة: ' + speedName);
  if (!okSpeed) problems++;

  console.log('\n' + checked + ' عنصر تفاعلي اتفحص، ' + problems + ' مشكلة');
  server.close();
  process.exit(problems ? 1 : 0);
});
