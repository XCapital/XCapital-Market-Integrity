import { checkedMessage } from './guard-signed-message.js';
import { verifyLifecycleStages } from './guard-lifecycle-proof.js';
import { PROGRAM_ID, verifyLocalRawMarket, verifyRawMarket } from './chain.js';
import { canonical } from './receipt.js';
import { evaluateGuardRehearsal, parseGuardRule, readGuardSources } from './settlement-guard.js';

export const GUARD_PROOF_SCHEMA = 'xcapital.settlement-guard-proof/1';

function requireProof(condition, message) {
  if (!condition) throw new Error(message);
}
function same(actual, expected, message) {
  requireProof(canonical(actual) === canonical(expected), message);
}
function validTime(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= 8640000000000;
}
function unsignedInstruction(authority, market, side) {
  return {name:'resolve_market', programId:PROGRAM_ID, encoding:'hex',
    dataHex:'9b1750ad2e4a17ef' + (side === 'YES' ? '00' : '01'),
    keys:[{pubkey:authority, isSigner:true, isWritable:false}, {pubkey:market, isSigner:false, isWritable:true}]};
}

async function snapshot(packet, stage, rule, resolved) {
  const entry = packet[stage];
  requireProof(entry?.raw && validTime(entry.bankTime), 'Missing account bytes or invalid bank time in ' + stage + '.');
  const account = await (packet.scope === 'public-devnet' ? verifyRawMarket : verifyLocalRawMarket)(entry.raw);
  requireProof(account.checks.every(check => check.ok === true), 'Account, mint, or collateral validation failed in ' + stage + '.');
  requireProof(account.address === packet.marketAddress && account.authority === packet.authority && account.name === rule.name,
    'Market address, authority, or bound rule differs in ' + stage + '.');
  requireProof(account.startTs > 0 && account.startTs < rule.timestamp && account.startTs < account.endTs && account.endTs <= rule.timestamp + 60,
    'The market trading window is incompatible with the observation minute.');
  requireProof(account.resolved === resolved, 'Unexpected resolution state in ' + stage + '.');
  return account;
}

// Feed only the supplied bytes to the same strict decimal parser used for a fresh read.
// This function cannot make an external request. The HTTP date is an archived claim.
async function replaySources(packet, rule) {
  requireProof(Array.isArray(packet.sources) && packet.sources.length === 2, 'Two original Coinbase responses are required.');
  const responses = new Map();
  let latest = 0;
  for (const source of packet.sources) {
    const url = source?.links?.data;
    const date = Date.parse(source?.providerHttpDate);
    requireProof(typeof url === 'string' && !responses.has(url) && typeof source.rawBody === 'string' && source.rawBody.length <= 65536 &&
      Number.isFinite(date) && source.providerHttpDate === new Date(date).toISOString(), 'Invalid or duplicate archived Coinbase response.');
    requireProof(date <= (packet.pre.bankTime + 121) * 1000, 'Source response is too late for the reported pre-sign bank.');
    responses.set(url, source);
    latest = Math.max(latest, date);
  }
  const sources = await readGuardSources(rule, {now:() => latest, fetchImpl:async url => {
    const source = responses.get(String(url));
    requireProof(source, 'The archived source URL differs from the bound product or minute.');
    return new Response(source.rawBody, {headers:{Date:source.providerHttpDate}});
  }});
  for (const derived of sources) {
    const recorded = responses.get(derived.links.data);
    requireProof(recorded.name === derived.name && recorded.venue === derived.venue && recorded.error == null, 'Source identity or availability differs from the archived response.');
    same(recorded.candle, derived.candle, 'Claimed candle differs from its original response bytes.');
  }
  return sources;
}

