import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchDirectory} from '../src/registry-client.js';
import {DEVNET_GENESIS,PROGRAM_ID} from '../src/chain.js';
import archive from '../public/evidence/pm-amm-devnet-market.json' with {type:'json'};

const {raw}=archive;
const account=raw.accounts.value[0];
const compact=Buffer.from(account.data[0],'base64').subarray(176,379).toString('base64');
const row={pubkey:raw.address,account:{...account,space:443,data:[compact,'base64']}};
const captured={scope:'full',mode:'captured',commitment:'finalized',genesisHash:DEVNET_GENESIS,programId:PROGRAM_ID,
  observedAt:'2026-12-02T00:00:00Z',slot:1,featuredAddress:raw.address,total:1,markets:[{address:raw.address}]};
const offline=async()=>{throw new Error('RPC offline');};
const rpc=genesis=>async(url,request)=>{
  assert.equal(url,'https://api.devnet.solana.com');
  const {method,id}=JSON.parse(request.body);
  return Response.json({jsonrpc:'2.0',id,result:method==='getGenesisHash'?genesis:{context:{slot:2},value:[row]}});
};
test('complete live origin result avoids the second RPC',async()=>{
  const listing=await workbenchDirectory(async()=>({...captured,mode:'live'}),{fetchImpl:offline});
  assert.equal(listing.transport,'server');
});
test('captured directory stays visible until a separately verified browser read completes',async()=>{
  let shown;
  const listing=await workbenchDirectory(async()=>captured,{fetchImpl:rpc(DEVNET_GENESIS),onCapture:value=>{shown=value;}});
  assert.equal(shown,captured);assert.equal(listing.mode,'live');assert.equal(listing.transport,'browser-rpc');
  assert.equal(listing.slot,2);assert.equal(listing.markets[0].address,raw.address);assert.equal(listing.featuredAddress,raw.address);
});
test('unavailable origin can be recovered by a direct verified read',async()=>{
  assert.equal((await workbenchDirectory(offline,{fetchImpl:rpc(DEVNET_GENESIS)})).transport,'browser-rpc');
});
test('wrong-chain or unavailable responses cannot certify the release snapshot as live',async()=>{
  const listing=await workbenchDirectory(async()=>captured,{fetchImpl:rpc('wrong cluster')});
  assert.equal(listing.mode,'captured');assert.equal(listing.slot,1);
  await assert.rejects(workbenchDirectory(async()=>({...captured,mode:'live',total:3}),{fetchImpl:offline}),error=>error.message==='Devnet RPC getGenesisHash: network request failed' && error.cause.message==='RPC offline');
});
test('aborted refresh cannot start another RPC or substitute captured data',async()=>{
  const controller=new AbortController();controller.abort();
  await assert.rejects(workbenchDirectory(async()=>captured,{signal:controller.signal,fetchImpl:offline}),{name:'AbortError'});
});
