import {test} from 'node:test';
import assert from 'node:assert/strict';
import source from '../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json' with {type:'json'};
import {prepareGuardInstruction,prepareLocalGuardInstruction} from '../src/settlement-guard.js';
import {directoryView} from '../src/directory-view.js';
import {verifyRawMarket} from '../src/chain.js';
import {auditAccount} from '../src/audit.js';
import {verifyReceipt} from '../src/replay.js';
import {GUARD_AUDIT_SCHEMA,receiptDigest,SCHEMA} from '../src/receipt.js';
import {reviewNote} from '../public/review-note.js';

const name='XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
const minute=source.rule.timestamp;
const after=(minute+65)*1000;

// These modified account bytes exercise the adapter in memory. They are never published as market evidence.
async function account(side=2,start=minute-60) {
  const raw=structuredClone(source.raw);
  const bytes=Buffer.from(raw.accounts.value[0].data[0],'base64');
  bytes.fill(0,315,379);
  bytes.write(name,315,'ascii');
  bytes[312]=Number(side!==0);bytes[313]=side;
  bytes.writeBigInt64LE(BigInt(start),176);
  bytes.writeBigInt64LE(BigInt(minute),184);
  raw.accounts.value[0].data[0]=bytes.toString('base64');
  const result=await verifyRawMarket(raw);
  result.verifiedAt=new Date(after).toISOString();
  return result;
}
function sources(exchange='72.29999999',advanced=exchange,date=after) {
  return async url=>{
    const body=url.startsWith('https://api.exchange.coinbase.com/')
      ? '[['+minute+',72.00,73.00,72.11,'+exchange+',1.002]]'
      : JSON.stringify({candles:[{start:String(minute),low:'72.00',high:'73.00',open:'72.11',close:advanced,volume:'1.002'}]});
    return new Response(body,{headers:{Date:new Date(date).toUTCString()}});
  };
}
async function rehash(receipt) {
  const {digest,...payload}=receipt;
  return {...payload,digest:await receiptDigest(payload)};
}
test('an exact XCI2 name is discoverable and its post-settlement receipt replays from exact archived Coinbase bytes',async()=>{
  for(const [side,exchange,status,expected] of [[2,'72.29999999','match','NO'],[1,'72.30','match','YES'],[2,'72.30000001','mismatch','YES'],[0,'72.24','unresolved','NO']]){
    const market=await account(side);
    const directory=directoryView({markets:[market,{...market,address:'other',name:name+'?'}],observedAt:market.verifiedAt},'live');
    assert.equal(directory.supportedTotal,1);
    const receipt=await auditAccount(market,{now:after,fetchImpl:sources(exchange)});
    assert.equal(receipt.schema,GUARD_AUDIT_SCHEMA);
    assert.equal(receipt.market.bound,true);assert.equal(receipt.market.reference,false);
    assert.equal(receipt.ruleStatus,status);assert.equal(receipt.expected,expected);
    assert.equal((await verifyReceipt(receipt)).verdict.status,status);
    assert.match(reviewNote(receipt),/Bound on-chain rule: XCI2/);
    const saved=receipt.evidence.find(s=>s.name==='Coinbase Exchange');
    assert.ok(saved.rawBody.includes(exchange));assert.equal(saved.candle.close,exchange);
    saved.candle.close='73.00';
    await assert.rejects(verifyReceipt(await rehash(receipt)),/does not match replayed/);
  }
});
test('XCI2 account audits abstain for unfinished windows, retrospective creation, missing upstream time or conflicting closes',async()=>{
  const shouldNotRead=()=>{throw new Error('unexpected network request')};
  const market=await account();
  const early=await auditAccount(market,{now:(minute+59)*1000,fetchImpl:shouldNotRead});
  assert.equal(early.ruleStatus,'pending');assert.equal(early.expected,null);
  assert.equal((await verifyReceipt(early)).ruleStatus,'pending');
  assert.equal((await auditAccount(await account(2,minute),{now:after,fetchImpl:shouldNotRead})).expected,null);
  for(const [read,expected] of [[sources('72.3','72.29'),'source_conflict'],[sources('72.3','72.3',(minute+59)*1000),'unavailable']]){
    const receipt=await auditAccount(market,{now:after,fetchImpl:read});
    assert.equal(receipt.ruleStatus,expected);assert.equal(receipt.expected,null);
    assert.equal((await verifyReceipt(receipt)).ruleStatus,expected);
  }
});
test('a v1 unbound receipt from the original rule set still replays after adding XCI2 recognition',async()=>{
  const receipt=await auditAccount(await account(),{legacyRules:true,fetchImpl:sources(),now:after});
  assert.equal(receipt.schema,SCHEMA);assert.equal(receipt.market.bound,false);
  assert.equal((await verifyReceipt(receipt)).ruleStatus,'unbound');
  receipt.schema=GUARD_AUDIT_SCHEMA;
  await assert.rejects(verifyReceipt(await rehash(receipt)),/does not match replayed/);
});

test('a local validator account cannot become a public devnet workbench receipt',async()=>{
  const market=await account();
  await assert.rejects(auditAccount({...market,cluster:'local-validator'}),/devnet observation/);
  const local={...market,raw:{...market.raw,runtime:'litesvm'}};
  await assert.rejects(auditAccount(local),/devnet observation/);
});

test('local execution uses an explicit account reader and emits a scoped replay packet; the public entry ignores that reader',async()=>{
  const market=await account(0);
  const localRaw={...market.raw,cluster:'local-validator',runtime:'litesvm',genesisHash:null,localCollateralMint:market.collateralMint};
  const input={marketAddress:market.address,authority:market.authority,proposedSide:'NO',expectedName:name};
  const reads=[];
  const opts={now:after,localBankTime:after/1000,readLocalAccount:async address=>{reads.push(address);return localRaw},fetchImpl:sources()};
  const ready=await prepareLocalGuardInstruction(input,opts);
  assert.equal(ready.decision,'READY',ready.reason);assert.equal(ready.mode,'local-svm');
  assert.equal(ready.proof.scope,'local-validator');assert.deepEqual(ready.proof.pre.raw,localRaw);
  assert.equal(ready.proof.pre.bankTime,after/1000);assert.deepEqual(ready.proof.instruction,ready.instruction);
  assert.ok(ready.proof.sources.every(source=>typeof source.rawBody==='string' && source.providerHttpDate===new Date(after).toISOString()));
  const live=await prepareGuardInstruction(input,{...opts,fetchImpl:async()=>{throw new Error('RPC unavailable')}});
  assert.equal(live.decision,'HOLD');assert.equal(live.mode,'live');assert.equal(live.instruction,null);
  assert.equal(live.proof,undefined);assert.deepEqual(reads,[market.address]);
});
