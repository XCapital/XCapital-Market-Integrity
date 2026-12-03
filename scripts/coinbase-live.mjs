import assert from 'node:assert/strict';
import {verifyReceipt} from './verify.mjs';

const origin=new URL(process.argv[2] || 'https://xcapital-market-integrity.skyguyeth.chatgpt.site');
for (const [market,expected] of [
  ['EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw','corroborated'],
  ['8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ','ambiguous'],
]) {
  const url=new URL('/api/audit',origin);url.search=new URLSearchParams({market,mode:'live'});
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(60000)});
  assert.equal(response.status,200);const report=await response.json();
  assert.equal(report.mode,'live');assert.equal(report.market.address,market);
  assert.ok(Math.abs(Date.now()-Date.parse(report.chain.observedAt))<360000,'Solana observation exceeded the live cache window');
  for(const name of ['Coinbase Exchange','Coinbase Advanced Trade']) {
    const source=report.evidence.find(s=>s.name===name);
    assert.ok(source,name);assert.equal(source.error,null,name+' returned '+source.error);
    assert.ok(source.previous && source.candle,name+' omitted a candle');
  }
  await verifyReceipt(report);assert.equal(report.verdict.status,expected);
  console.log(JSON.stringify({market,verdict:expected,slot:report.chain.slot,observedAt:report.chain.observedAt,evidenceCheckedAt:report.evidenceCheckedAt,sourceErrors:0}));
}
