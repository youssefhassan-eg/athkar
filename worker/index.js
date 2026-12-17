/* أذكاري — خدمة المتابعة (Cloudflare Worker + KV)
   المسارين:
     POST /track   { id, date }  → يسجل إن صاحب المعرّف خلص يوم
     GET  /status?id=<id>        → بيرجع الأيام المسجلة
   مفيش أي محتوى أذكار هنا، ومفيش أي بيانات شخصية غير المعرّف العشوائي. */

const ID_RE = /^[a-f0-9]{32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/track' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400, cors); }
      const id = String(body && body.id || '').toLowerCase();
      const date = String(body && body.date || '');
      if (!ID_RE.test(id) || !DATE_RE.test(date)) return json({ error: 'bad input' }, 400, cors);

      const key = 'p:' + id;
      const raw = await env.ATHKAR.get(key);
      const rec = raw ? JSON.parse(raw) : { days: {} };
      rec.days[date] = true;
      const all = Object.keys(rec.days).sort();
      if (all.length > 400) all.slice(0, all.length - 400).forEach(k => { delete rec.days[k]; });
      rec.updatedAt = new Date().toISOString();
      await env.ATHKAR.put(key, JSON.stringify(rec));
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === '/status' && request.method === 'GET') {
      const id = String(url.searchParams.get('id') || '').toLowerCase();
      if (!ID_RE.test(id)) return json({ error: 'bad id' }, 400, cors);
      const raw = await env.ATHKAR.get('p:' + id);
      const rec = raw ? JSON.parse(raw) : { days: {} };
      return json({ id: id, days: rec.days, updatedAt: rec.updatedAt || null }, 200, cors);
    }

    return json({ error: 'not found' }, 404, cors);
  }
};
