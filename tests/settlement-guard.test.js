import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DEVNET_GENESIS, PROGRAM_ID} from '../src/chain.js';
import {evaluateGuardRehearsal, formatGuardRule, parseGuardRule, prepareGuardInstruction} from '../src/settlement-guard.js';

const receipt = JSON.parse(readFileSync(new URL('../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json',import.meta.url)));
const name = 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
const rule = parseGuardRule(name);
const input = {name,asOf:rule.endsAt,proposedSide:'NO',observations:receipt.evidence};
const t = rule.timestamp;

test('strict policy is an exact UTC-minute and fixed decimal within a market name', () => {
  assert.equal(formatGuardRule({minuteUTC:rule.minuteUTC,threshold:'72.30'}),name);
  assert.equal(formatGuardRule({minuteUTC:rule.minuteUTC,threshold:'072.30'}),null);
  for (const n of [name+'\n', name.trimEnd()+' ', name.replace('20261202','20260230'),
       name.replace('1035','2400'),name.replace('72.30','0.00'),name.replace('72.30','72.3'),receipt.market.name]) {
    assert.equal(parseGuardRule(n),null);
  }
  assert.ok(parseGuardRule(name.replace('20261202','20280229')));
});

test('historic threshold-touch rehearsal withholds before close and returns NO without instructions after close', () => {
  const early = evaluateGuardRehearsal({...input,asOf:'2026-12-02T10:35:59.999Z'});
  assert.equal(early.code,'WINDOW_OPEN');
  assert.equal(early.expectedSide,null);
  assert.deepEqual(early.observations,[]);
  const ready = evaluateGuardRehearsal(input);
  assert.equal(ready.decision,'READY');
  assert.equal(ready.expectedSide,'NO');
  assert.equal(ready.instruction,null);
  const mismatch = evaluateGuardRehearsal({...input,proposedSide:'YES'});
  assert.equal(mismatch.code,'SIDE_MISMATCH');
  assert.equal(mismatch.instruction,null);
  assert.equal(evaluateGuardRehearsal({...input,asOf:'2026-12-02T10:36:00Z'}).decision,'READY');
});

test('one-minute-close comparison retains eight decimal places on either side of equality', () => {
  for (const [price,side] of [['72.29999999','NO'],['72.30000000','YES'],['72.30000001','YES']]) {
    const observations = structuredClone(receipt.evidence);
    for (const e of observations.filter(e=>e.candle)) Object.assign(e.candle,{high:'72.31',close:price});
    const result = evaluateGuardRehearsal({...input,observations,proposedSide:side});
    assert.equal(result.decision,'READY');
    assert.equal(result.expectedSide,side);
  }
});

// All account and RPC data in this fixture are synthetic test inputs. No request leaves this process.
function stubNetwork({close='72.24',otherClose=close, bank=t+61, age=0, modifyAccount, providerDate=bank, badPrecision=false}={}) {
  const raw = structuredClone(receipt.raw);
  const bytes = Buffer.from(raw.accounts.value[0].data[0],'base64');
  bytes.fill(0,315,379);
  bytes.write(name,315,'ascii');
  bytes[312] = bytes[313] = 0;
  bytes.writeBigInt64LE(BigInt(t-120),176);
  bytes.writeBigInt64LE(BigInt(t),184);
  modifyAccount?.(bytes);
  raw.accounts.value[0].data[0] = bytes.toString('base64');
  const log = [];
  const options = {now:(bank+age)*1000,fetchImpl:async(url, init) => {
    if (init.method === 'POST') {
      const {id,method,params} = JSON.parse(init.body);
      log.push(method);
      const answers = {getGenesisHash:DEVNET_GENESIS,getMultipleAccounts:raw.accounts,getBlockTime:bank};
      if (method === 'getBlockTime') assert.equal(params[0],raw.accounts.context.slot);
      assert.ok(Object.hasOwn(answers,method));
      return Response.json({jsonrpc:'2.0',id,result:answers[method]});
    }
    log.push(String(url));
    const exchange = String(url).startsWith('https://api.exchange.coinbase.com/');
    const body = exchange ? '[['+t+',72.00,73.00,72.11,'+(badPrecision?'72.2999999999999999999':close)+',1.001]]'
      : JSON.stringify({candles:[{start:String(t),low:'72.00',high:'73.00',open:'72.11',close:otherClose,volume:'1.001'}]});
    return new Response(body,{headers:{Date:new Date(providerDate*1000).toUTCString()}});
  }};
  return {options,log};
}
const live = {marketAddress:receipt.market.address,authority:receipt.market.authority,proposedSide:'NO',expectedName:name};

test('both unsigned instruction variants match the pinned pm-AMM IDL layout using verified live-path test doubles',async()=>{
  for (const [proposedSide,close,tag] of [['NO','72.24','01'],['YES','72.30','00']]) {
    const {options,log} = stubNetwork({close});
    const out = await prepareGuardInstruction({...live,proposedSide},options);
    assert.equal(out.decision,'READY',out.reason);
    assert.equal(out.expectedSide,proposedSide);
    assert.equal(out.mode,'live');
    const disc = createHash('sha256').update('global:resolve_market').digest('hex').slice(0,16);
    assert.deepEqual(out.instruction,{programId:PROGRAM_ID, name:'resolve_market',encoding:'hex',dataHex:disc+tag,
      keys:[{pubkey:live.authority,isSigner:true,isWritable:false},{pubkey:live.marketAddress,isSigner:false,isWritable:true}]});
    assert.equal(log.filter(s=>s.startsWith('https://')).length,2);
  }
});

test('no unsigned instruction on stale bank, retroactive name, resolved state, invalid proposed intent or incomplete evidence',async()=>{
  const cases = [
    [{age:120},{},'ACCOUNT_STALE'],
    [{bank:t+59},{},'WINDOW_OPEN'],
    [{providerDate:t+59},{},'EVIDENCE_INVALID'],
    [{otherClose:'72.25'},{},'SOURCE_CONFLICT'],
    [{badPrecision:true},{},'EVIDENCE_INVALID'],
    [{},{proposedSide:'YES'},'SIDE_MISMATCH'],
    [{},{authority:PROGRAM_ID},'AUTHORITY_MISMATCH'],
    [{},{expectedName:name.replace('72.30','72.20')},'POLICY_INVALID'],
    [{modifyAccount:b=>{b[312]=1;b[313]=2;}},{},'ALREADY_RESOLVED'],
    [{modifyAccount:b=>b.writeBigInt64LE(BigInt(t),176)},{},'MARKET_WINDOW_INVALID'],
    [{modifyAccount:b=>b.writeBigInt64LE(BigInt(t+61),184)},{},'MARKET_WINDOW_INVALID'],
  ];
  for (const [fixture,changes,code] of cases) {
    const out = await prepareGuardInstruction({...live,...changes},stubNetwork(fixture).options);
    assert.equal(out.code,code,out.reason);
    assert.equal(out.instruction,null);
  }
});
