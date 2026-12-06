import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { verifySettlementPosition } from '../scripts/verify-settlement-position.mjs';

const packet = JSON.parse(await readFile(new URL('../public/evidence/settlement-position.json', import.meta.url)));

test('original position verifies a zero payout after both trades and the YES burn', () => {
  const result = verifySettlementPosition(packet);
  assert.equal(result.burnedYesRaw, '4627804');
  assert.equal(result.paidCollateralRaw, '0');
  assert.equal(result.outcome, 'NO');
});

test('settlement fails when the archived recipient balance claims a payout', () => {
  const copy = structuredClone(packet);
  const recipient = copy.steps.settle.transaction.meta.postTokenBalances.find(row => row.accountIndex === 2);
  recipient.uiTokenAmount.amount = String(BigInt(recipient.uiTokenAmount.amount) + 1n);
  assert.throws(() => verifySettlementPosition(copy));
});

test('settlement fails when the exchange history misses part of the YES position', () => {
  const copy = structuredClone(packet);
  const position = copy.steps.sell.transaction.meta.postTokenBalances.find(row => row.accountIndex === 10);
  position.uiTokenAmount.amount = '4627803';
  assert.throws(() => verifySettlementPosition(copy));
});
