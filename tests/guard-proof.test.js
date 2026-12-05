import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {transform} from 'esbuild';
import {browserModule} from '../scripts/browser-registry.mjs';
import {Keypair, PublicKey, Transaction, TransactionInstruction} from '@solana/web3.js';
import bs58 from 'bs58';
import {PROGRAM_ID, COLLATERAL_MINT} from '../src/chain.js';
import {prepareGuardInstruction, parseGuardRule, readGuardSources} from '../src/settlement-guard.js';
import {GUARD_PROOF_SCHEMA, verifyGuardProof} from '../src/guard-proof.js';

// Synthetic signed fixture: no request or transaction leaves the test process.
const base = JSON.parse(await readFile(new URL('../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json',import.meta.url)));
const signer = Keypair.generate();
const name = 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
const rule = parseGuardRule(name);
const end = rule.timestamp + 60;
const market = base.market.address;
const when = new Date((end + 4) * 1000).toUTCString();
async function candles(url) {
  const advanced = new URL(url).hostname === 'api.coinbase.com';
  const body = advanced ? JSON.stringify({candles:[{start:String(rule.timestamp),low:'72.00',high:'73.00',open:'72.11',close:'72.24',volume:'3'}]})
    : '[[' + rule.timestamp + ',72.00,73.00,72.11,72.24,3]]';
  return new Response(body,{headers:{Date:when}});
}
const sources = await readGuardSources(rule,{now:()=>Date.parse(when),fetchImpl:candles});
function raw(slot, resolved, local) {
  const copy = structuredClone(base.raw);
  copy.accounts.context.slot = slot;
  if (local) Object.assign(copy,{cluster:'local-validator',runtime:'litesvm',genesisHash:null,localCollateralMint:COLLATERAL_MINT});
  const bytes = Buffer.from(copy.accounts.value[0].data[0],'base64');
  bytes.set(signer.publicKey.toBytes(),8);
  bytes.fill(0,315,379); bytes.write(name,315,'ascii');
  bytes[312] = Number(resolved); bytes[313] = resolved ? 2 : 0;
  bytes.writeBigInt64LE(BigInt(rule.timestamp-240),176);bytes.writeBigInt64LE(BigInt(end),184);
  copy.accounts.value[0].data[0] = bytes.toString('base64');
  return copy;
}
function proof(local=true) {
  const authority = signer.publicKey.toBase58();
  const instruction = {name:'resolve_market',programId:PROGRAM_ID,encoding:'hex',dataHex:'9b1750ad2e4a17ef01',
    keys:[{pubkey:authority,isSigner:true,isWritable:false},{pubkey:market,isSigner:false,isWritable:true}]};
  const tx = new Transaction({recentBlockhash:base.market.address,feePayer:signer.publicKey}).add(new TransactionInstruction({
    programId:new PublicKey(PROGRAM_ID), keys:instruction.keys.map(k => ({...k,pubkey:new PublicKey(k.pubkey)})), data:Buffer.from(instruction.dataHex,'hex')}));
  tx.sign(signer);
  return {schema:GUARD_PROOF_SCHEMA,scope:local?'local-validator':'public-devnet',marketAddress:market,authority,ruleName:name,proposedSide:'NO',
    pre:{raw:raw(10,false,local),bankTime:end+4},sources:structuredClone(sources),instruction,
    post:{raw:raw(13,true,local),bankTime:end+6},settlement:{signature:bs58.encode(tx.signature),transaction:{slot:12,blockTime:end+5,
      transaction:[tx.serialize().toString('base64'),'base64'],meta:{err:null}}}};
}

test('arbitrary XCI2 pre-sign data and optional signed settlement are independently replayed offline', async () => {
  for (const local of [false,true]) {
    const packet=proof(local);
    const result=await verifyGuardProof(packet);
    assert.equal(result.scope,packet.scope);assert.equal(result.expectedSide,'NO');assert.equal(result.signedMatch,true);
    assert.equal(result.independentlyConfirmedOnChain,false);
    delete packet.post;delete packet.settlement;
    assert.equal((await verifyGuardProof(packet)).signedMatch,false);
  }
});

test('actual Guard API export shape replays after source responses disappear, including unchanged unsigned meta and price summaries', async () => {
  const saved=proof(false);
  const request = async (url, opts={}) => {
    if (opts.method !== 'POST') return candles(url);
    const {id,method}=JSON.parse(opts.body);
    const results={getGenesisHash:saved.pre.raw.genesisHash,getMultipleAccounts:saved.pre.raw.accounts,getBlockTime:saved.pre.bankTime};
    return Response.json({jsonrpc:'2.0', id, result:results[method]});
  };
  const exportFile=await prepareGuardInstruction({marketAddress:market,authority:saved.authority,proposedSide:'NO'},
    {now:Date.parse(when),fetchImpl:request,rpcUrl:'https://synthetic.invalid'});
  assert.equal(exportFile.decision,'READY',exportFile.reason);
  assert.equal((await verifyGuardProof(exportFile)).expectedSide,'NO');
  exportFile.slot++;
  await assert.rejects(verifyGuardProof(exportFile),/disagree/);
});

