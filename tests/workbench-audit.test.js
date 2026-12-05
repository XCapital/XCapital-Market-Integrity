import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchAudit} from '../src/workbench-audit.js';
import {createApi} from '../src/api.js';
import owned from '../public/evidence/report-XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg.json' with {type:'json'};
import threshold from '../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json' with {type:'json'};
import {DEVNET_GENESIS,RPC_URL,verifyRawMarket} from '../src/chain.js';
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

test('a shared Advanced Trade cooldown preserves the live and saved receipts and avoids redundant browser RPC',async()=>{
  const address=threshold.market.address;
  const account=await verifyRawMarket(threshold.raw);
  const counts={advanced:0,exchange:0,browser:0};
  const api=createApi({
    captures:{[address]:threshold},
    read:async()=>({...account,verifiedAt:new Date().toISOString()}),
    fetchImpl:async url=>{
      counts[new URL(url).hostname==='api.coinbase.com'?'advanced':'exchange']++;
      return Response.json({message:'Rate limit exceeded'},{status:429,headers:{'Retry-After':'90'}});
    },
  });
  const server=mode=>async onHeaders=>{
    const response=await api(new Request(origin+'/api/audit?market='+address+mode));
    assert.equal(response.status,200);
    onHeaders(response.headers);
    return response.json();
  };
  const browser={origin,fetchImpl:async()=>{counts.browser++;throw Error('Unexpected browser retry');}};
  const live=await workbenchAudit(address,server('&mode=live'),browser);
  assert.equal(live.transport,'server');
  assert.equal(live.report.mode,'live');
  assert.equal(live.report.verdict.status,'unavailable');
  assert.ok(live.advancedRetryAt>Date.now());
  await verifyReceipt(live.report);

  const saved=await workbenchAudit(address,server(''),browser);
  assert.equal(saved.transport,'saved');
  assert.deepEqual(saved.report,threshold);
  const relay=await api(new Request(origin+'/api/coinbase/advanced?minute='+threshold.rule.timestamp));
  assert.equal(relay.status,429);
  const remaining=Number(relay.headers.get('Retry-After'));
  assert.ok(remaining>0 && remaining<=90);
  assert.deepEqual(counts,{advanced:1,exchange:1,browser:0});
});

test('a live Exchange-only error keeps the independent browser path available',async()=>{
  const receipt={...threshold,mode:'live',ruleStatus:'unavailable',
    evidence:[{name:'Coinbase Exchange',error:'HTTP 429'}]};
  let browserCalls=0;
  const result=await workbenchAudit(threshold.market.address,async onHeaders=>{
    onHeaders(new Headers());
    return receipt;
  },{origin,fetchImpl:async()=>{browserCalls++;throw Error('Offline');}});
  assert.ok(browserCalls>0);
  assert.equal(result.advancedRetryAt,undefined);
  assert.equal(result.report,receipt);
});
