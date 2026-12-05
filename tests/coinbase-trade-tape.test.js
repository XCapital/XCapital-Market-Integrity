import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {replayTradeTape} from '../src/coinbase-trade-tape.js';

const tape = JSON.parse(await readFile(new URL('../public/evidence/settlement-guard-tape.json', import.meta.url), 'utf8'));
test('complete Coinbase tape reproduces the cutoff, threshold touches and minute close', () => {
  const result = replayTradeTape(tape);
  assert.deepEqual(result, tape.summary);
  assert.equal(result.count, 55);
  assert.equal(result.touches, 8);
  assert.equal(result.previous.price, '72.29');
  assert.equal(result.firstTouch.id, '363876270');
  assert.equal(result.lastTouch.id, '363876277');
  assert.equal(result.latestBeforeResolution.price, '72.26');
  assert.equal(result.last.price, '72.24');
  const output = execFileSync(process.execPath, ['scripts/verify-trade-tape.mjs'], {encoding:'utf8'});
  assert.match(output, /55 matched trade IDs/);
});
test('rejects a missing trade or a price mismatch on a second Coinbase interface', () => {
  const gap = structuredClone(tape);
  gap.sources[0].body.trades = gap.sources[0].body.trades.filter(row => row.trade_id !== '363876273');
  assert.throws(() => replayTradeTape(gap), /continuous sequence/);
  const mismatch = structuredClone(tape);
  mismatch.sources[1].body.find(row => row.trade_id === 363876273).price = '72.29000000';
  assert.throws(() => replayTradeTape(mismatch), /interfaces disagree/);
});
test('refuses to infer the previous tick when the archive starts inside the minute', () => {
  const partial = structuredClone(tape);
  partial.sources[0].body.trades = partial.sources[0].body.trades.filter(row => row.trade_id >= '363876267');
  assert.throws(() => replayTradeTape(partial), /do not bracket/);
});