test('reject changed market, authority, side, cluster, source bytes, timing, transaction and post-state', async () => {
  const controls = [
    p=>{p.authority=PROGRAM_ID;},p=>{p.marketAddress=PROGRAM_ID;},p=>{p.proposedSide='YES';},p=>{p.ruleName=p.ruleName.replace('72.30','72.24');},
    p=>{p.scope='public-devnet';},p=>{p.pre.raw.localCollateralMint=PROGRAM_ID;},p=>{p.pre.bankTime=end-1;},
    p=>{p.sources[0].rawBody=p.sources[0].rawBody.replace('72.24','72.25');},p=>{p.sources[1].candle.close='72.25';},
    p=>{p.sources[1].providerHttpDate=new Date((end-1)*1000).toISOString();},p=>{p.sources[0].rawBody='[]';},
    p=>{p.sources[1]=p.sources[0];},p=>{p.instruction.dataHex='9b1750ad2e4a17ef00';},
    p=>{p.instruction.keys[1].isWritable=false;},p=>{p.settlement.signature=market;},p=>{p.settlement.transaction.slot=p.pre.raw.accounts.context.slot;},
    p=>{p.settlement.transaction.meta.err='failed';},p=>{p.post.raw=structuredClone(p.pre.raw);},
    p=>{p.settlement.transaction.transaction[0]=p.settlement.transaction.transaction[0].slice(0,-4);},
    p=>{delete p.post;},p=>{p.early={raw:p.pre.raw,bankTime:end-1};},
    p=>{
      const wire=Buffer.from(p.settlement.transaction.transaction[0],'base64');
      wire[1]^=1;
      p.settlement.signature=bs58.encode(wire.subarray(1,65));
      p.settlement.transaction.transaction[0]=wire.toString('base64');
    },
    p=>{
      const tx=Transaction.from(Buffer.from(p.settlement.transaction.transaction[0],'base64'));
      tx.instructions[0].data[8]=0;
      tx.sign(signer);
      p.settlement.signature=bs58.encode(tx.signature);
      p.settlement.transaction.transaction[0]=tx.serialize().toString('base64');
    }
  ];
  for (const change of controls) {const p=proof();change(p);await assert.rejects(verifyGuardProof(p),undefined,String(change));}
});

test('shipped local execution binds its signed creation to the rule and its signed claim to the captured payout', async () => {
  const file = new URL('../public/evidence/xci2-lifecycle.json',import.meta.url);
  const p = JSON.parse(await readFile(file,'utf8'));
  const checked = await verifyGuardProof(p);
  assert.equal(checked.scope,'local-validator');
  assert.equal(checked.signedCreation,true);
  assert.equal(checked.signedMatch,true);
  assert.equal(checked.signedClaim,true);
  assert.equal(checked.tradeCount,2);
  assert.equal(checked.claimRaw,p.payoutRaw);
  assert.equal(checked.independentlyConfirmedOnChain,false);

  // Run the actual browser bundle without process, Buffer, fetch or a wallet.
  const root=fileURLToPath(new URL('../',import.meta.url));
  const esm=await browserModule(root,'guard-proof.js');
  const {code}=await transform(esm.toString(),{format:'iife',globalName:'offlineProof'});
  const context={TextEncoder,TextDecoder,URL,URLSearchParams,Response,DataView,ArrayBuffer,Uint8Array,crypto,btoa,atob,setTimeout,clearTimeout};
  context.window=context;context.self=context;
  runInNewContext(code,context);
  const browser=await context.offlineProof.verifyGuardProof(p);
  assert.deepEqual(JSON.parse(JSON.stringify(browser)),checked);

  const changedPayout = structuredClone(p);
  changedPayout.steps.claim.balances.after.collateral = String(BigInt(changedPayout.steps.claim.balances.after.collateral)+1n);
  await assert.rejects(verifyGuardProof(changedPayout),/payout|balance/i);
  await assert.rejects(context.offlineProof.verifyGuardProof(changedPayout),/payout|balance/i);
  const missingTrade = structuredClone(p);
  delete missingTrade.steps.buyNo;
  await assert.rejects(verifyGuardProof(missingTrade),/both trades|lifecycle/i);
  const changedRule = structuredClone(p);
  // Rewriting every unsigned account/decision to an easier same-side rule still conflicts
  // with the exact rule in the signed initialize_market message.
  const replacement = p.ruleName.replace(/:GE:[\d.]+$/, p.proposedSide==='YES' ? ':GE:0.01' : ':GE:999999.99');
  changedRule.ruleName=replacement;
  for(const key of ['pre','created','early','post','postClaim']) {
    const account=changedRule[key].raw.accounts.value[0];
    const bytes=Buffer.from(account.data[0],'base64');
    bytes.fill(0,315,379); bytes.write(replacement,315,'ascii'); account.data[0]=bytes.toString('base64');
  }
  for (const decision of [changedRule.ready,changedRule.early.decision,changedRule.wrongSide].filter(Boolean)) decision.rule=parseGuardRule(replacement);
  await assert.rejects(verifyGuardProof(changedRule),/Signed creation/);
});
