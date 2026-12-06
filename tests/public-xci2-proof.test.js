import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {build} from 'esbuild';
import {Keypair,TransactionInstruction,PublicKey} from '@solana/web3.js';
import bs58 from 'bs58';
import protocol from '../scripts/lifecycle/protocol.cjs';
import {makeTransaction} from '../scripts/xci2/public-transport.mjs';
import {publicPacket} from '../scripts/xci2/public-run.mjs';
import {claimWinnings,createMarket,keysFor,tradeSide} from '../scripts/xci2/instructions.mjs';
import {readPublicXci2Rpc,refetchPublicXci2Lifecycle} from '../scripts/verify-public-xci2.mjs';
import {COLLATERAL_MINT,DEVNET_GENESIS,PROGRAM_ID,TOKEN_PROGRAM} from '../src/chain.js';
import {PUBLIC_XCI2_SCHEMA,verifyPublicXci2Lifecycle} from '../src/public-xci2-proof.js';
import {parseGuardRule,prepareGuardInstruction} from '../src/settlement-guard.js';

// Entirely synthetic test. Signatures use an ephemeral key and a synthetic blockhash.
// The data never leaves this process, has no public finality and is never shipped as evidence.
const template=JSON.parse(await readFile(new URL('../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json',import.meta.url)));
const signer=Keypair.generate(), marketId=template.market.marketId;
const k=keysFor(signer.publicKey,BigInt(marketId),protocol.MINT), pub=k.authority.toBase58();
const rule=parseGuardRule('XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30');
const minute=rule.timestamp;
const bank=(raw,bankTime)=>({raw,bankTime});
const price=side=>side==='YES'?'72.30':'72.24';

function raw(slot,resolved,side,claimed) {
  const copy=structuredClone(template.raw);
  copy.accounts.context.slot=slot;
  const bytes=copy.accounts.value.map(info=>Buffer.from(info.data[0],'base64'));
  signer.publicKey.toBuffer().copy(bytes[0],8);
  bytes[0].fill(0,315,379);bytes[0].write(rule.name,315,'ascii');
  bytes[0].writeBigInt64LE(BigInt(minute-240),176);bytes[0].writeBigInt64LE(BigInt(minute+60),184);
  bytes[0][312]=Number(resolved);bytes[0][313]=resolved?(side==='YES'?1:2):0;
  const paid=side==='YES'?9000000n:8000000n;
  bytes[1].writeBigUInt64LE(59800000n-(claimed?paid:0n),64);
  bytes[2].writeBigUInt64LE(claimed?0n:9000000n,36);bytes[3].writeBigUInt64LE(claimed?0n:8000000n,36);
  bytes.forEach((value,i)=>{copy.accounts.value[i].data[0]=value.toString('base64');});
  return copy;
}

