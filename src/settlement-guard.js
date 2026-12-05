import { PROGRAM_ID, RPC_URL, readMarket, verifyLocalRawMarket } from './chain.js';
import { exchangeCandlesUrl } from './coinbase.js';

const prefix = 'XCI2:CB:SOL-USD:1M:CLOSE:';
const rulePattern = /^XCI2:CB:SOL-USD:1M:CLOSE:(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)Z:GE:((?:0|[1-9]\d{0,5})\.\d{2})$/u;
const usdPattern = /^(0|[1-9]\d{0,8})(?:\.(\d{1,8}))?$/u;
const names = ['Coinbase Exchange', 'Coinbase Advanced Trade'];
const prices = ['low', 'high', 'open', 'close'];
const maxBankAgeMs = 120000;

function fixed(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  const match = usdPattern.exec(text);
  if (!match || match[0] !== text) return null;
  return BigInt(match[1]) * 100000000n + BigInt((match[2] ?? '').padEnd(8, '0'));
}

export function parseGuardRule(name) {
  if (typeof name !== 'string' || name.length > 64) return null;
  const m = rulePattern.exec(name);
  if (!m || m[0] !== name || fixed(m[6]) === 0n) return null;
  const minuteUTC = m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00.000Z';
  const ms = Date.parse(minuteUTC);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== minuteUTC) return null;
  return { name, kind:'coinbase-minute-close-v2', product:'SOL-USD', venue:'Coinbase',
    minuteUTC, timestamp:ms / 1000, endsAt:new Date(ms + 60000).toISOString(), threshold:m[6], operator:'>=' };
}

export function formatGuardRule({minuteUTC, threshold} = {}) {
  const match = typeof minuteUTC === 'string' && /^(20\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d):00(?:\.000)?Z$/u.exec(minuteUTC);
  if (!match || match[0] !== minuteUTC || typeof threshold !== 'string') return null;
  const [,y,m,d,h,min] = match;
  const name = prefix + y + m + d + 'T' + h + min + 'Z:GE:' + threshold;
  return parseGuardRule(name)?.name ?? null;
}

function sourceUrls(t) {
  return [exchangeCandlesUrl(t), 'https://api.coinbase.com/api/v3/brokerage/market/products/SOL-USD/candles?start=' +
    (t - 60) + '&end=' + (t + 60) + '&granularity=ONE_MINUTE'];
}

function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(value)) return NaN;
  const ms = Date.parse(value);
  const canonical = value.includes('.') ? value : value.slice(0,-1) + '.000Z';
  return Number.isFinite(ms) && new Date(ms).toISOString() === canonical ? ms : NaN;
}

function readPair(evidence, rule) {
  if (!Array.isArray(evidence)) return null;
  const urls = sourceUrls(rule.timestamp);
  const pair = [];
  for (const [i,name] of names.entries()) {
    const matches = evidence.filter(row => row?.name === name);
    if (matches.length !== 1) return null;
    const source = matches[0], candle = source.candle;
    const allowed = i === 0 ? [urls[0], exchangeCandlesUrl(rule.timestamp,'epoch'), exchangeCandlesUrl(rule.timestamp,'milliseconds')] : [urls[1]];
    if (source.error != null || (source.source !== undefined && source.source !== name) || source.venue !== 'Coinbase SOL-USD spot' || !allowed.includes(source.links?.data)
        || (source.url != null && source.url !== source.links.data) || !candle || candle.timestamp !== rule.timestamp) return null;
    const values = prices.map(field => fixed(candle[field]));
    if (values.some(n => n === null || n <= 0n)) return null;
    const [low, high, open, close] = values;
    if (low > open || low > close || high < open || high < close || !(fixed(candle.volume) > 0n)) return null;
    pair.push({name, url:source.links.data, close:String(candle.close), values});
  }
  return pair;
}

function baseDecision({name, proposedSide, asOf}, mode) {
  return {mode, decision:'HOLD', code:null, reason:'', rule:parseGuardRule(name), proposedSide:proposedSide ?? null,
    asOf:asOf ?? null, expectedSide:null, observations:[], instruction:null};
}

function hold(result, code, reason) {
  return {...result, decision:'HOLD', code, reason, instruction:null};
}

// The pre-sign guard and the post-settlement auditor use exactly the same price semantics.
export function compareGuardClose(rule, evidence) {
  const pair = readPair(evidence, rule);
  if (!pair) return {code:'EVIDENCE_INVALID',reason:'Both Coinbase interfaces must return a valid SOL-USD candle for the bound minute.',observations:[],expectedSide:null};
  const observations = pair.map(({name,url,close}) => ({name,url,close}));
  if (pair[0].values.some((v,i) => v !== pair[1].values[i])) {
    return {code:'SOURCE_CONFLICT',reason:'The Coinbase interfaces disagree on prices in the bound minute.',observations,expectedSide:null};
  }
  return {code:null,observations,expectedSide:pair[0].values[3] >= fixed(rule.threshold) ? 'YES' : 'NO'};
}

