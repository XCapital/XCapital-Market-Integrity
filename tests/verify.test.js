import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { auditAccount } from '../src/audit.js';
import { verifyRawMarket } from '../src/chain.js';
import { receiptDigest, verifyEnvelope } from '../src/receipt.js';
import { verifyReceipt, verifyLive } from '../scripts/verify.mjs';

const sourceAddress = 'EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw';
const captured = JSON.parse(await readFile(new URL(`../public/evidence/report-${sourceAddress}.json`, import.meta.url), 'utf8'));
async function rehash(report) {
  const {digest, ...payload} = report;
  return {...payload, digest: await receiptDigest(payload)};
}

test('offline verification decodes and replays a real, captured Coinbase market', async () => {
  const replay = await verifyReceipt(captured);
  assert.equal(replay.market.address, sourceAddress);
  assert.equal(replay.ruleStatus, 'corroborated');
  assert.deepEqual(replay.chain, captured.chain);
  assert.deepEqual(replay.evidence, captured.evidence);
});

test('new valid checksum cannot hide conflicts with raw accounts or source observations', async t => {
  const changes = {
    'market ID': r => { r.market.marketId = '0'; },
    'market name': r => { r.market.name += '?'; },
    'resolved flag': r => { r.market.resolved = !r.market.resolved; },
    'winner': r => { r.market.side = 'YES'; },
    'displayed vault balance': r => { r.chain.vaultBalanceRaw = '123'; },
    'raw vault balance': r => {
      const info = r.raw.accounts.value[1];
      const bytes = Buffer.from(info.data[0], 'base64');
      bytes[64] ^= 1;
      info.data[0] = bytes.toString('base64');
    },
    'reported slot': r => { r.chain.slot++; },
    'raw slot': r => { r.raw.accounts.context.slot++; },
    'PDA check': r => { r.checks.find(c => c.id === 'market-pda').status = 'fail'; },
    'reported winner': r => { r.actual = 'YES'; },
    'expected outcome': r => { r.expected = 'YES'; },
    'reported verdict': r => { r.verdict.status = 'mismatch'; },
    'source disagreement': r => { r.evidence.at(-1).candle.high += 1; },
    'canonical link': r => { r.evidence.at(-1).links.data += '&fake=true'; },
  };
  for (const [label, change] of Object.entries(changes)) await t.test(label, async () => {
    const altered = structuredClone(captured);
    change(altered);
    const receipt = await rehash(altered);
    assert.ok(await verifyEnvelope(receipt));
    await assert.rejects(verifyReceipt(receipt), /does not match replayed/);
  });
});

test('historical Bitcoin input is replayed with tip, height, block hash, count and confirmations', async () => {
  // Synthetic on-chain-name fixture for adapter coverage. Never exported as a live observation.
  const raw = structuredClone(captured.raw);
  const info = raw.accounts.value[0];
  const bytes = Buffer.from(info.data[0], 'base64');
  bytes.fill(0,315,379);
  bytes.write('XCI1:BTC:800000:TXS>5000',315,'utf8');
  info.data[0] = bytes.toString('base64');
  const account = await verifyRawMarket(raw);
  const hash = 'a'.repeat(64);
  const fetchImpl = async url => {
    if (url.endsWith('tip/height')) return new Response('800008');
    if (url.includes('/block-height/')) return new Response(hash);
    return Response.json({id:hash, height:800000, tx_count:1000});
  };
  const receipt = await auditAccount(account, {fetchImpl});
  assert.equal((await verifyReceipt(receipt)).ruleStatus,'match');
  receipt.evidence.at(-1).confirmations++;
  await assert.rejects(verifyReceipt(await rehash(receipt)), /evidence does not match replayed/);
});

test('live comparison retains timestamped OHLCV for both Coinbase endpoints; a changed price is visible', async () => {
  const fresh = {...structuredClone(captured), chain:{...captured.chain,slot:captured.chain.slot+2}};
  const options = {read: async () => ({}), audit: async () => fresh};
  const initial = await verifyLive(captured, options);
  assert.equal(initial.consistent,true);
  assert.equal(initial.current.observations.length,2);
  assert.equal(initial.current.observations[0].candle.timestamp,captured.rule.timestamp);
  fresh.evidence.at(-1).previous.close += 0.1;
  const changed = await verifyLive(captured, options);
  assert.equal(changed.consistent,false);
  assert.notDeepEqual(changed.recorded.observations, changed.current.observations);
});

test('offline replay preserves historical timestamp provenance and the new upstream HTTP Date field',async()=>{
  for(const field of ['responseDate','providerHttpDate']){
    const copy=structuredClone(captured);
    for(const e of copy.evidence.filter(e=>e.venue)){delete e.responseDate;delete e.providerHttpDate;e[field]='2026-12-02T10:50:00.000Z';}
    const receipt=await rehash(copy);const replay=await verifyReceipt(receipt);assert.deepEqual(replay.evidence,receipt.evidence);
  }
});

test('a recipient can replay all four published verdicts without network access', async t => {
  const unexpected = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Offline replay attempted a network request');
  });
  const fixtures = new URL('../public/evidence/', import.meta.url);
  const { readdir } = await import('node:fs/promises');
  const statuses = [];
  for (const name of (await readdir(fixtures)).filter(name => /^report-.*\.json$/.test(name))) {
    const saved = JSON.parse(await readFile(new URL(name, fixtures), 'utf8'));
    const replay = await verifyReceipt(saved);
    assert.equal(replay.chain.slot, saved.chain.slot);
    statuses.push(replay.verdict.status);
  }
  assert.deepEqual(statuses.sort(), ['ambiguous', 'corroborated', 'match', 'unbound']);
  assert.equal(unexpected.mock.callCount(), 0);
});

test('the hosted recipient page blocks external data connections and serves the same verification module', async () => {
  const { createHandler } = await import('../src/http.js');
  const html = await readFile(new URL('../public/verify.html', import.meta.url), 'utf8');
  const handle = createHandler({readAsset: async path => path === '/verify.html' ? {body: html, type: 'text/html'} : null});
  const response = await handle(new Request('https://example.test/verify'));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /connect-src 'none'/);
  assert.match(html, /src="\/receipt-review\.js"/);
  const browser = await readFile(new URL('../src/receipt-review.js', import.meta.url), 'utf8');
  assert.match(browser, /import \{ verifyReceipt \} from '.\/replay\.js'/);
});
