import test from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../src/api.js';
import {createHandler} from '../src/http.js';
import report from '../public/evidence/report-EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw.json' with {type:'json'};
const market=report.market.address;
const offline=async()=>{throw new Error('RPC offline');};
function service(){const api=createApi({captures:{[market]:report},queue:offline,read:offline});return createHandler({api,readAsset:async()=>null});}
const req=(path,method='GET')=>new Request('https://audit.test'+path,{method});
test('RPC failure serves an explicitly dated capture while live-only reads fail closed',async()=>{
  const handle=service();const listing=await (await handle(req('/api/markets'))).json();assert.equal(listing.mode,'captured');assert.equal(listing.featuredAddress,market);
  assert.deepEqual(await (await handle(req('/api/audit?market='+market))).json(),report);
  assert.equal((await handle(req('/api/audit?mode=live&market='+market))).status,503);
});
test('unsupported addresses, methods and routes fail closed',async()=>{
  const handle=service();assert.equal((await handle(req('/api/audit?market='+encodeURIComponent('https://example.org')))).status,400);
  assert.equal((await handle(req('/api/markets','POST'))).status,405); assert.equal((await handle(req('/.git/config'))).status,404);
  assert.equal((await handle(req('/api/rule?name=invalid'))).status,400);
});
test('API sets cache and browser isolation headers',async()=>{
  const response=await service()(req('/api/markets'));assert.equal(response.headers.get('cache-control'),'no-store');
  assert.match(response.headers.get('content-security-policy'),/script-src 'self'/);
});

import {edgeHandler} from '../src/edge.js';
test('edge cache preserves the observation time and isolates saved reports from live-only requests',async()=>{
  const map=new Map();const store={match:async k=>map.get(k)?.clone(),put:async(k,v)=>map.set(k,v)};
  let calls=0;const api=edgeHandler(async r=>{calls++;const isCapture=new URL(r.url).searchParams.get('mode')==='captured';return Response.json({...report,mode:isCapture?'captured':'live'});},'release');
  const first=await (await api(req('/api/audit?market='+market),null,store)).json();
  const live=await (await api(req('/api/audit?market='+market+'&mode=live'),null,store)).json();assert.deepEqual(first,live);assert.equal(calls,1);
  assert.equal((await (await api(req('/api/audit?market='+market+'&mode=captured'),null,store)).json()).mode,'captured');assert.equal(calls,2);
});

import {embedCases} from '../src/initial.js';
test('first paint contains the genuine dated case, with market text safely encoded as inert data',()=>{
  const encoded=embedCases('<!--verified-cases-->',{[market]:report});const payload=encoded.match(/<template[^>]*>(.*)<\/template>/s)[1];
  assert.deepEqual(JSON.parse(payload)[0],report);
  const changed=structuredClone(report);changed.market.name='<example> & reference';const safe=embedCases('<!--verified-cases-->',{[market]:changed});
  assert.ok(!safe.includes('<example>'));assert.ok(!safe.includes('& reference'));
});

test('full registry survives an RPC outage as a dated snapshot and strict live requests fail explicitly',async()=>{
  const handle=service();const res=await handle(req('/api/markets'));const directory=await res.json();
  assert.equal(directory.scope,'full');assert.equal(directory.mode,'captured');
  assert.equal(directory.markets.length,directory.total);assert.ok(directory.total>100);
  assert.equal((await handle(req('/api/markets?mode=live'))).status,503);
});

