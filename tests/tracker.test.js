const T = require('../tracker.js');
let pass = 0, fail = 0;
function ok(name, cond) { cond ? (pass++, console.log('PASS', name)) : (fail++, console.log('FAIL', name)); }

const id = T.newId();
ok('newId is 32 hex', T.ID_RE.test(id));
ok('parse valid', T.parsePersonId('?p=' + id) === id);
ok('parse upper-case normalised', T.parsePersonId('?p=' + id.toUpperCase()) === id);
ok('reject short id', T.parsePersonId('?p=abc') === null);
ok('reject missing', T.parsePersonId('') === null);
ok('reject other param', T.parsePersonId('?x=' + id) === null);

const sup = T.parseSupervisor('?view=supervisor&id=' + id);
ok('supervisor parse', Array.isArray(sup) && sup[0] === id);
ok('supervisor needs flag', T.parseSupervisor('?id=' + id) === null);
ok('supervisor filters junk', T.parseSupervisor('?view=supervisor&id=zzz,' + id).length === 1);

const stripped = T.stripParams('https://x.github.io/athkar/?p=' + id + '&t=1#/stats', ['p', 't']);
ok('strip keeps hash', stripped.endsWith('#/stats') && !stripped.includes('p='), stripped);

let q = T.enqueue([], { date: '2026-12-17' });
q = T.enqueue(q, { date: '2026-12-17' });
ok('enqueue dedupes', q.length === 1);
q = T.enqueue(q, { date: '2026-12-16' });
ok('enqueue keeps both', q.length === 2);

(async () => {
  let calls = 0;
  const goodFetch = () => { calls++; return Promise.resolve({ ok: true }); };
  let r = await T.flush([{ date: '2026-12-17' }], { endpoint: 'https://api.example/dev', person: id }, goodFetch);
  ok('flush sends when configured', r.sent === 1 && r.left === 0 && calls === 1);

  calls = 0;
  r = await T.flush([{ date: '2026-12-17' }], { endpoint: '', person: id }, goodFetch);
  ok('no endpoint => no network', calls === 0 && r.skipped === true);

  calls = 0;
  r = await T.flush([{ date: '2026-12-17' }], { endpoint: 'https://api.example', person: null }, goodFetch);
  ok('no person => no network', calls === 0 && r.skipped === true);

  const badFetch = () => Promise.reject(new Error('offline'));
  r = await T.flush([{ date: '2026-12-17' }, { date: '2026-12-16' }], { endpoint: 'https://api.example', person: id }, badFetch);
  ok('offline keeps queue', r.left === 2 && r.sent === 0);

  const s = T.summarize({ days: { '2026-12-17': true, '2026-12-16': true, '2026-12-15': true } }, '2026-12-17');
  ok('summarize streak 3', s.streak === 3 && s.doneToday === true && s.last7.length === 7);
  const s2 = T.summarize({ days: { '2026-12-16': true } }, '2026-12-17');
  ok('summarize streak from yesterday', s2.streak === 1 && s2.doneToday === false);
  const s3 = T.summarize({}, '2026-12-17');
  ok('summarize empty', s3.streak === 0 && s3.last7.every(x => !x.done));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
