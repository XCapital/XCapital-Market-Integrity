import assert from 'node:assert/strict';
import { verifyReceipt } from './verify.mjs';

// With no URL, exercise the deployable Worker directly. A URL verifies a running release.
const origin=process.argv[2];
const worker=origin ? null : (await import('../dist/server/index.js')).default;
const get=path => origin ? fetch(new URL(path, origin)) : worker.fetch(new Request('https://audit.test'+path),{});
for (const path of ['/', '/rulebook','/source','/source.git/HEAD','/xcapital-market-integrity.zip']) {
  const res=await get(path); assert.equal(res.status,200,path);
  if(path.endsWith('.zip')) assert.equal(new DataView(await res.arrayBuffer()).getUint32(0),0x504b0304);
  else assert.ok((await res.text()).length>10,path);
}
const addresses=[['EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw','corroborated'],['8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ','ambiguous']];
const registry=await (await get('/api/markets')).json();assert.equal(registry.mode,'live','Live registry or individually verified featured accounts required');assert.ok(registry.markets.some(m=>m.address===addresses[0][0]));
console.log(`Registry ${registry.mode}, featured account ${registry.featuredAddress}`);
for (const [address,outcome] of addresses) {
  const res=await get(`/api/audit?mode=live&market=${address}`);assert.equal(res.status,200);
  const report=await res.json(); await verifyReceipt(report); assert.equal(report.verdict.status,outcome);
  console.log(`${report.mode} ${report.verdict.status} at slot ${report.chain.slot}`);
}
const preflight=await (await get('/api/rule?name='+encodeURIComponent('XCI1:BTC:840000:TXS>3000'))).json();
assert.equal(preflight.expected,'YES');assert.equal(preflight.sources[0].txCount,3050);
console.log('Bitcoin preflight verified at both sources.');