async function fixture(side='NO') {
  const earlyBank=bank(raw(13,false,side,false),minute-180);
  const wrongBank=bank(raw(14,false,side,false),minute+62);
  const pre=bank(raw(15,false,side,false),minute+63);
  const post=bank(raw(17,true,side,false),minute+65),postClaim=bank(raw(19,true,side,true),minute+67);
  async function guard(b,proposal) {
    const fetchImpl=async(url,request={})=>{
      if (request.method==='POST') {
        const {id,method}=JSON.parse(request.body);
        const result={getGenesisHash:DEVNET_GENESIS,getMultipleAccounts:b.raw.accounts,getBlockTime:b.bankTime}[method];
        return Response.json({jsonrpc:'2.0',id,result});
      }
      const c=price(side),candle={start:String(minute),low:'72.00',high:'73.00',open:'72.11',close:c,volume:'3'};
      const body=new URL(url).hostname==='api.coinbase.com'?JSON.stringify({candles:[candle]}):'[['+minute+',72.00,73.00,72.11,'+c+',3]]';
      return new Response(body,{headers:{Date:new Date((minute+61)*1000).toUTCString()}});
    };
    return prepareGuardInstruction({marketAddress:k.market.toBase58(),authority:pub,proposedSide:proposal,expectedName:rule.name},
      {rpcUrl:'https://synthetic.invalid',fetchImpl,now:b.bankTime*1000});
  }
  const early={...earlyBank,decision:await guard(earlyBank,side)};
  const wrongSide={...wrongBank,decision:await guard(wrongBank,side==='NO'?'YES':'NO')};
  const ready=await guard(pre,side);
  const ix=new TransactionInstruction({programId:protocol.PROGRAM,keys:ready.instruction.keys.map(x=>({...x,pubkey:new PublicKey(x.pubkey)})),
    data:Buffer.from(ready.instruction.dataHex,'hex')});
  const stages={
    create:[createMarket(k,BigInt(marketId),minute+60,rule.name),10,minute-240],
    buyYes:[tradeSide(k,'YES',true),11,minute-220],
    buyNo:[tradeSide(k,'NO',false),12,minute-200],
    resolve:[[ix],16,minute+64],
    claim:[[claimWinnings(k)],18,minute+66],
  };
  const gain=side==='YES'?9000000:8000000;
  const addresses={vault:[k.vault,k.mint,k.market],c:[k.collateral,k.mint,k.authority],
    yes:[k.userYes,k.yes,k.authority],no:[k.userNo,k.no,k.authority]};
  const balances={
    create:[{c:70000000},{c:20000000,vault:50000000}],
    buyYes:[{c:20000000,vault:50000000},{c:15050000,vault:54900000,yes:9000000,no:0}],
    buyNo:[{c:15050000,vault:54900000,yes:9000000,no:0},{c:10100000,vault:59800000,yes:9000000,no:8000000}],
    resolve:[{},{}],
    claim:[{c:10100000,vault:59800000,yes:9000000,no:8000000},{c:10100000+gain,vault:59800000-gain}]
  };
  const steps={};
  for (const [kind,[instructions,slot,blockTime]] of Object.entries(stages)) {
    const tx=makeTransaction(signer.publicKey,k.market.toBase58(),instructions);
    tx.sign(signer);
    const keys=tx.compileMessage().accountKeys, index=key=>keys.findIndex(x=>x.equals(key));
    function rows(data) {
      return Object.entries(data).map(([field,money])=>{
        const [address,mint,owner]=addresses[field];
        return {accountIndex:index(address),owner:owner.toBase58(),mint:mint.toBase58(),programId:TOKEN_PROGRAM,uiTokenAmount:{amount:String(money),decimals:6}};
      });
    }
    const meta={err:null,preTokenBalances:rows(balances[kind][0]),postTokenBalances:rows(balances[kind][1]),
      preBalances:keys.map(()=>10),postBalances:keys.map(()=>10),logMessages:['Program '+PROGRAM_ID+' success'],innerInstructions:[]};
    if (kind==='claim') {
      function spl(code,accounts,amount) {
        const data=Buffer.alloc(amount===undefined?1:9);
        data[0]=code;if (amount!==undefined)data.writeBigUInt64LE(BigInt(amount),1);
        return {accounts:accounts.map(index),programIdIndex:index(k.token),data:bs58.encode(data),stackHeight:2};
      }
      meta.innerInstructions=[{index:1,instructions:[spl(3,[k.vault,k.collateral,k.market],gain),
        spl(8,[k.userYes,k.yes,k.authority],9000000),spl(8,[k.userNo,k.no,k.authority],8000000),
        spl(9,[k.userYes,k.authority,k.authority]),spl(9,[k.userNo,k.authority,k.authority])]}];
      meta.postBalances[index(k.userYes)]=0;meta.postBalances[index(k.userNo)]=0;
    }
    steps[kind]={slot,blockTime,signature:bs58.encode(tx.signature),transaction:[tx.serialize().toString('base64'),'base64'],meta};
  }
  return {schema:PUBLIC_XCI2_SCHEMA,cluster:'devnet',genesisHash:DEVNET_GENESIS,programId:PROGRAM_ID,mint:COLLATERAL_MINT,
    authority:pub,market:k.market.toBase58(),marketId,ruleName:rule.name,observationMinuteUTC:rule.minuteUTC,
    expectedSide:side,early,wrongSide,ready,post,postClaim,steps,payoutRaw:String(gain)};
}

test('synthetic signed YES and NO runs verify offline without claiming RPC inclusion',async()=>{
  for (const side of ['YES','NO']) {
    const packet=await fixture(side);
    assert.deepEqual(publicPacket(packet),packet, 'runner export and verifier contract');
    const result=await verifyPublicXci2Lifecycle(packet);
    assert.deepEqual(result.steps.map(s=>s.kind),['create','buyYes','buyNo','resolve','claim']);
    assert.equal(result.expectedSide,side);assert.equal(result.mode,'captured');assert.equal(result.payoutRaw,packet.payoutRaw);
  }
});

