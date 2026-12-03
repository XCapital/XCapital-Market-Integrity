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
