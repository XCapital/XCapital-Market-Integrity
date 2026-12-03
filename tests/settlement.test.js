import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import decoder from '../scripts/devnet-demo.cjs';

const capture = JSON.parse(await readFile(new URL('../public/evidence/settlement-transaction.json', import.meta.url), 'utf8'));

test('replays both real signed CPI settlements and matches the finalized account', async () => {
  for (const [i, record] of capture.cases.entries()) {
    const actual = await decoder.verifyExecution(record, decoder.CASES[i]);
    assert.deepEqual(actual, record.proof);
    assert.equal(actual.winningSide, 'NO');
    assert.equal(actual.stackHeight, 2);
  }
});

test('rejects a damaged transaction signature', async () => {
  const record = structuredClone(capture.cases[0]);
  const wire = Buffer.from(record.raw.wire, 'base64');
  wire[1] ^= 1;
  record.raw.wire = wire.toString('base64');
  await assert.rejects(decoder.verifyExecution(record, decoder.CASES[0]), /signature/i);
});

test('rejects a signed key list from a different transaction', async () => {
  const record = structuredClone(capture.cases[0]);
  record.raw.transaction.transaction.message.accountKeys[0] = record.proof.market;
  await assert.rejects(decoder.verifyExecution(record, decoder.CASES[0]), /key mismatch/);
});

test('rejects a missing, retargeted or unsuccessful inner resolve instruction', async () => {
  for (const mutation of ['missing','target','error']) {
    const record = structuredClone(capture.cases[0]);
    const meta = record.raw.transaction.meta;
    if (mutation === 'missing') meta.innerInstructions = [];
    if (mutation === 'target') meta.innerInstructions[0].instructions[0].accounts[1] = 0;
    if (mutation === 'error') meta.err = {InstructionError: [1, 'InvalidArgument']};
    await assert.rejects(decoder.verifyExecution(record, decoder.CASES[0]), /resolution|successful settlement/);
  }
});