function verifySignedResolution(record, expected, preSlot, postSlot, preTime, postTime) {
  const rpc = record?.transaction;
  requireProof(Number.isSafeInteger(rpc?.slot) && rpc.slot > preSlot && rpc.slot <= postSlot && validTime(rpc.blockTime) &&
    preTime <= rpc.blockTime && rpc.blockTime <= postTime, 'Resolution slot or block time is outside the pre/post evidence interval.');
  requireProof(rpc.meta?.err === null && Array.isArray(rpc.transaction) && rpc.transaction[1] === 'base64', 'Successful transaction metadata and original wire bytes are required.');
  const msg = checkedMessage(rpc.transaction[0], record.signature);
  const keys = msg.staticAccountKeys;
  const target = expected.keys[1].pubkey;
  const resolveInstructions = msg.compiledInstructions.filter(ix => {
    if (keys[ix.programIdIndex]?.toBase58() !== PROGRAM_ID) return false;
    const data = Array.from(ix.data, x => x.toString(16).padStart(2, '0')).join('');
    return data.startsWith('9b1750ad2e4a17ef') && keys[ix.accountKeyIndexes[1]]?.toBase58() === target;
  });
  requireProof(resolveInstructions.length === 1, 'Expected one direct signed resolution for the target market with statically bound addresses.');
  const ix = resolveInstructions[0];
  const [authorityIndex, marketIndex] = ix.accountKeyIndexes;
  const data = Array.from(ix.data, x => x.toString(16).padStart(2, '0')).join('');
  requireProof(ix.accountKeyIndexes.length === 2 && keys[authorityIndex]?.toBase58() === expected.keys[0].pubkey &&
    msg.isAccountSigner(authorityIndex) && (!msg.isAccountWritable(authorityIndex) || authorityIndex === 0) && !msg.isAccountSigner(marketIndex) && msg.isAccountWritable(marketIndex) && data === expected.dataHex,
    'Signed resolution does not match the approved authority, market, or winning side.');
  return rpc.slot;
}

/** Recompute a portable pre-sign decision, and when supplied, verify a signed settlement and post account.
 * Signatures cover the Solana message. Offline snapshots, block times, genesis and HTTP data remain source claims.
 */
