import { evaluateGuardRehearsal, formatGuardRule, parseGuardRule } from '../src/settlement-guard.js';
import { PROGRAM_ID } from '../src/chain.js';
import { replayTradeTape } from '../src/coinbase-trade-tape.js';
import receipt from './evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json';
import tape from './evidence/settlement-guard-tape.json';

const ruleName = 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
const referencePath = '/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json';
const publicKeyPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/u;
const scenarios = new Map([
  ['early', { proposedSide: 'NO', asOf: '2026-12-02T10:35:41.000Z' }],
  ['wrong-side', { proposedSide: 'YES', asOf: '2026-12-02T10:36:00.000Z' }],
  ['ready', { proposedSide: 'NO', asOf: '2026-12-02T10:36:00.000Z' }],
  ['equality', { name: 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.24', proposedSide: 'YES', asOf: '2026-12-02T10:36:00.000Z' }],
]);
const byId = id => document.getElementById(id);
let selectedReport;
let liveReport;
let liveExpiry;
let pendingLive;

function buildRehearsal(scenario) {
  const input = { name: ruleName, ...scenarios.get(scenario), observations: receipt.evidence };
  return {
    schema: 'xcapital.settlement-guard-rehearsal/1',
    scenario,
    referenceReceipt: { path: referencePath, digest: receipt.digest },
    input,
    decision: evaluateGuardRehearsal(input),
  };
}

function explain(decision) {
  const price = decision.observations[0]?.close;
  switch (decision.code) {
    case 'WINDOW_OPEN':
      return 'Wait 19 seconds. At 10:35:41 UTC the 10:35 candle is still open. Its closing price becomes eligible at 10:36:00.';
    case 'SIDE_MISMATCH':
      return 'The minute closed at $' + price + ', below $' + decision.rule.threshold + '. The rule gives ' + decision.expectedSide + '. The proposal asks to settle ' + decision.proposedSide + '.';
    case 'READY':
      if (price === decision.rule.threshold) {
        return 'The close was $' + price + ', exactly the rehearsal threshold. Equality counts under ≥, so the proposed YES matches. Both Coinbase interfaces agree.';
      }
      return 'The minute closed at $' + price + ', below $' + decision.rule.threshold + '. Both Coinbase interfaces agree. The proposed ' + decision.proposedSide + ' matches the rehearsal rule.';
    default: return decision.reason;
  }
}

function showScenario(scenario) {
  if (!scenarios.has(scenario)) scenario = 'early';
  selectedReport = buildRehearsal(scenario);
  const decision = selectedReport.decision;
  for (const button of document.querySelectorAll('[data-scenario]')) {
    button.setAttribute('aria-pressed', String(button.dataset.scenario === scenario));
  }
  byId('guard-result').dataset.state = decision.decision.toLowerCase();
  byId('decision-word').textContent = decision.decision;
  byId('decision-reason').textContent = explain(decision);
  byId('active-threshold').textContent = 'SOL/USD minute close ≥ $' + decision.rule.threshold;
  byId('fact-threshold').textContent = '$' + decision.rule.threshold;
  byId('bound-name').textContent = decision.rule.name;
  byId('fact-side').textContent = decision.proposedSide;
  byId('fact-outcome').textContent = decision.expectedSide ?? 'Pending';
  byId('fact-instruction').textContent = 'None';
  byId('point-early').dataset.active = String(scenario === 'early');
  byId('point-close').dataset.active = String(scenario !== 'early');
  byId('guard-result').setAttribute('aria-busy', 'false');
  byId('export-report').disabled = false;
}

function downloadJson(value, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showTradeTape() {
  const summary = replayTradeTape(tape);
  byId('trade-heading').textContent = summary.count + ' trades, ' + summary.touches + ' threshold touches';
  byId('trade-facts').textContent = 'Original $72.30 case. Both Coinbase interfaces recorded the same trades. The last trade before the minute and the first threshold touch give different sides.';
  const quotes = [
    ['Last before the minute', summary.previous],
    ['First threshold touch', summary.firstTouch],
    ['Last before estimated resolution time', summary.latestBeforeResolution],
  ];
  for (const [label, trade] of quotes) {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    const time = document.createElement('time');
    term.textContent = label;
    const instant = new Date(trade.time).toISOString();
    time.dateTime = trade.time;
    time.textContent = instant.slice(11, 23) + ' UTC';
    value.append('$' + trade.price, time);
    row.append(term, value);
    byId('trade-quotes').append(row);
  }
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

function sameData(a, b) {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function feedback(id, message, state = 'ok') {
  const element = byId(id);
  element.textContent = message;
  element.dataset.state = state;
}

async function replayFile() {
  const file = byId('replay-file').files[0];
  if (!file) return feedback('replay-status', '');
  try {
    if (file.size > 256 * 1024) throw new Error('Choose a decision file smaller than 256 KiB.');
    const saved = JSON.parse(await file.text());
    if (file !== byId('replay-file').files[0]) return;
    if (saved?.schema !== 'xcapital.settlement-guard-rehearsal/1' || !scenarios.has(saved.scenario)) {
      throw new Error('Choose a Settlement Guard rehearsal decision exported from this page.');
    }
    const original = buildRehearsal(saved.scenario);
    if (!sameData(saved.referenceReceipt, original.referenceReceipt) || !sameData(saved.input, original.input)) {
      throw new Error('The saved policy, proposal or observations differ from the selected archived example.');
    }
    const replay = evaluateGuardRehearsal(saved.input);
    if (!sameData(saved.decision, replay)) throw new Error('The saved decision differs from the recalculated guard result.');
    if (!sameData(saved, original)) throw new Error('The saved file contains extra or changed decision fields.');
    feedback('replay-status', 'Reproduced ' + replay.decision + ' · ' + replay.code + '. The saved proposal and observations match this archived example.');
  } catch (error) {
    if (file !== byId('replay-file').files[0]) return;
    feedback('replay-status', error instanceof SyntaxError ? 'The file contains invalid JSON.' : error.message, 'error');
  }
}

const minuteMs = 60000;
let minuteEdited = false;
let composerTick;

// datetime-local is a wall-clock input. Its displayed fields deliberately represent UTC.
function utcMinute(ms) {
  return new Date(ms).toISOString().slice(0, 16);
}

function composeRule(refreshSuggestion = false) {
  const now = Date.now();
  const field = byId('policy-minute');
  byId('policy-clock').textContent = 'Current device time ' + utcMinute(now).replace('T', ' ') + ' UTC.';
  field.min = utcMinute((Math.floor(now / minuteMs) + 1) * minuteMs);
  if (refreshSuggestion && !minuteEdited && (!field.value || field.value < field.min)) {
    field.value = utcMinute(Math.ceil((now + 15 * minuteMs) / minuteMs) * minuteMs);
  }
  const minuteUTC = field.value + ':00.000Z';
  const instant = Date.parse(minuteUTC);
  const price = /^(0|[1-9][0-9]{0,5})(?:\.([0-9]{1,2}))?$/u.exec(byId('policy-threshold').value.trim());
  const threshold = price ? price[1] + '.' + (price[2] ?? '').padEnd(2, '0') : null;
  const name = instant > now ? formatGuardRule({minuteUTC, threshold}) : null;
  byId('policy-name').value = name ?? '';
  byId('copy-rule').disabled = !name;
  if (Number.isFinite(instant) && instant <= now) {
    feedback('policy-status', 'That UTC minute has started. Choose a future observation minute for a new market.', 'error');
    return;
  }
  feedback('policy-status', name
    ? new TextEncoder().encode(name).length + ' of 64 bytes. YES when the completed Coinbase SOL-USD minute closes at or above $' + threshold + '.'
    : 'Enter a future UTC minute and a positive USD threshold of up to six whole digits and two decimals.', name ? 'ok' : 'error');
}

function refreshOpenComposer() {
  clearTimeout(composerTick);
  if (!byId('prepare').open || document.hidden) return;
  composeRule(true);
  composerTick = setTimeout(refreshOpenComposer, minuteMs - Date.now() % minuteMs);
}

async function copyRule() {
  composeRule();
  const field = byId('policy-name');
  if (!field.value) return;
  try {
    await navigator.clipboard.writeText(field.value);
    feedback('policy-status', 'Exact market name copied.');
  } catch {
    field.focus();
    field.select();
    feedback('policy-status', 'The exact market name is selected. Use your device’s Copy command.');
  }
}

function unexpired(bankTime) {
  const age = Date.now() - bankTime * 1000;
  return Number.isSafeInteger(bankTime) && age >= 0 && age < 120000;
}

function matchesHandoff(data, market, authority, side) {
  const instruction = data.instruction;
  const keys = [
    {pubkey: authority, isSigner: true, isWritable: false},
    {pubkey: market, isSigner: false, isWritable: true},
  ];
  const rule = parseGuardRule(data.rule?.name);
  return data.code === 'READY' && data.expectedSide === side && rule && sameData(data.rule, rule) &&
    Number.isSafeInteger(data.slot) && data.slot > 0 && unexpired(data.bankTime) &&
    data.asOf === new Date(data.bankTime * 1000).toISOString() && data.bankTime >= rule.timestamp + 60 &&
    instruction?.name === 'resolve_market' && instruction.programId === PROGRAM_ID &&
    instruction.encoding === 'hex' && instruction.dataHex === '9b1750ad2e4a17ef' + (side === 'YES' ? '00' : '01') &&
    sameData(instruction.keys, keys);
}

function discardHandoff() {
  clearTimeout(liveExpiry);
  liveReport = null;
  byId('export-live').hidden = true;
}

function expireHandoff() {
  discardHandoff();
  feedback('live-status', 'The account observation has expired. Run the read-only check again before exporting an instruction.', 'error');
}

function clearLive() {
  pendingLive?.abort();
  pendingLive = null;
  discardHandoff();
  byId('check-live').disabled = false;
  byId('live-form').setAttribute('aria-busy', 'false');
  feedback('live-status', '');
}

async function checkLive(event) {
  event.preventDefault();
  clearLive();
  const controller = new AbortController();
  pendingLive = controller;
  const form = byId('live-form');
  const market = byId('market-address').value.trim();
  const authority = byId('authority-address').value.trim();
  const side = byId('live-side').value;
  const query = new URLSearchParams({market, authority, side});
  form.setAttribute('aria-busy', 'true');
  byId('check-live').disabled = true;
  feedback('live-status', 'Reading Solana devnet and checking the proposed instruction…');
  try {
    const response = await fetch('/api/guard?' + query, {
      cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(24000)]),
    });
    const data = await response.json();
    if (pendingLive !== controller) return;
    if (data.mode !== 'live' || data.marketAddress !== market || data.authority !== authority || data.proposedSide !== side) {
      throw new Error('The service did not return a live decision for this proposal.');
    }
    if (data.decision === 'HOLD' && data.instruction == null) {
      feedback('live-status', 'HOLD · ' + data.code + '. ' + data.reason + ' No instruction prepared.', 'error');
      return;
    }
    if (!response.ok || data.decision !== 'READY' || !matchesHandoff(data, market, authority, side)) {
      throw new Error('The service could not provide an unsigned instruction for this proposal.');
    }
    liveReport = data;
    feedback('live-status', 'READY for authority review. Rule ' + data.rule.name + ' · finalized slot ' + data.slot + '. Review the unsigned instruction and recheck the account before signing elsewhere.');
    byId('export-live').hidden = false;
    liveExpiry = setTimeout(expireHandoff, Math.max(0, data.bankTime * 1000 + 120000 - Date.now()));
  } catch (error) {
    if (pendingLive !== controller) return;
    const reason = error.name === 'TimeoutError' ? 'The live check timed out.' : error.message;
    feedback('live-status', 'Live check unavailable. ' + reason + ' No instruction prepared.', 'error');
  } finally {
    if (pendingLive === controller) {
      pendingLive = null;
      form.setAttribute('aria-busy', 'false');
      byId('check-live').disabled = false;
    }
  }
}

for (const button of document.querySelectorAll('[data-scenario]')) {
  button.addEventListener('click', () => {
    showScenario(button.dataset.scenario);
    const url = new URL(location.href);
    url.searchParams.set('scenario', button.dataset.scenario);
    history.replaceState(null, '', url);
  });
}
byId('export-report').addEventListener('click', () => {
  downloadJson(selectedReport, 'xcapital-guard-' + selectedReport.scenario + '.json');
});
byId('replay-file').addEventListener('change', replayFile);
byId('live-form').addEventListener('input', clearLive);
byId('live-form').addEventListener('submit', checkLive);
byId('export-live').addEventListener('click', () => {
  if (!liveReport) return;
  if (!unexpired(liveReport.bankTime)) return expireHandoff();
  downloadJson(liveReport, 'xcapital-unsigned-resolution-' + liveReport.marketAddress + '.json');
});
byId('prefill-original').addEventListener('click', () => {
  clearLive();
  byId('market-address').value = receipt.market.address;
  byId('authority-address').value = receipt.market.authority;
  byId('live-side').value = receipt.actual;
  feedback('live-status', 'Original market and authority filled in. Run the check to request a fresh account observation.');
});
byId('policy-minute').addEventListener('input', () => {
  minuteEdited = true;
  composeRule();
});
byId('policy-minute').addEventListener('focus', () => { composeRule(true); });
byId('policy-threshold').addEventListener('input', () => { composeRule(); });
byId('copy-rule').addEventListener('click', copyRule);
byId('prepare').addEventListener('toggle', refreshOpenComposer);
window.addEventListener('focus', refreshOpenComposer);
document.addEventListener('visibilitychange', refreshOpenComposer);
composeRule(true);
const params = new URLSearchParams(location.search);
if (publicKeyPattern.test(params.get('market')) && publicKeyPattern.test(params.get('authority'))) {
  byId('market-address').value = params.get('market');
  byId('authority-address').value = params.get('authority');
  byId('live').open = true;
}

for (const id of ['replay', 'live', 'prepare']) {
  document.querySelector('a[href="#' + id + '"]').addEventListener('click', () => { byId(id).open = true; });
}
if (['#replay', '#live', '#prepare'].includes(location.hash)) byId(location.hash.slice(1)).open = true;

showScenario(new URLSearchParams(location.search).get('scenario'));
const candle = receipt.evidence.find(row => row.name === 'Coinbase Exchange').candle;
byId('archived-high').textContent = '$' + candle.high.toFixed(2);
byId('archived-close').textContent = '$' + candle.close.toFixed(2);
try {
  showTradeTape();
} catch {
  byId('trade-facts').textContent = 'The archived trade rows could not be reconciled. The original source responses remain available below.';
}
