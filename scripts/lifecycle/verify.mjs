import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {ComputeBudgetProgram,PublicKey,Transaction} from '@solana/web3.js';
import bs58 from 'bs58';
import protocol from './protocol.cjs';
import {DEVNET_GENESIS,RPC_URL,readMarket,verifyRawMarket} from '../../src/chain.js';
import {auditMarketRule} from '../../src/rules.js';

const stages=['create','trade','resolve','claim'];
const {PROGRAM,MINT,RULE,marketKeys,initialize,buy,resolveYes,claim}=protocol;
const expectedIx=(name,keys,id,end)=>({create:()=>initialize(keys,id,end),trade:()=>buy(keys),resolve:()=>[resolveYes(keys)],claim:()=>[claim(keys)]})[name]();
function token(record,message,side,address,mint,owner,allowNew=false){
  const pos=message.accountKeys.findIndex(k=>k.equals(address));
  assert.ok(pos>=0,'Missing token account in signed message');
  const row=record[side].find(x=>x.accountIndex===pos);
  if(!row && allowNew)return 0n;
  assert.ok(row,'Missing token balance');assert.equal(row.mint,mint.toBase58());assert.equal(row.owner,owner.toBase58());
  assert.equal(row.uiTokenAmount.decimals,6);assert.match(row.uiTokenAmount.amount,/^(0|[1-9][0-9]*)$/);
  return BigInt(row.uiTokenAmount.amount);
}
function delta(record,msg,address,mint,owner,newAccount=false){
  return token(record,msg,'postTokenBalances',address,mint,owner)-token(record,msg,'preTokenBalances',address,mint,owner,newAccount);
}
export async function inspectProof(proof){
  assert.equal(proof.schema,'xcapital.lifecycle/1');assert.equal(proof.genesisHash,DEVNET_GENESIS);
  assert.equal(proof.programId,PROGRAM.toBase58());assert.equal(proof.collateralMint,MINT.toBase58());assert.equal(proof.name,RULE);
  const a=marketKeys(new PublicKey(proof.authority),proof.marketId);assert.equal(a.market.toBase58(),proof.market);
  const market=await verifyRawMarket(proof.finalAccount);
  assert.equal(market.authority,proof.authority);assert.equal(market.address,proof.market);assert.equal(market.marketId,String(proof.marketId));
  assert.equal(market.name,RULE);assert.ok(market.resolved && market.winningSide===1 && market.checks.every(c=>c.ok));
  let prior=0,tradeTokens,claimed;const signatures=new Set();
  for(const name of stages){
    const r=proof.steps[name];
    assert.ok(r && Number.isSafeInteger(r.slot) && r.slot>prior && Number.isSafeInteger(r.blockTime) && r.blockTime>0,'Missing or unordered finalized stage');
    assert.equal(r.err,null);assert.ok(!signatures.has(r.signature));signatures.add(r.signature);
    const tx=Transaction.from(Buffer.from(r.wire,'base64'));
    assert.equal(tx.feePayer.toBase58(),proof.authority);assert.equal(bs58.encode(tx.signature),r.signature);
    assert.ok(tx.verifySignatures(),'Invalid Ed25519 signature');
    const expected=new Transaction({feePayer:a.authority,recentBlockhash:tx.recentBlockhash}).add(
      ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),...expectedIx(name,a,proof.marketId,market.endTs));
    assert.deepEqual(tx.serializeMessage(),expected.serializeMessage(),name+' instruction, accounts or arguments differ from the expected transaction');
    const msg=tx.compileMessage();
    if(name==='create'){
      assert.equal(delta(r,msg,a.vault,MINT,a.market,true),50000000n);
      assert.equal(delta(r,msg,a.collateral,MINT,a.authority),-50000000n);
    }else if(name==='trade'){
      assert.ok(r.blockTime<market.endTs);tradeTokens=delta(r,msg,a.userYes,a.yes,a.authority,true);
      assert.ok(tradeTokens>=7500000n,'Swap output fell below the signed minimum');
      assert.equal(delta(r,msg,a.collateral,MINT,a.authority),-4950000n);
      assert.equal(delta(r,msg,a.vault,MINT,a.market),4900000n);
      assert.equal(delta(r,msg,a.dao,MINT,protocol.DAO),50000n);
    }else if(name==='resolve'){
      assert.ok(r.blockTime>=market.endTs,'Premature resolution');
    }else{
      claimed=delta(r,msg,a.collateral,MINT,a.authority);
      assert.equal(claimed,tradeTokens);assert.equal(delta(r,msg,a.vault,MINT,a.market),-claimed);
      assert.equal(token(r,msg,'preTokenBalances',a.userYes,a.yes,a.authority),claimed);
      // The program closes both outcome ATAs after burning the winning balance.
      const ix=r.innerInstructions.find(group=>group.index===1)?.instructions ?? [];
      const calls=ix.filter(item=>msg.accountKeys[item.programIdIndex].equals(a.token)).map(item=>({
        data:Buffer.from(bs58.decode(item.data)),keys:item.accounts.map(index=>msg.accountKeys[index].toBase58())
      }));
      const burn=calls.find(c=>c.data.length===9 && c.data[0]===8 && c.keys.join() === [a.userYes,a.yes,a.authority].map(k=>k.toBase58()).join());
      assert.ok(burn && burn.data.readBigUInt64LE(1)===claimed,'Winning-token burn mismatch');
      for(const ata of [a.userYes,a.userNo]){
        const index=msg.accountKeys.findIndex(k=>k.equals(ata));
        assert.equal(r.postBalances[index],0);
        assert.ok(!r.postTokenBalances.some(row=>row.accountIndex===index));
        assert.ok(calls.some(c=>c.data.length===1 && c.data[0]===9 && c.keys.join()===[ata,a.authority,a.authority].map(k=>k.toBase58()).join()),'Missing SPL account closure');
      }
    }
    prior=r.slot;
  }
  assert.ok(market.slot>=prior);
  const evidence=proof.ruleEvidence;assert.equal(evidence.rule?.name,RULE);assert.equal(evidence.expected,'YES');
  assert.equal(evidence.sources.length,2);
  assert.deepEqual(evidence.sources.map(s=>s.name),['mempool.space','Blockstream']);
  assert.ok(evidence.sources.every(s=>!s.error && s.txCount===3050 && s.confirmations>=6 && /^[a-f0-9]{64}$/.test(s.hash)));
  assert.equal(evidence.sources[0].hash,evidence.sources[1].hash);
  if(proof.claimRaw!==undefined)assert.equal(proof.claimRaw,String(claimed));
  return {claimRaw:String(claimed),tradeOutputRaw:String(tradeTokens),expiry:market.endTs,finalSlot:market.slot};
}
async function rpc(method,params=[]){
  const r=await fetch(RPC_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200);const packet=await r.json();assert.ok(!packet.error && packet.result!=null,method+' unavailable');return packet.result;
}
export async function verifyLifecycle(input,ruleEvidence){
  assert.equal(await rpc('getGenesisHash'),DEVNET_GENESIS);
  const steps={};
  for(const name of stages){
    const signature=typeof input.steps[name]==='string'?input.steps[name]:input.steps[name].signature;
    const tx=await rpc('getTransaction',[signature,{commitment:'finalized',encoding:'base64',maxSupportedTransactionVersion:0}]);
    assert.ok(tx && tx.transaction[1]==='base64' && tx.meta?.err===null);
    steps[name]={signature,slot:tx.slot,blockTime:tx.blockTime,wire:tx.transaction[0],err:tx.meta.err,
      preTokenBalances:tx.meta.preTokenBalances,postTokenBalances:tx.meta.postTokenBalances,
      ...(name==='claim'?{innerInstructions:tx.meta.innerInstructions,postBalances:tx.meta.postBalances}:{})};
  }
  const account=await readMarket(input.market);
  const proof={schema:'xcapital.lifecycle/1',genesisHash:DEVNET_GENESIS,programId:PROGRAM.toBase58(),collateralMint:MINT.toBase58(),
    market:input.market,authority:input.authority,marketId:input.marketId,name:input.name,steps,finalAccount:account.raw,
    ruleEvidence:ruleEvidence || await auditMarketRule({name:input.name,resolved:true,winningSide:1})};
  return {...proof,...await inspectProof(proof)};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try {
    const file=process.argv.slice(2).find(a=>a!=='--live') || fileURLToPath(new URL('../../public/evidence/lifecycle.json',import.meta.url));
    const saved=JSON.parse(await readFile(file,'utf8'));const offline=await inspectProof(saved);
    if(process.argv.includes('--live')){
      const live=await verifyLifecycle(saved);assert.equal(live.claimRaw,offline.claimRaw);
      for(const name of stages)assert.deepEqual(saved.steps[name],live.steps[name],name+' differs from finalized RPC evidence');
      assert.equal(live.ruleEvidence.sources[0].hash,saved.ruleEvidence.sources[0].hash);
      console.log('Finalized transactions, payout and Bitcoin evidence matched the public sources.');
    }
    console.log(JSON.stringify({market:saved.market,...offline}));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
