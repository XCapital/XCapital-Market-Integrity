import test from 'node:test';
import assert from 'node:assert/strict';
import {operatorAction,reviewNote} from '../public/review-note.js';
import report from '../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json' with {type:'json'};

test('operator note preserves the exact saved decision, source range, transaction and receipt identity',()=>{
  const note=reviewNote(report);
  for(const field of [report.market.address,report.market.authority,report.chain.observedAt,report.chain.slot,report.digest,
    'Saved evidence','Recorded winner: NO','Reference outcome: Undetermined','Outcome ambiguous','$72.23–$72.30','tick-selection'])assert.ok(note.includes(field),String(field));
  for(const source of report.evidence)assert.ok(note.includes(source.url));
  assert.equal(operatorAction('constructor'),null);
});
test('notes label live observations and strip misleading controls and foreign source links',()=>{
  const copy=structuredClone(report);copy.mode='live';copy.market.name='Market\n\u202eFaked line';
  copy.evidence.push({url:'https://example.invalid/path'},{url:'not a URL'},{url:'http://mempool.space/api'});
  const note=reviewNote(copy);assert.match(note,/Live account audit/);assert.match(note,/Market  Faked line/);
  assert.doesNotMatch(note,/\u202e|example\.invalid|not a URL|http:\/\/mempool/);
});

test('headline Bitcoin proof requires two agreeing, sufficiently confirmed readings and an eligible verdict',async()=>{
  const {bitcoinComparison}=await import('../public/review-note.js');
  const {default:owned}=await import('../public/evidence/report-XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg.json',{with:{type:'json'}});
  assert.equal(bitcoinComparison(owned).expression,'3,050 > 3,000 → YES');
  for(const change of [r=>r.evidence.at(-1).txCount++,r=>r.evidence.at(-1).confirmations=2,r=>r.verdict.status='identity_incomplete',r=>r.expected=null]) {
    const copy=structuredClone(owned);change(copy);assert.equal(bitcoinComparison(copy),null);
  }
  const tie=structuredClone(owned);tie.rule.threshold=3050;tie.expected='NO';assert.equal(bitcoinComparison(tie).expression,'3,050 ≤ 3,050 → NO');
});

test('Coinbase comparison displays contradictory hypothetical rules without changing the saved verdict or digest',async()=>{
  const {coinbaseRuleComparison}=await import('../public/review-note.js');
  const before=JSON.stringify(report);
  const c=coinbaseRuleComparison(report);
  assert.deepEqual(c.rows.map(r=>[r.expression,r.outcome]),[['$72.30 ≥ $72.30','YES'],['$72.24 < $72.30','NO']]);
  assert.match(c.timing,/10:35:41 UTC, 19 seconds before the minute ended at 10:36:00 UTC/);
  assert.match(c.caution,/one venue/);
  const note=reviewNote(report);
  for(const item of ['Compare observation rules','≥ $72.30 → YES (hypothetical)','< $72.30 → NO (hypothetical)','19 seconds',report.digest,'Outcome ambiguous','Reference outcome: Undetermined'])assert.ok(note.includes(item),item);
  assert.equal(JSON.stringify(report),before);
});

test('Coinbase comparison fails closed on incomplete or inconsistent evidence',async()=>{
  const {coinbaseRuleComparison}=await import('../public/review-note.js');
  for(const change of [
    r=>r.rule.product='BTC-USD',r=>r.rule.kind='other',r=>r.rule.threshold=NaN,
    r=>r.rule.timestamp++,r=>r.rule.minuteUTC='bad',r=>r.expected='YES',
    r=>r.market.resolved=false,r=>r.market.side='YES',r=>r.verdict.status='match',
    r=>r.chain.commitment='confirmed',r=>r.evidenceCheckedAt=r.rule.minuteUTC,
    r=>r.evidence.pop(),r=>r.evidence.push(r.evidence.at(-1)),r=>r.evidence.at(-1).error='429',
    r=>r.evidence.at(-1).venue='another venue',r=>r.evidence.at(-1).candle.timestamp--,
    r=>r.evidence.at(-1).candle.high=72.31,r=>r.evidence.at(-1).candle.close=Infinity,
    r=>r.evidence.slice(-2).forEach(s=>s.candle.low=73),
    r=>r.evidence.slice(-2).forEach(s=>s.candle.close=72.3),
  ]) {const copy=structuredClone(report);change(copy);assert.equal(coinbaseRuleComparison(copy),null,change.toString());}
  const missing=structuredClone(report);
  missing.evidence=missing.evidence.filter(e=>e.source!=='Settlement transaction');
  assert.doesNotMatch(coinbaseRuleComparison(missing).timing,/19 seconds|10:35:41/);
  const late=structuredClone(report);
  late.evidence.find(e=>e.source==='Settlement transaction').blockTime=report.rule.timestamp+60;
  assert.doesNotMatch(coinbaseRuleComparison(late).timing,/before the minute/);
});
