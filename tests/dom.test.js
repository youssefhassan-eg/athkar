const { JSDOM } = require('jsdom');
const path = require('path'); const fs = require('fs'); const http = require('http');
const SITE = path.join(__dirname, '..');
const ID = 'a'.repeat(16) + 'b'.repeat(16);
const TYPES = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const server = http.createServer((req,res)=>{
  const u = new URL(req.url,'http://x'); const p = path.join(SITE, u.pathname==='/'?'index.html':u.pathname);
  fs.readFile(p,(e,b)=>{ if(e){res.writeHead(404);res.end('nf');return;}
    let body=b;
    if (u.pathname === '/config.js' && process.env.EP) {
      body = Buffer.from("window.ATHKAR_CONFIG={adsEnabled:false,trackerEndpoint:'" + process.env.EP + "'};");
    }
    res.writeHead(200,{'Content-Type':TYPES[path.extname(p)]||'application/octet-stream'}); res.end(body); });
});
const DATA = (()=>{const s={window:{}};new Function('window',fs.readFileSync(path.join(SITE,'data.js'),'utf8'))(s.window);return s.window.ADHKAR;})();
const ME = DATA.sections.find(s=>s.id==='me').groups.flatMap(g=>g.items);
const countsAll={}; ME.forEach(i=>{countsAll[i.id]=i.repeat;});
function makeDom(port, opts){
  const calls=[];
  const dom = new JSDOM(fs.readFileSync(path.join(SITE,'index.html'),'utf8'), {
    url:'http://127.0.0.1:'+port+'/index.html'+(opts.query||''),
    runScripts:'dangerously', resources:'usable', pretendToBeVisual:true,
    beforeParse(window){
      window.fetch=(url,init)=>{calls.push({url,body:init&&init.body}); return opts.fail?Promise.reject(new Error('offline')):Promise.resolve({ok:true,json:()=>({days:{}})});};
      if(opts.counts) window.localStorage.setItem('athkar.progress.v1', JSON.stringify(opts.counts));
      if(opts.person) window.localStorage.setItem('athkar.person.v1', JSON.stringify(opts.person));
      if(opts.queue) window.localStorage.setItem('athkar.queue.v1', JSON.stringify(opts.queue));
      if(opts.stats) window.localStorage.setItem('athkar.stats.v1', JSON.stringify(opts.stats));
      window.confirm=()=>true;
    }
  });
  return {dom, calls};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
server.listen(0, async ()=>{
  const port = server.address().port;
  let pass=0, fail=0;
  const ok=(n,c,x)=>{c?(pass++,console.log('PASS',n)):(fail++,console.log('FAIL',n,x===undefined?'':x));};

  // A: person link + all done
  const a = makeDom(port,{query:'?p='+ID, counts:countsAll});
  await wait(1200);
  const w=a.dom.window;
  ok('A: person saved', w.localStorage.getItem('athkar.person.v1')===JSON.stringify(ID));
  ok('A: link keeps the id', w.location.href.includes('p='+ID), w.location.href);
  ok('A: day complete line', (w.document.getElementById('home-day')||{}).textContent.includes('خلصتها'), (w.document.getElementById('home-day')||{}).textContent);
  ok('A: today marked', Object.keys(JSON.parse(w.localStorage.getItem('athkar.stats.v1')||'{}').days||{}).length===1);
  ok('A: queued', JSON.parse(w.localStorage.getItem('athkar.queue.v1')||'[]').length===1);
  ok('A: no fetch while endpoint empty', a.calls.length===0, a.calls.length);
  ok('A: invite shown', !w.document.getElementById('home-invite').hidden);

  // B: no person link -> nothing
  const b = makeDom(port,{query:'', counts:countsAll});
  await wait(900);
  ok('B: no person', b.dom.window.localStorage.getItem('athkar.person.v1')===null);
  ok('B: no fetch', b.calls.length===0);

  // C: supervisor link
  const c = makeDom(port,{query:'?view=supervisor&id='+ID});
  await wait(1200);
  ok('C: supervisor view', !c.dom.window.document.getElementById('view-supervisor').hidden);
  ok('C: link keeps params', c.dom.window.location.href.includes('view=supervisor'));
  ok('C: service disabled text', c.dom.window.document.getElementById('sup-body').textContent.includes('مش مفعّلة'));

  // D: storage cleared (Safari 7-day wipe) then reopen same link -> works again with no step
  const d = makeDom(port,{query:'?p='+ID});   // no counts, no person in storage
  await wait(1000);
  const dw=d.dom.window;
  ok('D: person restored from link', dw.localStorage.getItem('athkar.person.v1')===JSON.stringify(ID));
  ok('D: app usable', !!dw.document.getElementById('home-sections').children.length);

  process.env.EP = 'http://127.0.0.1:' + port + '/api';
  const e = makeDom(port,{query:'?p='+ID, counts:countsAll});
  await wait(1400);
  const ew = e.dom.window;
  ok('E: one POST sent', e.calls.length === 1, e.calls.length);
  if (e.calls[0]) {
    const body = JSON.parse(e.calls[0].body);
    ok('E: posts id and date', body.id === ID && /^\d{4}-\d{2}-\d{2}$/.test(body.date), JSON.stringify(body));
    ok('E: url hits /track', e.calls[0].url.endsWith('/track'), e.calls[0].url);
  }
  ok('E: queue drained', JSON.parse(ew.localStorage.getItem('athkar.queue.v1')||'[]').length === 0, ew.localStorage.getItem('athkar.queue.v1'));

  // F: offline first -> queue kept, then next open sends it
  const f = makeDom(port,{query:'?p='+ID, counts:countsAll, fail:true});
  await wait(1200);
  ok('F: offline keeps queue', JSON.parse(f.dom.window.localStorage.getItem('athkar.queue.v1')||'[]').length === 1, f.dom.window.localStorage.getItem('athkar.queue.v1'));
  const g = makeDom(port,{query:'?p='+ID, counts:countsAll, queue:[{date:'2026-12-16'}], stats:{date:'2026-12-17',today:0,total:0,days:{}}});
  await wait(1400);
  ok('F: retry on next open sends', g.calls.length >= 1, g.calls.length);
  ok('F: queue drained after retry', JSON.parse(g.dom.window.localStorage.getItem('athkar.queue.v1')||'[]').length === 0, g.dom.window.localStorage.getItem('athkar.queue.v1'));

  console.log('\n'+pass+' passed, '+fail+' failed');
  server.close(); process.exit(fail?1:0);
});
