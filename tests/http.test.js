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
  const a=await api(req('/api/markets?mode=live'));assert.equal(a.status,503);assert.equal(attempts,3);
  assert.ok(Number(a.headers.get('Retry-After'))>0 && Number(a.headers.get('Retry-After'))<=60);
  const b=await (await api(req('/api/markets'))).json();assert.equal(b.mode,'captured');assert.equal(b.scope,'full');
  assert.equal(attempts,3);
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
