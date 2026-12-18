/* أذكاري — خدمة المتابعة (Cloudflare Worker + KV)
   المسارين:
     POST /track   { id, date }  أو  id=<...>&date=<...>   → يسجل إن صاحب المعرّف خلص يوم
     GET  /status?id=<id>[&cb=<name>]                      → بيرجع الأيام المسجلة
   القراءة بتشتغل JSONP كمان (cb) عشان الصفحة تقرا البيانات من غير ما تحتاج CORS،
   لأن بعض الشبكات والمتصفحات بتمنع طلبات fetch بين نطاقين.
   مفيش أي محتوى أذكار هنا، ومفيش أي بيانات شخصية غير المعرّف العشوائي. */

const ID_RE = /^[a-f0-9]{32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CB_RE = /^[A-Za-z_$][A-Za-z0-9_$]{0,60}$/;

function headers(env, type) {
  return {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  };
}

function json(body, status, env, cb) {
  if (cb && CB_RE.test(cb)) {
    return new Response(cb + '(' + JSON.stringify(body) + ');', {
      status: 200,
      headers: headers(env, 'text/javascript; charset=utf-8')
    });
  }
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: headers(env, 'application/json; charset=utf-8')
  });
}

async function readInput(request) {
  let raw = '';
  try { raw = await request.text(); } catch (e) { raw = ''; }
  const text = String(raw || '').trim();
  if (!text) return {};
  if (text.charAt(0) === '{') {
    try { return JSON.parse(text) || {}; } catch (e) { return {}; }
  }
  try {
    const p = new URLSearchParams(text);
    return { id: p.get('id'), date: p.get('date') };
  } catch (e) { return {}; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: headers(env) });
    }

    if (url.pathname === '/track' && request.method === 'POST') {
      const body = await readInput(request);
      const id = String(body.id || '').toLowerCase();
      const date = String(body.date || '');
      if (!ID_RE.test(id) || !DATE_RE.test(date)) return json({ error: 'bad input' }, 400, env);

      const key = 'p:' + id;
      const raw = await env.ATHKAR.get(key);
      const rec = raw ? JSON.parse(raw) : { days: {} };
      if (!rec.days) rec.days = {};
      rec.days[date] = true;
      const all = Object.keys(rec.days).sort();
      if (all.length > 400) all.slice(0, all.length - 400).forEach(k => { delete rec.days[k]; });
      rec.updatedAt = new Date().toISOString();
      await env.ATHKAR.put(key, JSON.stringify(rec));
      return json({ ok: true }, 200, env);
    }

    if (url.pathname === '/status' && request.method === 'GET') {
      const id = String(url.searchParams.get('id') || '').toLowerCase();
      const cb = url.searchParams.get('cb') || '';
      if (!ID_RE.test(id)) return json({ error: 'bad id', exists: false }, 400, env, cb);
      const raw = await env.ATHKAR.get('p:' + id);
      const rec = raw ? JSON.parse(raw) : null;
      return json({
        id: id,
        exists: !!rec,
        days: rec && rec.days ? rec.days : {},
        updatedAt: (rec && rec.updatedAt) || null
      }, 200, env, cb);
    }

    return json({ error: 'not found' }, 404, env);
  }
};
