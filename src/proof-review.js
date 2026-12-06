import {verifyGuardProof} from './guard-proof.js';
import {PUBLIC_XCI2_SCHEMA, verifyPublicXci2Lifecycle} from './public-xci2-proof.js';
import {parseGuardRule} from './settlement-guard.js';
import commitment from '../docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json' with {type:'json'};
import localExample from '../public/evidence/xci2-lifecycle.json' with {type:'json'};
import publicExample from '../public/evidence/xci2-public-lifecycle.json' with {type:'json'};

const requestedCase = new URLSearchParams(globalThis.location?.search).get('case');
const usePublicExample = requestedCase !== 'local';
const example = usePublicExample ? publicExample : localExample;

const element = id => document.getElementById(id);
const maxFileSize = 4 * 1024 * 1024;
let activeCheck = 0;

if (!usePublicExample) {
  element('example-download').href = '/evidence/xci2-lifecycle.json';
  const alternate = element('alternate-example');
  alternate.href = '/proof?case=public';
  alternate.textContent = 'Open the public devnet settlement';
}

function facts(node, rows) {
  node.replaceChildren();
  for (const [label, value] of rows) {
    if (value === undefined || value === null || value === '') continue;
    const entry = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = String(value);
    entry.append(term, detail);
    node.append(entry);
  }
}

function showTrail(rows) {
  const list = element('proof-trail');
  list.replaceChildren();
  for (const [label, detail] of rows) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const value = document.createElement('span');
    title.textContent = label;
    value.textContent = detail;
    item.append(title, value);
    list.append(item);
  }
}

function tokenAmount(raw) {
  const value = BigInt(raw);
  return String(value / 1000000n) + '.' + String(value % 1000000n).padStart(6,'0');
}

function showPublicProof(result, packet) {
  const rule = parseGuardRule(result.ruleName);
  const close = packet.ready.observations[0].close;
  const payout = tokenAmount(result.payoutRaw) + ' test mUSDC';
  const creation = result.steps.find(step => step.kind === 'create');
  const creationTime = new Date(creation.blockTime * 1000).toISOString().slice(11,19);
  const advance = rule.timestamp - creation.blockTime;
  element('proof-scope').textContent = 'Solana devnet · archived evidence';
  element('outcome-title').textContent = 'Signed payout verified';
  element('proof-summary').textContent = 'The authority signed ' + result.expectedSide + '. The redemption transferred ' + payout + ' from the market vault.';
  facts(element('proof-facts'), [
    ['Outcome', result.expectedSide], ['Threshold', '≥ $' + rule.threshold], ['Closing price', '$' + close],
    ['Observation minute (UTC)', rule.minuteUTC.slice(11,16)],
  ]);
  showTrail([
    ['Rule signed before observation', 'The creation block was timestamped ' + creationTime + ' UTC, ' + advance + ' seconds before the named Coinbase minute.'],
    ['HOLD before close', 'The closing price was still unavailable. The Guard returned no instruction.'],
    ['HOLD on the other side', 'The proposed ' + packet.wrongSide.decision.proposedSide + ' disagreed with the $' + close + ' close. The Guard returned no instruction.'],
    ['READY for ' + result.expectedSide, 'Both Coinbase interfaces reported the same close. The signed resolution matched the approved instruction.'],
    ['Claim paid', 'The winning position redeemed for ' + payout + '.'],
  ]);
  const labels = {create:'Create market',buyYes:'Buy YES',buyNo:'Buy NO',resolve:'Resolve ' + result.expectedSide,claim:'Redeem winnings'};
  const links = element('transaction-links');
  links.replaceChildren();
  for (const step of result.steps) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'https://explorer.solana.com/tx/' + step.signature + '?cluster=devnet';
    link.textContent = labels[step.kind];
    item.append(link);
    links.append(item);
    if (step.kind === 'claim') {
      element('public-claim').href = link.href;
      element('public-claim').hidden = false;
    }
  }
  element('public-transactions').hidden = false;
  facts(element('proof-identifiers'), [
    ['Market address', result.market], ['Resolution authority', result.authority], ['Rule bound to the account', result.ruleName],
    ['Observation start (UTC)', result.observationMinuteUTC], ['Resolution signature', packet.steps.resolve.signature],
  ]);
  element('proof-trust').textContent = 'This replay checks signatures, instructions and token balances from the supplied packet on your device. Open the five transactions on Solana Explorer to corroborate public execution. Both price interfaces report the same Coinbase venue.';
}