export function validGuardMarketWindow(market, rule) {
  return market.startTs > 0 && market.startTs < rule.timestamp && market.startTs < market.endTs && market.endTs <= rule.timestamp + 60;
}

function evaluate(result, evidence) {
  const {rule, proposedSide, asOf} = result;
  if (!rule) return hold(result,'POLICY_INVALID','Bind the exact versioned SOL-USD minute-close rule to the market name.');
  if (proposedSide !== 'YES' && proposedSide !== 'NO') return hold(result,'SIDE_INVALID','Choose YES or NO.');
  const at = instant(asOf);
  if (!Number.isFinite(at)) return hold(result,'TIME_INVALID','A valid UTC evaluation time is required.');
  if (at < (rule.timestamp + 60) * 1000) return hold(result,'WINDOW_OPEN','The named UTC minute has not closed.');
  const outcome = compareGuardClose(rule, evidence);
  result = {...result, observations:outcome.observations, expectedSide:outcome.expectedSide};
  if (outcome.code) return hold(result,outcome.code,outcome.reason);
  const expectedSide = outcome.expectedSide;
  if (expectedSide !== proposedSide) return hold(result,'SIDE_MISMATCH','The proposed side differs from the outcome of the bound closing-price comparison.');
  return {...result, decision:'READY', code:'READY', reason:'Both Coinbase interfaces agree on the close and the proposed side matches.'};
}

/** Historical or hypothetical replay. It never issues an instruction. */
export function evaluateGuardRehearsal(input = {}) {
  const fields = input ?? {};
  return evaluate(baseDecision(fields, 'rehearsal'), fields.observations);
}

async function bankTimestamp(rpcUrl, slot, fetchImpl, signal) {
  const response = await fetchImpl(rpcUrl, {method:'POST', redirect:'error', signal,
    headers:{'content-type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0', id:1, method:'getBlockTime', params:[slot]})});
  if (!response.ok) throw new Error('RPC block time unavailable');
  const body = await response.json();
  if (body.jsonrpc !== '2.0' || body.id !== 1 || body.error || !Number.isSafeInteger(body.result) || body.result <= 0 || body.result > 8640000000000) throw new Error('Invalid finalized block time');
  return body.result;
}

// Exchange supplies JSON numbers and Advanced Trade supplies decimal strings. Read numeric
// tokens as written, so a rounded binary float cannot turn a below-threshold close into equality.
async function liveObservation(index, rule, fetchImpl, signal, now) {
  const url = sourceUrls(rule.timestamp)[index];
  const response = await fetchImpl(url,{headers:{Accept:'application/json'},cache:'no-store',redirect:'error',signal});
  if (!response.ok || response.redirected) throw new Error('Source unavailable');
  const sourceTime = Date.parse(response.headers.get('Date'));
  if (!Number.isFinite(sourceTime) || sourceTime < (rule.timestamp + 60) * 1000 || sourceTime > now() + 1000)
    throw new Error('The venue has not dated the response after candle completion');
  if (Number(response.headers.get('Content-Length')) > 65536) throw new Error('Candle response too large');
  const rawBody = await response.text();
  if (new TextEncoder().encode(rawBody).length > 65536) throw new Error('Candle response too large');
  const payload = JSON.parse(rawBody, (_key, value, context) => {
    if (typeof value !== 'number') return value;
    if (typeof context?.source !== 'string') throw new Error('Exact decimal source unavailable');
    return context.source;
  });
  const rows = index === 0 ? payload : payload?.candles;
  if (!Array.isArray(rows)) throw new Error('Missing candle list');
  const target = rows.filter(row => (index === 0 ? row?.[0] : row?.start) === String(rule.timestamp));
  if (target.length !== 1) throw new Error('Missing or duplicate candle');
  const row = target[0];
  const [low,high,open,close,volume] = index === 0 ? row.slice(1,6) : [row.low,row.high,row.open,row.close,row.volume];
  return {name:names[index],venue:'Coinbase SOL-USD spot',links:{data:url},rawBody,providerHttpDate:new Date(sourceTime).toISOString(),
    candle:{timestamp:rule.timestamp, low,high,open,close,volume}};
}

export function readGuardSources(rule,{fetchImpl=globalThis.fetch,signal,now=Date.now}={}) {
  return Promise.all(names.map((_name,i) => liveObservation(i,rule,fetchImpl,signal,now)));
}

/** Builds unsigned account metas and instruction data after fresh RPC and source reads.
 * A matching signer address identifies the required signer. Possession and execution are separate.
 * Solana finality and account state rely on the serving RPC. Recheck before signing elsewhere.
 */
export function prepareGuardInstruction(input = {}, options = {}) {
  return prepareInstruction(input,options,null);
}

// Explicit local-validator entry. Neither the devnet entry nor its HTTP route can select this scope.
export function prepareLocalGuardInstruction(input = {}, options = {}) {
  return prepareInstruction(input,options,{read:options.readLocalAccount,bankTime:options.localBankTime});
}