test('rejects altered public environment, HOLDs, signatures, source, ordering, payout, burn and final state',async()=>{
  const packet=await fixture();
  for (const mutate of [
    p=>{p.cluster='local-validator';},p=>{p.genesisHash=PROGRAM_ID;},p=>{p.mint=PROGRAM_ID;},
    p=>{p.expectedSide='YES';},p=>{p.early.decision.instruction={};},p=>{p.wrongSide.decision.code='READY';},
    p=>{p.wrongSide.raw=structuredClone(p.post.raw);},p=>{p.ready.proof.pre.raw.runtime='litesvm';},
    p=>{p.steps.create.blockTime=minute+1;},
    p=>{p.early.bankTime=minute; p.early.decision.bankTime=minute; p.early.decision.asOf=new Date(minute*1000).toISOString();},p=>{p.post.raw.accounts.context.slot=p.steps.claim.slot+1;},
    p=>{p.steps.resolve.transaction[0]=p.steps.create.transaction[0];},p=>{p.steps.resolve.signature=p.steps.buyNo.signature;},
    p=>{p.steps.resolve.meta.err={custom:1};},p=>{p.ready.proof.sources[0].candle.close='72.99';},
    p=>{p.ready.proof.sources[0].providerHttpDate=new Date((p.steps.resolve.blockTime+1)*1000).toISOString();},
    p=>{p.payoutRaw='9999999';},p=>{p.steps.claim.meta.postTokenBalances[0].uiTokenAmount.amount='9999999';},
    p=>{p.steps.claim.meta.preTokenBalances.push(p.steps.claim.meta.preTokenBalances[0]);},
    p=>{p.steps.claim.meta.innerInstructions[0].instructions.shift();},
    p=>{p.postClaim.raw=p.post.raw;},p=>{p.postClaim.bankTime=p.steps.create.blockTime;},
  ]) {const p=structuredClone(packet);mutate(p);await assert.rejects(verifyPublicXci2Lifecycle(p),undefined,String(mutate));}
});

test('mocked finalized RPC must separately attest every wire transaction, metadata and bank time',async()=>{
  const p=await fixture();
  const banks=[p.early,p.wrongSide,p.ready.proof.pre,p.post,p.postClaim];
  const calls=[];
  const request=async(method,params)=>{
    calls.push([method,params]);
    if (method==='getGenesisHash') return DEVNET_GENESIS;
    if (method==='getBlockTime') return banks.find(b=>b.raw.accounts.context.slot===params[0]).bankTime;
    assert.deepEqual(params[1],{commitment:'finalized',encoding:'base64',maxSupportedTransactionVersion:0});
    return structuredClone(Object.values(p.steps).find(s=>s.signature===params[0]));
  };
  assert.equal((await refetchPublicXci2Lifecycle(p,request)).mode,'live');
  assert.equal(calls.filter(([m])=>m==='getTransaction').length,5);
  await assert.rejects(refetchPublicXci2Lifecycle(p,async(m,args)=>{
    const current=await request(m,args);
    if (m==='getTransaction' && args[0]===p.steps.claim.signature) current.meta.postTokenBalances=[];
    return current;
  }),/finalized postTokenBalances/);
});

test('browser replays a full public packet without a wallet, global fetch, process or Buffer',async()=>{
  const entry=fileURLToPath(new URL('../src/public-xci2-proof.js',import.meta.url));
  const sdk=fileURLToPath(new URL('../src/guard-sdk-browser.js',import.meta.url));
  const bundle=await build({entryPoints:[entry],alias:{'@solana/web3.js':sdk},bundle:true,write:false,
    format:'iife',globalName:'review',platform:'browser',target:'es2022'});
  const context={TextEncoder,TextDecoder,URL,URLSearchParams,Response,DataView,ArrayBuffer,Uint8Array,crypto,btoa,atob,setTimeout,clearTimeout};
  context.self=context;context.window=context;
  runInNewContext(bundle.outputFiles[0].text,context);
  const p=await fixture('YES');
  const expected=await verifyPublicXci2Lifecycle(p);
  assert.deepEqual(JSON.parse(JSON.stringify(await context.review.verifyPublicXci2Lifecycle(p))),expected);
});

test('live verifier honors bounded rate-limit retries without replaying transactions to the network',async()=>{
  let calls=0;
  const delays=[];
  const fetchImpl=async(_url,options)=>{
    assert.deepEqual(JSON.parse(options.body),{jsonrpc:'2.0',id:1,method:'getGenesisHash',params:[]});
    if (++calls===1) return new Response('rate limited',{status:429,headers:{'Retry-After':'2'}});
    return Response.json({jsonrpc:'2.0',id:1,result:DEVNET_GENESIS});
  };
  assert.equal(await readPublicXci2Rpc('getGenesisHash',[],{fetchImpl,wait:ms=>delays.push(ms)}),DEVNET_GENESIS);
  assert.deepEqual(delays,[2000]);assert.equal(calls,2);
});
