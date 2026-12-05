import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchAudit} from '../src/workbench-audit.js';
import {createApi} from '../src/api.js';
import owned from '../public/evidence/report-XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg.json' with {type:'json'};
import {DEVNET_GENESIS,RPC_URL} from '../src/chain.js';
import {verifyReceipt} from '../scripts/verify.mjs';

const origin='https://audit.test',address=owned.market.address;
const offline=async()=>{throw Error('Provider unavailable');};
test('workbench independently verifies the owned account and both Bitcoin records when the host RPC is down',async()=>{
  const fetchImpl=async(url,options)=>{
    if(String(url)===RPC_URL){
      const {id,method}=JSON.parse(options.body);
      assert.ok(['getMultipleAccounts','getGenesisHash'].includes(method));
      return Response.json({jsonrpc:'2.0',id,result:method==='getGenesisHash'?DEVNET_GENESIS:owned.raw.accounts});
    }
    const source=owned.evidence.find(s=>Object.values(s.links||{}).includes(String(url)));
    assert.ok(source);if(String(url)===source.links.tip)return new Response(String(source.tip));
    if(String(url)===source.links.height)return new Response(source.hash);
    return Response.json({id:source.hash,height:source.height,tx_count:source.txCount});
  };
  const result=await workbenchAudit(address,offline,{origin,fetchImpl});
  assert.equal(result.transport,'browser-rpc');assert.equal(result.report.verdict.status,'match');await verifyReceipt(result.report);
});
test('a saved observation stays saved when both RPC paths fail and strict mode fails closed',async()=>{
  const result=await workbenchAudit(address,async()=>owned,{origin,fetchImpl:offline});
  assert.equal(result.report.mode,'captured');assert.equal(result.transport,'saved');
  await assert.rejects(workbenchAudit(address,offline,{origin,fetchImpl:offline}),/unavailable/);
});
test('a fully live server receipt requires no browser RPC call',async()=>{
  const result=await workbenchAudit(address,async()=>({...owned,mode:'live'}),{origin,fetchImpl:offline});assert.equal(result.transport,'server');
});
test('Advanced Trade adapter rejects invalid minute windows without contacting any provider',async()=>{
  const api=createApi({fetchImpl:async()=>assert.fail('Unexpected outbound call')});
  for(const time of ['1','https://bad.example','1796208421',String(Math.ceil(Date.now()/60000)*60)]){
    const res=await api(new Request(origin+'/api/coinbase/advanced?minute='+encodeURIComponent(time)));assert.equal(res.status,400);
  }
});

test('the Advanced Trade relay forwards only the upstream HTTP Date and preserves a missing header',async()=>{
  const minute=1796207700;
  for(const stamp of [null,'Wed, 02 Dec 2026 10:50:00 GMT']){
    const candles=[minute-60,minute].map(start=>({start:String(start),low:'1',high:'2',open:'1',close:'2',volume:'3'}));
    const api=createApi({fetchImpl:async()=>Response.json({candles},{headers:stamp?{Date:stamp}:{}})});
    const res=await api(new Request(origin+'/api/coinbase/advanced?minute='+minute));assert.equal(res.status,200);
    assert.equal(res.headers.get('X-Coinbase-Http-Date'),stamp?new Date(stamp).toISOString():null);
  }
});
