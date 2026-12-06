import assert from 'node:assert/strict';
import test from 'node:test';
import {Keypair,Transaction} from '@solana/web3.js';
import {claimAmount} from '../scripts/xci2/public-run.mjs';
import {approvedInstruction,fundingGate,recordStep} from '../scripts/xci2/public-transport.mjs';
import {COLLATERAL_MINT,DEVNET_GENESIS,PROGRAM_ID} from '../src/chain.js';
import protocol from '../scripts/lifecycle/protocol.cjs';

const ruleName='XCI2:CB:SOL-USD:1M:CLOSE:20261205T2253Z:GE:56.69';
test('two-sided public funding gate covers signer fees/rent and both gross trades',()=>{
  assert.equal(fundingGate({lamports:22185475,collateralRaw:'1954560989'}),false);
  assert.equal(fundingGate({lamports:50000000,collateralRaw:'55000000'}),false);
  assert.equal(fundingGate({lamports:50000000,collateralRaw:'60000000'}),true);
});
test('the signed resolution builder binds official devnet scope, keys, direction and exact policy',()=>{
  const authority=Keypair.generate().publicKey.toBase58(),market=Keypair.generate().publicKey.toBase58();
  const ready={authority,marketAddress:market,mode:'live',decision:'READY',code:'READY',rule:{name:ruleName},proof:{scope:'public-devnet'},
    proposedSide:'NO',expectedSide:'NO',instruction:{programId:PROGRAM_ID,dataHex:'9b1750ad2e4a17ef01',keys:[{pubkey:authority,isSigner:true,isWritable:false},{pubkey:market,isSigner:false,isWritable:true}]}};
  assert.equal(approvedInstruction(ready,authority,market,ruleName).data[8],1);
  for(const altered of [{...ready,proof:{scope:'local-validator'}},{...ready,marketAddress:authority},{...ready,proposedSide:'YES'},
    {...ready,instruction:{...ready.instruction,dataHex:'9b1750ad2e4a17ef00'}}])
    assert.throws(()=>approvedInstruction(altered,authority,market,ruleName));
});
test('public claim counts the devnet operator collateral delta and rejects an uncredited claim',()=>{
  const row=amount=>({accountIndex:2,owner:'operator',mint:COLLATERAL_MINT,uiTokenAmount:{decimals:6,amount}});
  const record={meta:{preTokenBalances:[row('1000000')],postTokenBalances:[row('11234567')]}};
  assert.equal(claimAmount(record,'operator'),'10234567');
  record.meta.postTokenBalances=[row('1000000')];
  assert.throws(()=>claimAmount(record,'operator'));
});
test('transport recovers an ambiguous accepted transaction from finalized history without another submission',async t=>{
  const payer=Keypair.generate(),keys=protocol.marketKeys(payer.publicKey,43123);
  const journal={steps:{},signed:{}};
  const instructions=[protocol.claim(keys)];
  let broadcasts=0,accepted=null;
  const saved=[];
  t.mock.method(globalThis,'fetch',async (_url,opts)=>{
    const {method,params}=JSON.parse(opts.body);
    const reply=result=>Response.json({jsonrpc:'2.0',id:1,result});
    if(method==='getGenesisHash') return reply(DEVNET_GENESIS);
    if(method==='getLatestBlockhash') return reply({value:{blockhash:keys.market.toBase58(),lastValidBlockHeight:500}});
    if(method==='getTransaction') return reply(accepted);
    if(method==='getSignatureStatuses') return reply({value:[null]});
    if(method==='getBlockHeight') return reply(490);
    if(method==='sendTransaction') {
      broadcasts++;
      assert.equal(saved.at(-1).signed.claim.wire,params[0]);
      assert.ok(Transaction.from(Buffer.from(params[0],'base64')).verifySignatures());
      accepted={transaction:[params[0],'base64'],slot:100,blockTime:1796511245,meta:{err:null}};
      throw Error('Connection interrupted after acceptance');
    }
    throw Error('Unexpected mocked RPC method '+method);
  });
  const options={payer,journal,name:'claim',instructions,save:async()=>saved.push(structuredClone(journal))};
  await assert.rejects(recordStep(options),/Connection interrupted/);
  assert.equal(journal.steps.claim,undefined);
  await recordStep(options);
  assert.equal(broadcasts,1);
  assert.deepEqual(journal.steps.claim.transaction,accepted.transaction);
  assert.equal(journal.steps.claim.signature,journal.signed.claim.signature);
});

test('a natural YES and a natural NO both retain the contrary HOLD before the correct READY',async()=>{
  const {captureProposals}=await import('../scripts/xci2/public-run.mjs');
  for(const expectedSide of ['YES','NO']) {
    let slot=100;
    const observe=async({proposedSide})=>{
      const correct=proposedSide===expectedSide;
      return {raw:{accounts:{context:{slot:++slot}}},bankTime:1800000000,decision:{slot,expectedSide,proposedSide,
        rule:{name:ruleName},code:correct?'READY':'SIDE_MISMATCH',instruction:correct?{}:null,observations:[{close:'56.47'}]}};
    };
    const {ready,wrongSide}=await captureProposals({},observe);
    assert.equal(ready.expectedSide,expectedSide);
    assert.equal(wrongSide.decision.code,'SIDE_MISMATCH');
    assert.notEqual(wrongSide.decision.proposedSide,expectedSide);
    assert.ok(wrongSide.decision.slot<ready.slot);
  }
});