test('limited RPCs are paused between requests while the full saved registry remains available',async()=>{
  let attempts=0;const api=createApi({queue:async()=>{attempts++;throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP 429'),{status:429,retryAfterMs:60000});}});
  const a=await api(req('/api/markets?mode=live'));assert.equal(a.status,503);assert.equal(attempts,4);
  assert.ok(Number(a.headers.get('Retry-After'))>0 && Number(a.headers.get('Retry-After'))<=60);
  const b=await (await api(req('/api/markets'))).json();assert.equal(b.mode,'captured');assert.equal(b.scope,'full');
  assert.equal(attempts,4);
});

test('a configured RPC is preferred, and an incomplete result is retried at a different provider',async()=>{
  const dedicated='https://project.invalid/devnet';
  const calls=[];
  const api=createApi({rpcUrl:dedicated,queue:async({rpcUrl})=>{
    calls.push(rpcUrl);
    const markets=[{address:market,name:report.market.name,endTs:report.market.endTs,resolved:true}];
    return {markets,total:rpcUrl===dedicated?2:1,slot:report.chain.slot,observedAt:report.chain.observedAt,programId:report.chain.programId,genesisHash:report.chain.genesisHash};
  }});
  const result=await (await api(req('/api/markets?mode=live'))).json();
  assert.equal(result.mode,'live');assert.equal(result.total,1);
  assert.deepEqual(calls,[dedicated,'https://api.devnet.solana.com']);
});

test('a denied enumeration method leaves account reads available and diagnostics redact provider URLs',async()=>{
  const dedicated='https://project.invalid/devnet';
  const reads=[];
  const api=createApi({rpcUrl:dedicated,queue:async()=>{throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP 403'),{status:403});},
    read:async(address,{rpcUrl})=>{reads.push(rpcUrl);throw Error('Provider failed '+rpcUrl);}});
  const denied=await api(req('/api/markets?mode=live'));assert.equal(denied.status,503);
  assert.doesNotMatch(await denied.text(),/project\.invalid/);
  const account=await api(req('/api/audit?market='+market+'&mode=live'));
  assert.equal(reads[0],dedicated);assert.equal(account.status,503);
  assert.doesNotMatch(await account.text(),/project\.invalid/);
});

test('strict registry fails over on provider throttle and temporary outage and shares the successful scan',async()=>{
  for(const failure of [{status:429},{status:503},{rpcCode:429,rpcMethod:'getProgramAccounts'}]) {
    const calls=[];
    const api=createApi({rpcUrl:'https://preferred.invalid',queue:async options=>{
      calls.push(options.rpcUrl);
      if(calls.length===1)throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP '+(failure.status??429)),failure);
      return {total:1,slot:report.chain.slot,programId:report.chain.programId,genesisHash:report.chain.genesisHash,
        observedAt:report.chain.observedAt,markets:[{address:market,name:report.market.name}]};
    }});
    const first=await (await api(req('/api/markets?mode=live'))).json();
    assert.equal(first.mode,'live');assert.equal(first.total,1);assert.equal(first.supportedTotal,1);
    assert.deepEqual(await (await api(req('/api/markets?mode=live'))).json(),first);assert.equal(calls.length,2);
  }
});
test('video supports seeking, suffix requests and accessible metadata without downloading all bytes',async()=>{
  const bytes=new Uint8Array([0,1,2,3,4,5]);
  const handle=createHandler({api:offline,readAsset:async()=>({body:bytes,type:'video/mp4'})});
  for(const [range,expected] of [['bytes=2-4',[2,3,4]],['bytes=-2',[4,5]],['bytes=3-',[3,4,5]]]) {
    const r=await handle(new Request('https://audit.test/walkthrough.mp4',{headers:{Range:range}}));
    assert.equal(r.status,206);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],expected);
  }
  const invalid=await handle(new Request('https://audit.test/walkthrough.mp4',{headers:{Range:'bytes=99-100'}}));
  assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */6');
  const head=await handle(req('/walkthrough.mp4','HEAD'));assert.equal(head.headers.get('Content-Length'),'6');assert.equal(await head.text(),'');
});

test('strict edge outage recovery never extends the original two-minute observation or promotes a capture',async()=>{
  const {directoryView}=await import('../src/directory-view.js');
  const get=async(age,mode)=>{
    const observedAt=new Date(Date.now()-age).toISOString();
    const d=directoryView({observedAt,slot:42,markets:[],programId:report.chain.programId,genesisHash:report.chain.genesisHash},mode);
    const store={match:async()=>Response.json(d,{headers:{'X-Registry-Observed-At':observedAt}})};
    const handle=edgeHandler(async()=>Response.json({error:'RPC unavailable'},{status:503}),'release');
    return handle(req('/api/markets?mode=live'),null,store);
  };
  const eligible=await get(100000,'live');assert.equal(eligible.status,200);
  const recent=await eligible.json();assert.equal(recent.refreshDeferred,true);assert.equal(recent.slot,42);
  assert.equal((await get(121000,'live')).status,503);assert.equal((await get(100000,'captured')).status,503);
});

test('after failover exhausts every provider, a short eligible retry recovers once',async()=>{
  let calls=0;
  const api=createApi({queue:async()=>{
    if(++calls<=4)throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP 429'),{status:429,retryAfterMs:0});
    return {total:1,slot:report.chain.slot,programId:report.chain.programId,genesisHash:report.chain.genesisHash,
      observedAt:report.chain.observedAt,markets:[{address:market,name:report.market.name}]};
  }});
  const response=await api(req('/api/markets?mode=live'));assert.equal(response.status,200);assert.equal(calls,5);
  assert.equal((await response.json()).mode,'live');
});

test('a permanently unavailable provider cannot suppress an eligible throttled directory retry',async()=>{
  let limited=0,invalid=0;
  const api=createApi({queue:async options=>{
    if(options.rpcUrl.includes('uniblock.dev')) {
      if(++limited<3)throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP 429'),{status:429,retryAfterMs:0});
      return {total:1,slot:report.chain.slot,programId:report.chain.programId,genesisHash:report.chain.genesisHash,
        observedAt:report.chain.observedAt,markets:[{address:market,name:report.market.name}]};
    }
    invalid++;throw Error('Invalid RPC response');
  }});
  const result=await api(req('/api/markets?mode=live'));assert.equal(result.status,200);assert.equal(limited,3);assert.equal(invalid,3);
  assert.equal((await result.json()).mode,'live');
});

test('a provider asking for twelve seconds is retried inside the eighteen-second request budget',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.UTC(2026,0,1)});
  let calls=0;
  const api=createApi({queue:async({rpcUrl})=>{
    if(!rpcUrl.includes('uniblock.dev'))throw new Error('RPC unavailable');
    if(++calls===1)throw Object.assign(new Error('Devnet RPC getProgramAccounts: HTTP 429'),{status:429,retryAfterMs:12000});
    return {total:1,slot:report.chain.slot,programId:report.chain.programId,genesisHash:report.chain.genesisHash,
      observedAt:new Date().toISOString(),markets:[{address:market,name:report.market.name}]};
  }});
  const pending=api(req('/api/markets?mode=live'));
  await new Promise(resolve=>setImmediate(resolve));
  t.mock.timers.tick(11999);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,1);
  t.mock.timers.tick(1);
  const response=await pending;
  assert.equal(calls,2);
  assert.equal(response.status,200);
  assert.equal((await response.json()).mode,'live');
});

