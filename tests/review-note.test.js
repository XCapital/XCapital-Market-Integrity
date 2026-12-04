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
