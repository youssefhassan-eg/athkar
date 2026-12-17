# خدمة متابعة الأذكار (Cloudflare Worker + KV)

الخدمة دي بتخزن حاجة واحدة بس لكل شخص: أي يوم خلص فيه أذكاره. مفيش نصوص ولا تفاصيل ولا أسماء، والمعرّف عشوائي ٣٢ حرف.

## المسارات

- `POST /track` — جسم الطلب `{ "id": "<32 hex>", "date": "YYYY-MM-DD" }`، بيرجع `{ "ok": true }`.
- `GET /status?id=<32 hex>` — بيرجع `{ "id": "...", "days": { "2026-12-17": true }, "updatedAt": "..." }`.

الحد الأقصى ٤٠٠ يوم لكل شخص، والأقدم بيتشال تلقائيًا.

## خطوات التفعيل

1. **إنشاء KV namespace** (مرة واحدة):
   ```
   npx wrangler kv namespace create ATHKAR
   ```
   الأمر بيطبع `id`. حطّه في `wrangler.toml` مكان `PUT_KV_NAMESPACE_ID_HERE`.

2. **النشر**:
   ```
   cd worker
   npx wrangler deploy
   ```
   هيطبع رابط زي `https://athkar-tracker.<account>.workers.dev`.

3. **ربط الموقع بالخدمة**: في `config.js` في جذر الموقع:
   ```js
   trackerEndpoint: 'https://athkar-tracker.<account>.workers.dev'
   ```
   لو سبتها فاضية، مفيش أي إرسال خالص من الموقع.

4. **توليد اللينكات**:
   - لينك الشخص: `https://yousefhassan-eg.github.io/athkar/?p=<32 hex>`
   - لينك المشرف: `https://yousefhassan-eg.github.io/athkar/?view=supervisor&id=<32 hex>`
   - لتوليد معرّف: `node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"`

## التكلفة

الخطة المجانية بتاعة Workers: ١٠٠ ألف طلب في اليوم، وKV مجاني لحد حدود كبيرة جدًا بالنسبة للاستخدام ده. عمليًا صفر تكلفة.

## الاختبارات

```
node tests/tracker.test.js   # منطق المعرّف والطابور والتجميع (بدون متصفح)
npm i jsdom && node tests/dom.test.js   # تشغيل الصفحة كاملة في DOM وهمي
```
