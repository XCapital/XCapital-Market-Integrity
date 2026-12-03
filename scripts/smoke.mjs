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
const response=await get('/api/markets?mode=live');assert.equal(response.status,200,'Full live directory required');
const registry=await response.json();assert.equal(registry.mode,'live');assert.equal(registry.scope,'full');
assert.equal(registry.genesisHash,'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
assert.ok(Math.abs(Date.now()-Date.parse(registry.observedAt))<360000,'Registry observation must be recent');
assert.equal(registry.total,registry.markets.length);assert.equal(new Set(registry.markets.map(m=>m.address)).size,registry.total);
assert.ok(registry.total>100,'A limited page or featured-only directory cannot pass this check');
assert.ok(addresses.every(([address])=>registry.markets.some(m=>m.address===address)));
console.log(`Full live registry: ${registry.total} distinct binary markets at finalized slot ${registry.slot}`);
for (const [address,outcome] of addresses) {
  const res=await get(`/api/audit?mode=live&market=${address}`);assert.equal(res.status,200);
  const report=await res.json(); assert.equal(report.mode,'live'); assert.ok(Math.abs(Date.now()-Date.parse(report.chain.observedAt))<420000,'Account observation must be recent');
  await verifyReceipt(report); assert.equal(report.verdict.status,outcome);
  console.log(`${report.mode} ${report.verdict.status} at slot ${report.chain.slot}`);
}
const preflight=await (await get('/api/rule?name='+encodeURIComponent('XCI1:BTC:840000:TXS>3000'))).json();
assert.equal(preflight.expected,'YES');assert.equal(preflight.sources[0].txCount,3050);
console.log('Bitcoin preflight verified at both sources.');
