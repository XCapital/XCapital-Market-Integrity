import { verifyReceipt } from './replay.js';
import { receiptDigest } from './receipt.js';
import disputed from '../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json' with { type: 'json' };
import bitcoin from '../public/evidence/report-XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg.json' with { type: 'json' };
import corroborated from '../public/evidence/report-EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw.json' with { type: 'json' };
import unbound from '../public/evidence/report-12jZkit4iy84jjxX9PSbre6dY1kv4iKYZeiNfuxmqM7n.json' with { type: 'json' };

const releaseDigests = new Set([disputed.digest, bitcoin.digest, corroborated.digest, unbound.digest]);
const limit = 256 * 1024;
const byId = id => document.getElementById(id);
let runNumber = 0;

async function readFile(file) {
  if (file.size > limit) throw new Error('Choose a JSON receipt up to 256 KiB.');
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error('This file could not be read as JSON. Choose the file from Export JSON.');
  }
}

// The altered example is disposable. A new checksum covers the changed claim;
// the unchanged account bytes and observations still reproduce the original result.
async function alteredExample() {
  const copy = structuredClone(disputed);
  delete copy.digest;
  copy.actual = 'YES';
  return { ...copy, digest: await receiptDigest(copy) };
}

function revealResult() {
  const heading = byId('result-heading');
  const summary = byId('verification-facts').querySelector('[data-severity]') ?? byId('verification-status');
  if (heading.getBoundingClientRect().top < 0 || summary.getBoundingClientRect().bottom > window.innerHeight) {
    heading.scrollIntoView({ block: 'start' });
  }
}

async function check(load, label) {
  const run = ++runNumber;
  const message = byId('verification-status');
  const facts = byId('verification-facts');
  facts.replaceChildren();
  message.dataset.state = 'working';
  message.textContent = 'Checking ' + label + '…';
  try {
    const saved = await load();
    const report = await verifyReceipt(saved);
    if (run !== runNumber) return;
    const rows = [
      ['Recorded outcome', report.actual ?? 'Unresolved'],
      ['Evidence verdict', report.verdict.label],
      ['Reason', report.verdict.detail],
      ['Original export mode', saved.mode],
      ['Recorded account time (UTC)', report.chain.observedAt],
      ['Finalized Solana devnet slot', String(report.chain.slot)],
      ['Market address', report.market.address],
      ['Receipt SHA-256', saved.digest],
      ['Release comparison', releaseDigests.has(saved.digest) ? 'Matches a saved receipt in this release.' : 'Different from the four saved examples in this release.'],
    ];
    for (const [title, value] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = title;
      const dd = document.createElement('dd');
      dd.textContent = value;
      if (title === 'Evidence verdict') dd.dataset.severity = report.verdict.severity;
      if (title === 'Market address' || title === 'Receipt SHA-256') dd.className = 'receipt-id';
      facts.append(dt, dd);
    }
    message.dataset.state = 'ok';
    message.textContent = 'Receipt replayed locally. The saved account bytes and observations reproduce the exported report.';
  } catch (error) {
    if (run !== runNumber) return;
    message.dataset.state = 'failed';
    message.textContent = 'Receipt rejected. ' + (error instanceof Error ? error.message : 'The file could not be replayed.');
  }
  if (run === runNumber) revealResult();
}

byId('receipt-file').addEventListener('change', event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  void check(() => readFile(file), 'file');
});
byId('run-example').addEventListener('click', () => void check(() => disputed, 'published example'));
byId('run-altered').addEventListener('click', () => void check(alteredExample, 'altered example'));
