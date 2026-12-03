import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRule, auditMarketRule } from '../src/rules.js';

const name = 'XCI1:BTC:840000:TXS>3000';
const hash = '0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5';
const historicalBlock = { id: hash, height: 840000, tx_count: 3050 };

function mockExplorers(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    const { hostname, pathname } = new URL(url);
    calls.push(url);
    const changed = overrides[hostname] ?? {};
    if (changed.status) return new Response('', { status: changed.status });
    if (pathname === '/api/blocks/tip/height') return new Response(String(changed.tip ?? 840005));
    if (pathname === '/api/block-height/840000') return new Response(changed.hash ?? hash);
    if (pathname === `/api/block/${changed.hash ?? hash}`) {
      return Response.json({ ...historicalBlock, id: changed.hash ?? hash, ...changed.block });
    }
    throw new Error(`Unexpected URL ${url}`);
  };
  return { calls, fetchImpl };
}

test('reads exactly one canonical rule from a string or a zero-padded account field', () => {
  const rule = parseRule(name);
  assert.equal(rule.network, 'bitcoin-mainnet');
  assert.equal(rule.height, 840000);
  assert.equal(rule.threshold, 3000);
  assert.equal(rule.requiredConfirmations, 6);
  const bytes = new Uint8Array(64);
  bytes.set(new TextEncoder().encode(name));
  assert.deepEqual(parseRule(bytes), rule);
  assert.deepEqual(parseRule([...bytes]), rule);
  assert.equal(parseRule('XCI1:BTC:0:TXS>0').height, 0);
});

test('rejects free-form prompts, loose patterns, invalid bytes and hidden suffixes', () => {
  for (const wrong of [
    `${name}\n`, `${name} `, ` ${name}`, name.toLowerCase(), `${name}\0x`,
    'BTC tx count >3000?', 'XCI2:BTC:840000:TXS>3000', 'XCI1:BTC:0840000:TXS>3000',
    'XCI1:BTC:840000:TXS>=3000', 'XCI1:BTC:840000:TXS>2.9', 'XCI1:BTC:840000:TXS>03000',
    'XCI1:BTC:9999999999:TXS>1', 'XCI1:BTC:8:TXS>1000000000',
    [...new TextEncoder().encode(name), 0, 120], [...new TextEncoder().encode(name), 256],
    [...new TextEncoder().encode(name), NaN], new Uint8Array(65), null,
  ]) assert.equal(parseRule(wrong), null);
});

test('unbound markets do not contact Bitcoin data providers', async () => {
  const io = mockExplorers();
  const report = await auditMarketRule({ name: 'BTC higher?', resolved: true, winningSide: 1 }, io);
  assert.equal(report.status, 'unbound');
  assert.equal(report.expected, null);
  assert.deepEqual(io.calls, []);
});

test('returns both sources with reproducible links and confirmation depths', async () => {
  const io = mockExplorers({ 'blockstream.info': { tip: 840007 } });
  const result = await auditMarketRule({ name, resolved: true, winningSide: 1 }, io);
  assert.equal(result.status, 'match');
  assert.equal(result.actual, 'YES');
  assert.equal(result.expected, 'YES');
  assert.equal(result.sources.length, 2);
  assert.deepEqual(result.sources.map(s => s.confirmations), [6, 8]);
  for (const source of result.sources) {
    assert.equal(source.txCount, 3050);
    assert.equal(source.hash, hash);
    assert.ok(source.links.data.endsWith(`/api/block/${hash}`));
    assert.ok(source.links.height.endsWith('/api/block-height/840000'));
    assert.equal(source.error, null);
  }
  assert.equal(new Set(io.calls).size, 6);
});

test('equality is NO and the same evidence catches a wrong settlement', async () => {
  const equal = name.replace('3000', '3050');
  const match = await auditMarketRule({ name: equal, resolved: true, winningSide: 2 }, mockExplorers());
  assert.equal(match.status, 'match');
  assert.equal(match.expected, 'NO');
  const mismatch = await auditMarketRule({ name: equal, resolved: true, winningSide: 1 }, mockExplorers());
  assert.equal(mismatch.status, 'mismatch');
  assert.equal(mismatch.actual, 'YES');
});

test('counts the target block as its first confirmation and waits for both chains', async () => {
  for (const tip of [839999, 840000, 840004]) {
    const io = mockExplorers({ 'mempool.space': { tip } });
    const result = await auditMarketRule({ name, resolved: true, winningSide: 2 }, io);
    assert.equal(result.status, 'pending');
    assert.equal(result.expected, null);
    if (tip < 840000) assert.equal(result.sources[0].links.data, null);
  }
});

test('withholds the verdict if hashes or transaction counts disagree', async () => {
  for (const changed of [{ hash: '0'.repeat(64) }, { block: { tx_count: 3049 } }]) {
    const io = mockExplorers({ 'blockstream.info': changed });
    const result = await auditMarketRule({ name, resolved: true, winningSide: 1 }, io);
    assert.equal(result.status, 'source_conflict');
    assert.equal(result.expected, null);
  }
});

test('withholds the verdict on transport errors and malformed provider data', async () => {
  for (const changed of [
    { status: 429 }, { tip: -4 }, { tip: '84000x' }, { hash: 'bad' },
    { block: { id: '0'.repeat(64) } }, { block: { height: 840001 } },
    { block: { tx_count: 0 } }, { block: { tx_count: '3050' } },
  ]) {
    const io = mockExplorers({ 'mempool.space': changed });
    const result = await auditMarketRule({ name, resolved: true, winningSide: 1 }, io);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.expected, null);
    assert.ok(result.sources[0].error);
    assert.equal(result.sources[1].txCount, 3050);
  }
});

test('unresolved markets expose the independently calculated result', async () => {
  const result = await auditMarketRule({ name, resolved: false, winningSide: 0 }, mockExplorers());
  assert.equal(result.status, 'unresolved');
  assert.equal(result.actual, null);
  assert.equal(result.expected, 'YES');
});

test('rejects inconsistent Solana outcome fields', async () => {
  for (const fields of [
    { resolved: true, winningSide: 0 }, { resolved: false, winningSide: 1 },
    { resolved: true, winningSide: 3 }, { resolved: 'true', winningSide: 1 },
  ]) {
    const io = mockExplorers();
    const result = await auditMarketRule({ name, ...fields }, io);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.expected, null);
    assert.deepEqual(io.calls, []);
  }
});
