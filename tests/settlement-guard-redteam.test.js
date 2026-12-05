import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { browserModule } from '../scripts/browser-registry.mjs';
import { evaluateGuardRehearsal, prepareGuardInstruction } from '../src/settlement-guard.js';

const archive = JSON.parse(await readFile(new URL('../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json', import.meta.url), 'utf8'));
const name = 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
const open = '2026-12-02T10:35:41.000Z';
const closed = '2026-12-02T10:36:00.000Z';

function rehearse(overrides = {}) {
  return evaluateGuardRehearsal({ name, proposedSide: 'NO', asOf: closed, observations: structuredClone(archive.evidence), ...overrides });
}

function expectHold(result, label) {
  assert.equal(result.decision, 'HOLD', label);
  assert.equal(result.instruction, null, label);
}

test('archived data never releases an instruction, on either side of the window boundary', () => {
  for (const asOf of [open, '2026-12-02T10:35:59.999Z']) {
    for (const proposedSide of ['YES', 'NO']) expectHold(rehearse({asOf, proposedSide}), asOf + ' ' + proposedSide);
  }
  const result = rehearse();
  assert.equal(result.decision, 'READY');
  assert.equal(result.expectedSide, 'NO');
  assert.equal(result.mode, 'rehearsal');
  assert.equal(result.instruction, null);
  expectHold(rehearse({proposedSide: 'YES'}), 'wrong side after close');
});

test('inclusive comparison at the archived $72.24 close distinguishes equal, one cent above, and one cent below', () => {
  for (const [threshold, expected] of [['72.23', 'YES'], ['72.24', 'YES'], ['72.25', 'NO']]) {
    const policy = name.replace('72.30', threshold);
    for (const proposedSide of ['YES', 'NO']) {
      const result = rehearse({name: policy, proposedSide});
      assert.equal(result.decision, proposedSide === expected ? 'READY' : 'HOLD', threshold + ' ' + proposedSide);
      assert.equal(result.instruction, null);
    }
  }
});

test('a historical third-party name or altered rule never binds the operator to a hypothetical policy', () => {
  for (const invalid of [archive.market.name, name.replace('SOL-USD', 'ETH-USD'), name.replace('CLOSE', 'HIGH'), name + '\0unrelated', name.replace('72.30', 'Infinity'), name.replace('72.30', '-72.30')]) {
    expectHold(rehearse({name: invalid}), invalid);
  }
  for (const side of ['', null, 0, 'yes', 'BOTH']) expectHold(rehearse({proposedSide: side}), String(side));
});

test('both distinct Coinbase readings must identify the target minute and agree on its closing price', () => {
  const [exchange, advanced] = archive.evidence.filter(row => row.candle);
  const checks = [
    ['no source', []],
    ['one source', [exchange]],
    ['duplicate source', [exchange, structuredClone(exchange)]],
    ['outage on second source', [exchange, {...advanced, error: 'HTTP 503'}]],
    ['different minutes', [exchange, {...advanced, candle: {...advanced.candle, timestamp: advanced.candle.timestamp - 60}}]],
    ['a one-cent disagreement, still below the threshold', [exchange, {...advanced, candle: {...advanced.candle, close: 72.25}}]],
  ];
  for (const [label, observations] of checks) expectHold(rehearse({observations}), label);
});

test('invalid evidence cannot silently become a zero or an infinite closing price', () => {
  for (const bad of [null, '', NaN, Infinity, -Infinity, -1]) {
    const observations = archive.evidence.filter(row => row.candle).map(row => ({...row, candle: {...row.candle, close: bad}}));
    expectHold(rehearse({observations}), String(bad));
  }
});

function offlineRpc() {
  return async (_url, request = {}) => {
    const {id, method, params} = JSON.parse(request.body);
    if (method === 'getGenesisHash') return Response.json({jsonrpc:'2.0', id, result:archive.raw.genesisHash});
    if (method === 'getMultipleAccounts') {
      assert.equal(params[1].commitment, 'finalized');
      return Response.json({jsonrpc:'2.0', id, result:archive.raw.accounts});
    }
    return Response.json({jsonrpc:'2.0', id, error:{code:-32601, message:'Unavailable in historical replay'}});
  };
}

