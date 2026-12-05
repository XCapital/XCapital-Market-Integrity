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