export async function verifyGuardProof(input) {
  const envelope = input?.proof ? input : null;
  const packet = envelope ? envelope.proof : input;
  requireProof(packet?.schema === GUARD_PROOF_SCHEMA, 'Choose an XCI2 guard proof or a live Guard export containing a proof.');
  requireProof(['public-devnet','local-validator'].includes(packet.scope), 'Unknown proof environment.');
  const rule = parseGuardRule(packet.ruleName);
  requireProof(rule && ['YES','NO'].includes(packet.proposedSide), 'Invalid XCI2 rule or proposed side.');
  const pre = await snapshot(packet, 'pre', rule, false);
  const at = packet.pre.bankTime;
  requireProof(at >= rule.timestamp + 60 && at >= pre.endTs, 'The pre-sign bank precedes market expiry or candle completion.');
  const sources = await replaySources(packet, rule);
  const asOf = new Date(at * 1000).toISOString();
  const decision = evaluateGuardRehearsal({name:rule.name, proposedSide:packet.proposedSide, asOf, observations:sources});
  requireProof(decision.decision === 'READY', 'Archived proposal was not READY: ' + decision.code + '.');
  const instruction = unsignedInstruction(pre.authority, pre.address, decision.expectedSide);
  same(packet.instruction, instruction, 'Unsigned instruction differs from the independently reconstructed pm-AMM resolution.');
  for (const claimed of [envelope,packet.ready].filter(Boolean)) {
    requireProof(claimed.mode === (packet.scope === 'public-devnet' ? 'live' : 'local-svm') && claimed.decision === 'READY' && claimed.code === 'READY' &&
      claimed.marketAddress === pre.address && claimed.authority === pre.authority && claimed.proposedSide === packet.proposedSide &&
      claimed.expectedSide === decision.expectedSide && claimed.slot === pre.slot && claimed.bankTime === at && claimed.asOf === asOf,
      'Guard export fields disagree with the replayed proof.');
    same(claimed.rule, rule, 'Guard export rule changed.');
    same(claimed.instruction, instruction, 'Guard export instruction changed.');
    same(claimed.observations, decision.observations, 'Guard export price summaries changed.');
  }
  if (packet.wrongSide != null) {
    const wrong = packet.wrongSide;
    const opposite = packet.proposedSide === 'YES' ? 'NO' : 'YES';
    requireProof(wrong.mode === (packet.scope === 'public-devnet' ? 'live' : 'local-svm') && wrong.marketAddress === pre.address && wrong.authority === pre.authority &&
      wrong.slot === pre.slot && wrong.bankTime === at && wrong.asOf === asOf && wrong.proposedSide === opposite && wrong.expectedSide === decision.expectedSide &&
      wrong.code === 'SIDE_MISMATCH' && wrong.decision === 'HOLD' && wrong.instruction === null, 'Contrary-side HOLD differs from the archived evidence.');
    same(wrong.rule,rule,'Contrary-side HOLD targets a different rule.');
    same(wrong.observations,decision.observations,'Contrary-side HOLD cites different closing prices.');
  }
  let earlySlot = null;
  if (packet.early !== undefined) {
    const early = await snapshot(packet, 'early', rule, false);
    requireProof(early.slot < pre.slot && early.startTs === pre.startTs && early.endTs === pre.endTs && packet.early.bankTime >= early.startTs &&
      packet.early.bankTime < rule.timestamp + 60, 'Earlier evidence does not establish an open observation window.');
    if (packet.early.decision) {
      const earlier = packet.early.decision;
      requireProof(earlier.decision === 'HOLD' && earlier.code === 'WINDOW_OPEN' && earlier.instruction === null && earlier.slot === early.slot &&
        earlier.mode === (packet.scope === 'public-devnet' ? 'live' : 'local-svm') && ['YES','NO'].includes(earlier.proposedSide) && earlier.expectedSide === null &&
        earlier.asOf === new Date(packet.early.bankTime*1000).toISOString() && earlier.marketAddress === pre.address && earlier.authority === pre.authority && earlier.bankTime === packet.early.bankTime, 'Earlier Guard decision differs from the open-window evidence.');
      same(earlier.rule,rule,'Earlier HOLD targets a different rule.');
    }
    earlySlot = early.slot;
  }
  let post = null, postSlot = null, settlementSlot = null, signature = null;
  requireProof(Boolean(packet.post) === Boolean(packet.settlement), 'Signed settlement and post-account evidence must be supplied together.');
  if (packet.post) {
    post = await snapshot(packet, 'post', rule, true);
    requireProof(post.winningSide === (decision.expectedSide === 'YES' ? 1 : 2) && post.startTs === pre.startTs && post.endTs === pre.endTs &&
      post.collateralMint === pre.collateralMint, 'Post-settlement outcome or market identity differs from the approved proposal.');
    settlementSlot = verifySignedResolution(packet.settlement, instruction, pre.slot, post.slot, at, packet.post.bankTime);
    postSlot = post.slot;
    signature = packet.settlement.signature;
  }
  let lifecycle = {signedCreation:false,signedClaim:false,createSlot:null,claimSlot:null,claimRaw:null,tradeCount:0,tradeSlots:[]};
  if (['steps','created','postClaim','payoutRaw'].some(field => packet[field] !== undefined)) {
    requireProof(signature && earlySlot !== null, 'A complete lifecycle requires the early observation, settlement and post account.');
    const created = await snapshot(packet,'created',rule,false);
    const claimed = await snapshot(packet,'postClaim',rule,true);
    lifecycle = await verifyLifecycleStages(packet, {pre, post, created, claimed, earlySlot, postSlot, settlementSlot, rule});
  }
  return {...lifecycle, scope:packet.scope, preBankTime:at, postBankTime:packet.post?.bankTime ?? null, marketAddress:pre.address, authority:pre.authority, ruleName:rule.name, proposedSide:packet.proposedSide,
    expectedSide:decision.expectedSide, decision:'READY', earlySlot, preSlot:pre.slot, postSlot, settlementSlot, signature,
    signedMatch:signature !== null, sourceCloses:decision.observations, independentlyConfirmedOnChain:false,
    scopeNote:'Offline replay checks the supplied bytes and signatures. Inclusion, bank time and source origin require independent corroboration.'};
}
