import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCoinbaseRule, auditCoinbaseRule } from '../src/coinbase.js';

const name = 'Will SOL be >= $100 on Coinbase at 10:47 UTC, 2 Dec 2026?';
const time = Date.UTC(2026, 11, 2, 10, 47) / 1000;
const market = { name, resolved: true, winningSide: 2 };
const rows = [
  [time - 60, 72.22, 72.25, 72.22, 72.23, 166.97948191],
  [time, 72.2, 72.23, 72.22, 72.2, 342.58794204],
];

function coinbaseMock({ exchange = rows, advanced = rows, status = 200, now = (time + 60) * 1000 } = {}) {
  const calls = [];
  async function fetchImpl(url,init) {
    calls.push(url);
    assert.match(new Headers(init.headers).get('User-Agent'), /^XCapital-Market-Integrity\//);
    const uri = new URL(url);
    const fmt = t => uri.hostname==='api.exchange.coinbase.com' ? new Date(t*1000).toISOString().replace('.000Z','Z') : String(t);
    assert.equal(uri.searchParams.get('start'), fmt(time - 60));
    assert.equal(uri.searchParams.get('end'), fmt(time + 60));
    if (uri.hostname === 'api.exchange.coinbase.com') {
      assert.equal(uri.pathname, '/products/SOL-USD/candles');
      assert.equal(uri.searchParams.get('granularity'), '60');
      return Response.json(exchange);
    }
    assert.equal(uri.hostname, 'api.coinbase.com');
    assert.equal(uri.searchParams.get('granularity'), 'ONE_MINUTE');
    return Response.json({ candles: advanced.map(([start, low, high, open, close, volume]) =>
      Object.fromEntries(Object.entries({start, low, high, open, close, volume}).map(([k,v]) => [k, String(v)]))
    ) }, { status });
  }
  return { calls, fetchImpl, now };
}

test('binds only the literal observed Coinbase, instrument, operator, date and UTC format', () => {
  const rule = parseCoinbaseRule(name);
  assert.equal(rule.timestamp, time);
  assert.equal(rule.product, 'SOL-USD');
  assert.equal(rule.kind, 'coinbase-minute-range');
  assert.equal(rule.threshold, 100);
  assert.equal(parseCoinbaseRule(name.replace('$100','$72.30')).threshold, 72.3);
  assert.ok(parseCoinbaseRule(name.replace('2 Dec 2026', '29 Feb 2028')));
  for (const bad of [name+'\n', name.replace('SOL','ETH'), name.replace('>=','>'), name.replace('Coinbase','coinbase'),
    name.replace('2 Dec 2026','31 Feb 2026'), name.replace('2 Dec 2026','29 Feb 2027'), name.replace('2 Dec 2026','2 Dex 2026'),
    name.replace('UTC','EST'), name.replace('10:47','24:01'), name.replace('100','01'), name.replace('$100','$0')]) {
    assert.equal(parseCoinbaseRule(bad), null, bad);
  }
});

test('both public APIs return the same completed spot candle and corroborate recorded NO', async () => {
  const io = coinbaseMock();
  const report = await auditCoinbaseRule(market, io);
  assert.equal(report.status, 'corroborated');
  assert.equal(report.actual, 'NO');
  assert.equal(report.expected, 'NO');
  assert.equal(report.sources.length, 2);
  assert.equal(new Set(io.calls).size, 2);
  for (const source of report.sources) {
    assert.equal(source.candle.high, 72.23);
    assert.equal(source.previous.close, 72.23);
    assert.equal(source.candle.timestamp, time);
    assert.equal(source.error, null);
    assert.ok(source.links.data.startsWith('https://api.'));
    assert.match(source.detail, /72\.20–\$72\.23/u);
  }
});

test('a trade exactly at an inclusive threshold prevents concluding NO from lower trades', async () => {
  const report = await auditCoinbaseRule({ ...market, name: name.replace('$100','$72.23') }, coinbaseMock());
  assert.equal(report.status, 'ambiguous');
  assert.equal(report.expected, null);
});

test('requires the preceding close and the full target range on one side of the strike', async () => {
  const changed = [rows[0], [time, 72.26, 72.28, 72.26, 72.28, 2]];
  const report = await auditCoinbaseRule({ ...market, name: name.replace('$100','$72.25') },
    coinbaseMock({ exchange: changed, advanced: changed }));
  assert.equal(report.status, 'ambiguous');
  assert.equal(report.expected, null);
});

test('strict comparison detects a contradiction and handles unresolved accounts', async () => {
  const named = name.replace('$100', '$72.20');
  const contradicted = await auditCoinbaseRule({ ...market, name: named }, coinbaseMock());
  assert.equal(contradicted.status, 'contradicted');
  assert.equal(contradicted.expected, 'YES');
  const unresolved = await auditCoinbaseRule({ name: named, resolved: false, winningSide: 0 }, coinbaseMock());
  assert.equal(unresolved.status, 'unresolved');
  assert.equal(unresolved.expected, 'YES');
  assert.equal(unresolved.actual, null);
});

test('failures, incomplete candles, duplicate minutes and malformed prices yield no expected result', async () => {
  for (const change of [
    { status: 429 }, { exchange: [] }, { exchange: [rows[1], rows[1], rows[0]] },
    { exchange: [rows[0], [time, 72.24, 72.23, 72.23, 72.25, 2]] },
    { exchange: [rows[0], [time, 72.2, 72.23, 72.21, 72.23, 0]] },
    { exchange: [rows[0], [time, 'NaN', 72.23, 72.21, 72.23, 2]] },
  ]) {
    const report = await auditCoinbaseRule(market, coinbaseMock(change));
    assert.equal(report.status, 'unavailable');
    assert.equal(report.expected, null);
  }
});

test('different range or previous close between Coinbase interfaces blocks a verdict', async () => {
  for (const advanced of [
    [rows[0], [time, 72.2, 72.29, 72.22, 72.2, 15]],
    [[time - 60, 72.22, 72.25, 72.22, 72.24, 22], rows[1]],
  ]) {
    const report = await auditCoinbaseRule(market, coinbaseMock({ advanced }));
    assert.equal(report.status, 'source_conflict');
    assert.equal(report.expected, null);
  }
});

test('does not request an unfinished minute or an unsupported market', async () => {
  const io = coinbaseMock({ now: (time + 59) * 1000 + 999 });
  assert.equal((await auditCoinbaseRule(market, io)).status, 'pending');
  assert.equal((await auditCoinbaseRule({ ...market, name: 'Will SOL go up?' }, io)).status, 'unbound');
  assert.equal((await auditCoinbaseRule({ ...market, winningSide: 4 }, io)).status, 'unavailable');
  assert.deepEqual(io.calls, []);
});

test('a temporary rate limit honors Retry-After and retries the same official URL',async()=>{
  const io=coinbaseMock();let reads=0;
  const result=await auditCoinbaseRule(market,{...io,fetchImpl:async(url,init)=>{
    if(url.includes('exchange.coinbase.com') && ++reads===1) return new Response(null,{status:429,headers:{'Retry-After':'0'}});
    return io.fetchImpl(url,init);
  }});
  assert.equal(reads,2);assert.equal(result.status,'corroborated');
});

test('Exchange requires an explicit product User-Agent on the original request and on retry', async () => {
  const io=coinbaseMock(); const attempts=[];
  const fetchImpl=async (url,init)=>{
    if(new URL(url).hostname==='api.exchange.coinbase.com'){
      const ua=new Headers(init.headers).get('User-Agent');
      attempts.push(ua);
      if(!ua) return Response.json({message:'User-Agent header is required.'},{status:400});
      if(attempts.length===1) return new Response(null,{status:503,headers:{'Retry-After':'0'}});
    }
    return io.fetchImpl(url,init);
  };
  const report=await auditCoinbaseRule(market,{...io,fetchImpl});
  assert.equal(report.status,'corroborated');assert.equal(attempts.length,2);
  assert.match(attempts[0],/^XCapital-Market-Integrity\//);assert.equal(attempts[1],attempts[0]);
});

test('completed historical observations retain their original response time through reuse',async()=>{
  const {candleCache}=await import('../src/candle-cache.js');
  const candles=candleCache(new Map(),'https://audit.test',null);
  const io=coinbaseMock();const date='Wed, 02 Dec 2026 10:50:00 GMT';
  const fetchImpl=async(url,init)=>{const response=await io.fetchImpl(url,init);response.headers.set('Date',date);return response;};
  const first=await auditCoinbaseRule(market,{...io,fetchImpl,candles});
  const second=await auditCoinbaseRule(market,{...io,fetchImpl:()=>{throw Error('Network unavailable');},candles});
  assert.equal(first.status,'corroborated');assert.deepEqual(first.sources,second.sources);
  assert.equal(second.sources[0].providerHttpDate,'2026-12-02T10:50:00.000Z');assert.equal(io.calls.length,2);
});

test('a provider Retry-After suppresses additional upstream calls and cannot produce valid evidence',async()=>{
  const {candleCache}=await import('../src/candle-cache.js');
  const candles=candleCache(new Map(),'https://audit.test',null);
  const io=coinbaseMock();let reads=0;
  const fetchImpl=(url,init)=>{
    if(new URL(url).hostname==='api.exchange.coinbase.com'){
      reads++;return Response.json({message:'Public rate limit exceeded'},{status:429,headers:{'Retry-After':'60'}});
    }
    return io.fetchImpl(url,init);
  };
  for(let i=0;i<2;i++)assert.equal((await auditCoinbaseRule(market,{...io,fetchImpl,candles})).status,'unavailable');
  assert.equal(reads,1);
});

test('missing Coinbase HTTP Date stays absent on both the first observation and a cache hit',async()=>{
  const {candleCache}=await import('../src/candle-cache.js');
  const candles=candleCache(new Map(),'https://audit.test',null);
  const io=coinbaseMock();
  const first=await auditCoinbaseRule(market,{...io,candles});
  const cached=await auditCoinbaseRule(market,{...io,candles,fetchImpl:()=>assert.fail('cache miss')});
  for(const report of [first,cached]){
    assert.equal(report.status,'corroborated');
    for(const source of report.sources){assert.equal(source.providerHttpDate,undefined);assert.equal(source.responseDate,undefined);}
  }
});