test('the two application video links serve separate captioned English walkthroughs',async()=>{
  const {readPublicAssets}=await import('../scripts/public-source.mjs');
  const {contentType}=await import('../src/http.js');
  const {fileURLToPath}=await import('node:url');
  const assets=new Map();
  for await(const {route,data} of readPublicAssets(fileURLToPath(new URL('../',import.meta.url)))) {
    assets.set(route,{body:data,type:contentType(route)});
  }
  const handle=createHandler({api:offline,readAsset:async path=>assets.get(path)});
  for(const [page,film] of [['/demo','walkthrough'],['/technical','technical']]) {
    const player=await handle(req(page));assert.equal(player.status,200);
    const html=await player.text();
    assert.ok(html.includes('src="/'+film+'.mp4"') && html.includes('src="/'+film+'.vtt"'));
    assert.match(html,/srclang="en"/);assert.match(html,/English transcript/);
    const captions=await handle(req('/'+film+'.vtt'));assert.match(await captions.text(),/^WEBVTT/);
    const media=await handle(new Request('https://audit.test/'+film+'.mp4',{headers:{Range:'bytes=4-7'}}));
    assert.equal(media.status,206);assert.equal(await media.text(),'ftyp');
  }
});

test('the featured settlement links open the saved reports that support the homepage numbers',async()=>{
  const {readFile}=await import('node:fs/promises');
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const targets=[...html.matchAll(/class="(case-primary|case-secondary)" href="([^"]+)"/g)];
  assert.equal(targets.length,2);
  for(const [,kind,href] of targets) {
    const link=new URL(href.replaceAll('&amp;','&'),'https://audit.test');
    assert.equal(link.searchParams.get('mode'),'captured');
    assert.equal(link.hash,'#inspection');
    const address=link.searchParams.get('market');
    const saved=JSON.parse(await readFile(new URL('../public/evidence/report-'+address+'.json',import.meta.url),'utf8'));
    assert.equal(saved.market.address,address);
    if(kind==='case-secondary') {
      assert.equal(saved.verdict.status,'match');
      assert.equal(saved.rule.name,'XCI1:BTC:840000:TXS>3000');
      continue;
    }
    assert.equal(saved.verdict.status,'ambiguous');
    const quote=n=>'$'+n.toFixed(2);
    const exchange=saved.evidence.find(s=>s.name==='Coinbase Exchange');
    assert.ok(html.includes('Was SOL at or above '+quote(saved.rule.threshold)+' at 10:35 UTC?'));
    assert.ok(html.includes('<dt>Recorded side</dt><dd>'+saved.actual+'</dd>'));
    assert.ok(html.includes('<dt>Minute close</dt><dd>'+quote(exchange.candle.close)+'</dd>'));
    assert.ok(html.includes('<dt>Minute high</dt><dd>'+quote(exchange.candle.high)+'</dd>'));
  }
});
