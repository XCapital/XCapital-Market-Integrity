import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectProof} from './lifecycle/verify.mjs';
import { verifyReceipt } from './verify.mjs';

// With no URL, exercise the deployable Worker directly. A URL verifies a running release.
const workbench=process.argv.includes('--workbench');
const origin=process.argv.slice(2).find(arg=>arg!=='--workbench');
const worker=origin ? null : (await import('../dist/server/index.js')).default;
const get=path => origin ? fetch(new URL(path, origin)) : worker.fetch(new Request('https://audit.test'+path),{});
const manifestResponse=await get('/release.json');assert.equal(manifestResponse.status,200);
const manifest=await manifestResponse.json();assert.match(manifest.publicCommit,/^[a-f0-9]{40}$/);
const ref=await get('/source.git/refs/heads/main');assert.equal((await ref.text()).trim(),manifest.publicCommit);
for (const path of ['/', '/guard','/proof','/proof.css','/proof-review.js','/evidence/xci2-lifecycle.json','/guard-bundle.js','/guard.css','/evidence/settlement-guard-tape.json','/rulebook','/source','/demo','/technical','/technical.vtt','/technical.mp4','/walkthrough.vtt','/lifecycle','/docs/LIFECYCLE.md','/docs/COMPETITION.md','/docs/AUDIT.md','/docs/OPERATIONS.md','/walkthrough.mp4','/docs/DEMO.md','/docs/SUBMISSION.md','/source.git/HEAD','/xcapital-market-integrity.zip']) {
  const res=await get(path); assert.equal(res.status,200,path);
  if(path.endsWith('.zip')) {
    const bytes=Buffer.from(await res.arrayBuffer());assert.equal(bytes.readUInt32BE(),0x504b0304);
    assert.equal(bytes.length,manifest.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
  }
  else if(path.endsWith('.mp4')) {
    assert.equal(res.headers.get('content-type'),'video/mp4');
    const bytes=Buffer.from(await res.arrayBuffer());assert.equal(bytes.toString('ascii',4,8),'ftyp');
  } else assert.ok((await res.text()).length>10,path);
}
const addresses=[['EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw','corroborated'],['8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ','ambiguous']];
let registry,workbenchAudit;
if(workbench) {
  // Exercise the actual browser bundle served by this release. Pin its bytes to the
  // locally built module before executing any code from a supplied URL.
  const {browserModule}=await import('./browser-registry.mjs');
  const {fileURLToPath}=await import('node:url');
  const expected=await browserModule(fileURLToPath(new URL('../',import.meta.url)),'registry-client.js');
  const response=await get('/registry-client.js');assert.equal(response.status,200);
  const bytes=Buffer.from(await response.arrayBuffer());
  const digest=b=>createHash('sha256').update(b).digest('hex');
  assert.equal(digest(bytes),digest(expected),'Published workbench module differs from checkout');
  const client=await import('data:text/javascript;base64,'+expected.toString('base64'));
  const {workbenchDirectory}=client;workbenchAudit=client.workbenchAudit;
  registry=await workbenchDirectory(async()=>{
    const res=await get('/api/markets'); assert.equal(res.status,200);return res.json();
  });
} else {
  const response=await get('/api/markets?mode=live');assert.equal(response.status,200,'Full live directory required from the server');
  registry=await response.json();
}
assert.equal(registry.mode,'live');assert.equal(registry.scope,'full');
assert.equal(registry.genesisHash,'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
assert.ok(Math.abs(Date.now()-Date.parse(registry.observedAt))<360000,'Registry observation must be recent');
assert.equal(registry.supportedTotal,registry.markets.filter(m=>m.bound || m.reference).length);
assert.equal(registry.total,registry.markets.length);assert.equal(new Set(registry.markets.map(m=>m.address)).size,registry.total);
assert.ok(registry.total>100,'A limited page or featured-only directory cannot pass this check');
assert.ok(addresses.every(([address])=>registry.markets.some(m=>m.address===address)));
console.log(`Full live registry: ${registry.total} distinct binary markets, ${registry.supportedTotal} with supported rules, at finalized slot ${registry.slot} via ${registry.transport || 'server'}`);
async function liveAudit(address){
  const serverRead=async()=>{
    const res=await get('/api/audit?mode=live&market='+address);assert.equal(res.status,200);return res.json();
  };
  if(!workbenchAudit)return serverRead();
  const base=origin || 'https://audit.test';
  const fetchImpl=(url,options)=>!origin && new URL(url).origin===base?get(new URL(url).pathname+new URL(url).search):fetch(url,options);
  const result=await workbenchAudit(address,serverRead,{origin:base,fetchImpl});console.log('Account transport:',result.transport);
  return result.report;
}
for (const [address,outcome] of addresses) {
  const report=await liveAudit(address); assert.equal(report.mode,'live'); assert.ok(Math.abs(Date.now()-Date.parse(report.chain.observedAt))<420000,'Account observation must be recent');
  await verifyReceipt(report); assert.equal(report.verdict.status,outcome);
  console.log(`${report.mode} ${report.verdict.status} at slot ${report.chain.slot}`);
}
const preflight=await (await get('/api/rule?name='+encodeURIComponent('XCI1:BTC:840000:TXS>3000'))).json();
assert.equal(preflight.expected,'YES');assert.equal(preflight.sources[0].txCount,3050);
console.log('Bitcoin preflight verified at both sources.');

const lifecycleResponse=await get('/evidence/lifecycle.json');assert.equal(lifecycleResponse.status,200);
const lifecycle=await lifecycleResponse.json();const {claimRaw}=await inspectProof(lifecycle);
const own=await liveAudit(lifecycle.market);await verifyReceipt(own);
assert.equal(own.mode,'live');assert.equal(own.market.authority,lifecycle.authority);
assert.equal(own.verdict.status,'match');assert.equal(own.actual,'YES');assert.ok(own.chain.slot>=lifecycle.steps.claim.slot);
console.log('Verified owned market, four finalized transactions and '+claimRaw+' raw mUSDC payout.');
