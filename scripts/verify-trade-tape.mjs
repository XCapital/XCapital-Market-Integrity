import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {replayTradeTape} from '../src/coinbase-trade-tape.js';

const tape = JSON.parse(await readFile(process.argv[2] || new URL('../public/evidence/settlement-guard-tape.json', import.meta.url), 'utf8'));
// These are the SHA-256 values of the original compact JSON response bytes.
// They bind this supplement to the source captured for this release.
const captured = [
  '11c375195c5aa8f2855687a2707f95f7b1eb0e619f68e27bc126b4d1c0ffa6ba',
  '673fd7abba6da40c7f516253542fa937891d444cb1ad2bffd1427223a15ae03b',
];
for (const [i, source] of tape.sources.entries()) {
  const hash = createHash('sha256').update(JSON.stringify(source.body)).digest('hex');
  if (source.responseSha256 !== hash || hash !== captured[i]) throw new Error('Archived Coinbase response checksum differs');
}
const summary = replayTradeTape(tape);
if (!isDeepStrictEqual(summary, tape.summary)) throw new Error('Published trade summary differs from replay');
console.log(`${summary.count} matched trade IDs in the minute. ${summary.touches} prints at or above $72.30.`);
for (const key of ['previous','firstTouch','lastTouch','latestBeforeResolution','last']) {
  const row = summary[key];
  console.log(`${key}: ${row.time}  $${row.price}  #${row.id}`);
}
console.log('Two Coinbase interfaces, one venue. Settlement policy unspecified.');