test('fresh preparation cannot issue from the settled legacy account or unavailable RPC, even with archived READY inputs', async () => {
  const captured = {marketAddress:archive.market.address, authority:archive.market.authority, proposedSide:'NO', name, asOf:closed, observations:archive.evidence, mode:'live'};
  for (const [label, overrides, fetchImpl] of [
    ['legacy settled account', {}, offlineRpc()],
    ['wrong market address', {marketAddress:archive.raw.keys[1]}, offlineRpc()],
    ['wrong authority', {authority:archive.raw.keys[2]}, offlineRpc()],
    ['RPC unavailable', {}, async () => new Response(null, {status:503})],
  ]) {
    const result = await prepareGuardInstruction({...captured, ...overrides}, {fetchImpl, rpcUrl:'https://rpc.invalid'});
    expectHold(result, label);
  }
});

// Synthetic RPC and candle replies exercise the live reader's validation paths.
// This account is never presented as a deployed XCI2 market.
const bankTime = Date.parse('2026-12-02T10:37:00.000Z') / 1000;
function fixtureTransport({blockTime = bankTime, slot = 101, marketName = name, editMarket, editVault, reportedGenesis, providerDate = new Date(bankTime * 1000).toUTCString(), outage = false} = {}) {
  const accounts = structuredClone(archive.raw.accounts);
  accounts.context.slot = slot;
  const accountBytes = Buffer.from(accounts.value[0].data[0], 'base64');
  accountBytes.fill(0, 312, 314); // Unresolved, no recorded winner.
  accountBytes.fill(0, 315, 379);
  accountBytes.write(marketName, 315, 64, 'ascii');
  accountBytes.writeBigInt64LE(BigInt(Date.parse(closed) / 1000), 184);
  if (editMarket) editMarket(accountBytes);
  accounts.value[0].data[0] = accountBytes.toString('base64');
  if (editVault) editVault(accounts.value);
  const candleSource = archive.evidence.find(row => row.candle);
  const rows = [candleSource.previous, candleSource.candle];
  return async (url, request = {}) => {
    if (request.method === 'POST') {
      const {id, method, params} = JSON.parse(request.body);
      let result;
      if (method === 'getGenesisHash') result = reportedGenesis ?? archive.raw.genesisHash;
      else if (method === 'getMultipleAccounts') {
        assert.equal(params[1].commitment, 'finalized');
        result = accounts;
      } else if (method === 'getBlockTime') {
        assert.equal(params[0], slot);
        result = blockTime;
      } else throw new Error('Unrecognized fixture RPC method ' + method);
      return Response.json({jsonrpc:'2.0', id, result});
    }
    const host = new URL(url).hostname;
    if (outage && host === 'api.coinbase.com') return new Response(null, {status:403});
    const headers = providerDate ? {Date:providerDate} : {};
    if (host === 'api.exchange.coinbase.com') return Response.json(rows.map(c => [c.timestamp, c.low, c.high, c.open, c.close, c.volume]), {headers});
    if (host === 'api.coinbase.com') return Response.json({candles:rows.map(c => ({start:c.timestamp, low:c.low, high:c.high, open:c.open, close:c.close, volume:c.volume}))}, {headers});
    throw new Error('Unrecognized fixture host ' + host);
  };
}

const liveInput = {marketAddress:archive.market.address, authority:archive.market.authority, proposedSide:'NO'};
function runFixture(overrides, transport) {
  return prepareGuardInstruction({...liveInput, ...overrides}, {rpcUrl:'https://rpc.invalid', fetchImpl:fixtureTransport(transport), now:bankTime * 1000});
}

test('the same synthetic ready bank switches to HOLD for changed authority, market, custody, policy, window or feed availability', async () => {
  const ready = await runFixture({}, {});
  assert.equal(ready.decision, 'READY', ready.reason);
  assert.ok(ready.instruction);
  for (const [label, overrides, transport] of [
    ['wrong authority', {authority:archive.raw.keys[2]}, {}],
    ['missing authority', {authority:null}, {}],
    ['wrong address', {marketAddress:archive.raw.keys[1]}, {}],
    ['regressed bank', {}, {blockTime:bankTime-121}],
    ['bank time unknown', {}, {blockTime:null}],
    ['unrepresentable bank time', {}, {blockTime:Number.MAX_SAFE_INTEGER}],
    ['different valid bound rule', {expectedName:name.replace('72.30', '72.31')}, {}],
    ['invalid slot', {}, {slot:0}],
    ['foreign chain', {}, {reportedGenesis:archive.market.address}],
    ['unsupported edit to the name', {}, {marketName:name.replace('CLOSE','OPEN')}],
    ['missing vault', {}, {editVault:values => {values[1] = null;}}],
    ['already resolved', {}, {editMarket:bytes => {bytes[312] = 1; bytes[313] = 2;}}],
    ['before market expiry', {}, {editMarket:bytes => bytes.writeBigInt64LE(BigInt(bankTime + 1), 184)}],
    ['source unavailable', {}, {outage:true}],
    ['source last responded before close', {}, {providerDate:new Date(open).toUTCString()}],
    ['source response time unavailable', {}, {providerDate:null}],
    ['wrong side', {proposedSide:'YES'}, {}],
  ]) expectHold(await runFixture(overrides, transport), label);
});