async function prepareInstruction(input, options, local) {
  const {marketAddress, authority, proposedSide, expectedName, signal:callerSignal} = input ?? {};
  const {rpcUrl = RPC_URL, fetchImpl = globalThis.fetch} = options;
  const now = typeof options.now === 'function' ? options.now : options.now === undefined ? Date.now : () => options.now;
  const signal = callerSignal ? AbortSignal.any([callerSignal,AbortSignal.timeout(18000)]) : AbortSignal.timeout(18000);
  let result = {...baseDecision({proposedSide}, local ? 'local-svm' : 'live'), marketAddress:marketAddress ?? null, authority:authority ?? null,slot:null,bankTime:null};
  if (typeof marketAddress !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/u.test(marketAddress))
    return hold(result,'ACCOUNT_INVALID','Supply the canonical market address.');
  if (typeof authority !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/u.test(authority))
    return hold(result,'AUTHORITY_MISMATCH','Supply the public key of the intended resolution authority.');
  let market;
  try {
    market = local ? await verifyLocalRawMarket(await local.read(marketAddress)) : await readMarket(marketAddress,{rpcUrl,fetchImpl,signal});
  } catch {
    return hold(result,'ACCOUNT_UNAVAILABLE',local ? 'A verified local-validator account observation is required.' : 'A verified finalized devnet account observation is required.');
  }
  result = {...result,rule:parseGuardRule(market.name), slot:market.slot};
  if (!market.checks.every(check => check.ok === true) || market.address !== marketAddress)
    return hold(result,'ACCOUNT_INVALID','The market, collateral vault or outcome mint failed its identity checks.');
  if (market.authority !== authority) return hold(result,'AUTHORITY_MISMATCH','The supplied authority differs from the authority in the market account.');
  if (!result.rule || (expectedName !== undefined && expectedName !== market.name))
    return hold(result,'POLICY_INVALID','The market account must bind the exact intended versioned close rule.');
  if (market.resolved || market.winningSide !== 0) return hold(result,'ALREADY_RESOLVED','The market already records an outcome.');
  const {rule} = result;
  if (!validGuardMarketWindow(market,rule))
    return hold(result,'MARKET_WINDOW_INVALID','The market must start before the observation minute and stop trading by its close.');
  const bankLabel = local ? 'Local validator bank' : 'Finalized bank';
  let bankTime;
  try {
    bankTime = local ? local.bankTime : await bankTimestamp(rpcUrl,market.slot,fetchImpl,signal);
    if (!Number.isSafeInteger(bankTime) || bankTime <= 0 || !Number.isFinite(new Date(bankTime * 1000).getTime())) throw new Error('Invalid bank time');
  }
  catch { return hold(result,'ACCOUNT_UNAVAILABLE',bankLabel+' observation requires a valid bank time.'); }
  result = {...result,bankTime,asOf:new Date(bankTime * 1000).toISOString()};
  const recent = () => {
    const age = now() - bankTime * 1000;
    return Number.isFinite(age) && age >= 0 && age < maxBankAgeMs;
  };
  if (!recent()) return hold(result,'ACCOUNT_STALE',bankLabel+' must be less than two minutes old and no later than the current clock.');
  if (bankTime < rule.timestamp + 60) return hold(result,'WINDOW_OPEN',bankLabel+' is earlier than the end of the observation minute.');
  if (bankTime < market.endTs) return hold(result,'MARKET_OPEN',bankLabel+' is earlier than the market deadline.');
  if (proposedSide !== 'YES' && proposedSide !== 'NO') return hold(result,'SIDE_INVALID','Choose YES or NO.');
  let sources;
  try { sources = await readGuardSources(rule,{fetchImpl,signal,now}); }
  catch { return hold(result,'EVIDENCE_INVALID','Both interfaces must return complete, post-close Coinbase SOL-USD evidence.'); }
  const decision = evaluate(result,sources);
  if (decision.decision !== 'READY') return decision;
  if (!recent()) return hold(result,'ACCOUNT_STALE','Refresh the market account observation before preparing the instruction.');
  // Anchor sha256("global:resolve_market")[0..8], followed by the pm-AMM Side enum.
  const dataHex = '9b1750ad2e4a17ef' + (decision.expectedSide === 'YES' ? '00' : '01');
  const instruction = {name:'resolve_market',programId:PROGRAM_ID,encoding:'hex',dataHex,
    keys:[{pubkey:authority,isSigner:true,isWritable:false},{pubkey:marketAddress,isSigner:false,isWritable:true}]};
  const proof = {schema:'xcapital.settlement-guard-proof/1',scope:local ? 'local-validator' : 'public-devnet',marketAddress,authority,ruleName:market.name,
    proposedSide,pre:{raw:market.raw,bankTime},sources,instruction};
  return {...decision,instruction,proof};
}
