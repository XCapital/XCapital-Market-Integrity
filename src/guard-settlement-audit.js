import { compareGuardClose, readGuardSources, validGuardMarketWindow } from './settlement-guard.js';

// Compare the side in a finalized account with the close specified in its exact XCI2 name.
// Transaction timing and proof that a particular authority signed require separate evidence.
export async function auditGuardSettlement(market, rule, {fetchImpl=globalThis.fetch,signal,now}={}) {
  const clock = now === undefined ? Date.now : () => now;
  const side = market.winningSide;
  const actual = market.resolved && side === 1 ? 'YES' : market.resolved && side === 2 ? 'NO' : null;
  let sources = [];
  function finish(status,explanation,expected=null) {
    return {rule,actual,expected,sources,status,explanation,checkedAt:new Date(clock()).toISOString()};
  }
  if (!validGuardMarketWindow(market,rule) || (market.resolved ? !actual : side !== 0)) {
    return finish('unavailable','The account does not meet the XCI2 market window or resolution-state requirements.');
  }
  if (clock() < (rule.timestamp + 60) * 1000) {
    return finish('pending','Wait for the specified Coinbase SOL-USD minute to close.');
  }
  const timeout = AbortSignal.timeout(18000);
  try {
    sources = await readGuardSources(rule,{fetchImpl,now:clock,signal:signal ? AbortSignal.any([signal,timeout]) : timeout});
  } catch {
    signal?.throwIfAborted();
    return finish('unavailable','Both Coinbase interfaces must supply dated, post-close evidence for the specified minute.');
  }
  const result = compareGuardClose(rule,sources);
  if (result.code) return finish(result.code === 'SOURCE_CONFLICT' ? 'source_conflict' : 'unavailable',result.reason);
  const expected = result.expectedSide;
  const close = result.observations[0].close;
  const explanation = 'The bound Coinbase SOL-USD minute closed at $' + close + '. Its inclusive threshold is $' + rule.threshold + ', giving ' + expected + '.';
  if (!actual) return finish('unresolved',explanation + ' The account has no recorded winning side.',expected);
  return finish(actual === expected ? 'match' : 'mismatch',explanation + ' The finalized account records ' + actual + '.',expected);
}