test('both archived trade responses separately reproduce the published threshold counts and prices', async () => {
  const tape = JSON.parse(await readFile(new URL('../public/evidence/settlement-guard-tape.json', import.meta.url), 'utf8'));
  const expected = [];
  for (const source of tape.sources) {
    const trades = Array.isArray(source.body) ? source.body : source.body.trades;
    const ordered = [...trades].sort((a,b) => Number(a.trade_id)-Number(b.trade_id));
    const minute = ordered.filter(trade => trade.time.startsWith('2026-12-02T10:35:'));
    const touches = minute.filter(trade => Number(trade.price) >= 72.30);
    const beforeResolution = minute.filter(trade => Date.parse(trade.time) < Date.parse(open));
    assert.equal(minute.length, 55);
    assert.equal(touches.length, 8);
    assert.equal(touches.filter(trade => Date.parse(trade.time) < Date.parse(open)).length, 8);
    assert.equal(Number(beforeResolution.at(-1).price), 72.26);
    assert.equal(Number(minute.at(-1).price), 72.24);
    expected.push(minute.map(trade => String(trade.trade_id)));
  }
  assert.deepEqual(expected[0],expected[1]);
  assert.equal(tape.summary.count,55);
  assert.equal(tape.summary.touches,8);
  assert.equal(tape.summary.latestBeforeResolution.price,'72.26');
  assert.equal(tape.summary.last.price,'72.24');
});

test('new policy composition and copying require a future UTC minute even when the form stays open', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const script = await browserModule(root, 'guard.js', 'public');
  let now = Date.parse('2026-12-31T23:59:30Z');
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  function element() {
    return {value:'', dataset:{}, listeners:{}, setAttribute(){}, append(){},
      addEventListener(event, callback) { this.listeners[event] = callback; }};
  }
  const fields = new Map();
  function field(id) {
    if (!fields.has(id)) fields.set(id, element());
    return fields.get(id);
  }
  field('policy-threshold').value = '72.30';
  const copied = [];
  const window = element();
  runInNewContext(script.toString(), {
    document:{...element(), getElementById:field, createElement:element, querySelector:element, querySelectorAll:() => []},
    window, clearTimeout(){}, setTimeout(){},
    location:{search:'?scenario=equality', hash:''}, Date:Clock, TextEncoder, TextDecoder, URL, URLSearchParams,
    navigator:{clipboard:{writeText:async text => copied.push(text)}},
  });
  const minute = field('policy-minute');
  const result = field('policy-name');
  const copy = field('copy-rule');
  assert.equal(minute.value, '2027-01-01T00:15');
  assert.equal(minute.min, '2027-01-01T00:00');
  field('prepare').open = true;
  window.listeners.focus();
  assert.equal(minute.value, '2027-01-01T00:15');

  minute.value = '2026-12-31T23:59';
  minute.listeners.input();
  assert.equal(result.value, '');
  assert.equal(copy.disabled, true);

  minute.value = '2027-01-01T00:00';
  minute.listeners.input();
  const futureName = 'XCI2:CB:SOL-USD:1M:CLOSE:20270101T0000Z:GE:72.30';
  assert.equal(result.value, futureName);
  now = Date.parse('2026-12-31T23:59:59.999Z');
  await copy.listeners.click();
  assert.deepEqual(copied, [futureName]);
  now++;
  await copy.listeners.click();
  assert.deepEqual(copied, [futureName]);
  assert.equal(result.value, '');
  assert.equal(copy.disabled, true);
  window.listeners.focus();
  assert.equal(minute.value, '2027-01-01T00:00');
  assert.equal(minute.min, '2027-01-01T00:01');
  assert.equal(field('decision-word').textContent, 'READY');
  assert.equal(field('fact-outcome').textContent, 'YES');
  assert.equal(field('fact-instruction').textContent, 'None');
});