function showVerified(result, packet) {
  const local = result.scope === 'local-validator';
  const signed = result.signedMatch === true;
  const publishedBeforeObservation = result.signedCreation === true && result.scope === commitment.scope &&
    result.marketAddress === commitment.marketAddress && result.ruleName === commitment.ruleName &&
    result.createSignature === commitment.localCreationSignature;
  element('proof-precommit').hidden = !publishedBeforeObservation;
  element('proof-scope').textContent = local ? 'Local Solana runtime' : 'Solana devnet evidence';
  element('outcome-title').textContent = signed ? 'Signed instruction verified' : 'Unsigned decision replayed';
  element('proof-summary').textContent = signed
    ? 'The signed resolution matches the Guard instruction. The supplied account snapshots show a change from unresolved to ' + result.expectedSide + '.'
    : 'The saved market and price observations reproduce the proposed resolution. This packet ends before signing.';
  const close = result.sourceCloses[0]?.close;
  const rule = parseGuardRule(result.ruleName);
  facts(element('proof-facts'), [
    ['Outcome', result.expectedSide], ['Threshold', '≥ $' + rule.threshold], ['Closing price', '$' + close],
    ['Observation minute (UTC)', rule.minuteUTC.slice(11,16)],
  ]);
  const trail = [];
  if (publishedBeforeObservation) trail.push(['Rule published beforehand', 'GitHub recorded the commitment 2 minutes and 26 seconds before the Coinbase window opened.']);
  if (result.createSlot != null) trail.push(['Market created', 'Slot ' + result.createSlot + '. The creation instruction binds the exact rule to this market.']);
  if (result.earlySlot != null) trail.push(['HOLD before close', 'Slot ' + result.earlySlot + '. The observation minute was still open.']);
  trail.push(
    ['Closing price', 'Both Coinbase interfaces report $' + close + ' for the minute bound to the market.'],
    ['READY for ' + result.expectedSide, 'Slot ' + result.preSlot + '. Replay produces the approved market, authority and resolve_market instruction data.']
  );
  if (signed) trail.push(['After resolution', 'The authority’s Ed25519 signature verifies and the recorded market bytes show ' + result.expectedSide + '.']);
  if (result.claimRaw != null) {
    trail.push(['Claim paid', tokenAmount(result.claimRaw) + (local ? ' local test tokens.' : ' devnet mUSDC.') + ' The winning-token redemption accompanies the resolution.']);
  }
  showTrail(trail);
  facts(element('proof-identifiers'), [
    ['Market address', result.marketAddress], ['Resolution authority', result.authority],
    ['Rule bound to the account', result.ruleName], ['Observation start (UTC)', rule.minuteUTC],
    ['Slot before resolution', result.preSlot], ['Slot after resolution', result.postSlot],
    ['pm-AMM program', packet.instruction?.programId],
    ['Unsigned instruction data (hex)', packet.instruction?.dataHex], ['Resolution signature', result.signature],
  ]);
  element('proof-trust').textContent = local
    ? 'The market ran in a local Solana simulation. Its signatures and slots refer to that simulation. There is no public Solana transaction for this run. The two Coinbase interfaces report prices from one venue.'
    : 'The packet contains saved devnet RPC observations. Replay checks account relationships, price calculations and any included signature on this device. An independent devnet RPC can confirm public execution and finality.';
  if (!local && signed && /^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(result.signature)) {
    const link = document.createElement('a');
    link.href = 'https://explorer.solana.com/tx/' + result.signature + '?cluster=devnet';
    link.textContent = 'Open the signed transaction on Solana Explorer';
    element('proof-trust').append(' ',link);
  }
}

async function check(load, changedSide = '') {
  const run = ++activeCheck;
  element('proof-result').dataset.state = 'working';
  element('proof-result').setAttribute('aria-busy','true');
  element('proof-scope').textContent = 'Verification result';
  element('outcome-title').textContent = 'Verifying evidence…';
  element('proof-summary').textContent = '';
  element('rehearsal-replay').hidden = true;
  element('proof-facts').replaceChildren();
  element('proof-details').hidden = true;
  element('proof-precommit').hidden = true;
  element('public-transactions').hidden = true;
  element('public-claim').hidden = true;
  try {
    const uploaded = await load();
    if (run !== activeCheck) return;
    if (uploaded?.schema === 'xcapital.settlement-guard-rehearsal/1') {
      element('proof-result').dataset.state = 'rehearsal';
      element('outcome-title').textContent = 'Rehearsal file selected';
      element('proof-summary').textContent = 'Open the Guard’s rehearsal replay and choose this file to reproduce the archived proposal.';
      element('rehearsal-replay').hidden = false;
      return;
    }
    if (uploaded?.schema === PUBLIC_XCI2_SCHEMA) {
      const result = await verifyPublicXci2Lifecycle(uploaded);
      if (run !== activeCheck) return;
      showPublicProof(result, uploaded);
    } else {
      const result = await verifyGuardProof(uploaded);
      if (run !== activeCheck) return;
      showVerified(result, uploaded.proof ?? uploaded);
    }
    element('proof-result').dataset.state = 'verified';
    element('proof-details').hidden = false;
  } catch (error) {
    if (run !== activeCheck) return;
    element('proof-result').dataset.state = 'rejected';
    element('outcome-title').textContent = 'Proof rejected';
    const reason = error instanceof Error ? error.message : 'The packet could not be verified.';
    if (changedSide && reason === 'Archived proposal was not READY: SIDE_MISMATCH.') {
      const observed = example.ready.observations[0].close;
      const supported = changedSide === 'YES' ? 'NO' : 'YES';
      element('proof-summary').textContent = 'The altered proposal says ' + changedSide + '. The $' + observed + ' close supports ' + supported + ' under the signed rule (SIDE_MISMATCH).';
    } else {
      element('proof-summary').textContent = reason;
    }
  } finally {
    if (run === activeCheck) element('proof-result').setAttribute('aria-busy','false');
  }
}

element('example').addEventListener('click', () => void check(() => example));
element('altered').addEventListener('click', () => {
  const copy = structuredClone(example);
  const original = copy.expectedSide ?? copy.proposedSide;
  const changed = original === 'YES' ? 'NO' : 'YES';
  if (copy.schema === PUBLIC_XCI2_SCHEMA) {
    copy.expectedSide = changed;
    copy.ready.proof.proposedSide = changed;
    copy.ready.proposedSide = changed;
  } else {
    copy.proposedSide = changed;
  }
  void check(() => copy, changed);
});
element('proof-file').addEventListener('change', event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  void check(async () => {
    if (file.size > maxFileSize) throw new Error('Choose a proof packet up to 4 MiB.');
    try { return JSON.parse(await file.text()); }
    catch { throw new Error('Choose a valid JSON proof packet exported by Settlement Guard.'); }
  });
});
void check(() => example);
