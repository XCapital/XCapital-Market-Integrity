import { auditMarketRule, parseRule } from './rules.js';
import settlement from '../public/evidence/settlement-transaction.json' with { type: 'json' };
import { SCHEMA, GUARD_AUDIT_SCHEMA, receiptDigest } from './receipt.js';

import {parseGuardRule} from './settlement-guard.js';
import {auditGuardSettlement} from './guard-settlement-audit.js';
import { DEVNET_GENESIS } from './chain.js';
import { auditCoinbaseRule, parseCoinbaseRule } from './coinbase.js';
export const EXPLORER = 'https://explorer.solana.com/address/';
export function explorer(key) { return `${EXPLORER}${encodeURIComponent(key)}?cluster=devnet`; }

export function marketSummary(account, time, guard = parseGuardRule(account.name)) {
  return {
    address: account.address, name: account.name, marketId: account.marketId,
    authority: account.authority, group: account.group ?? null,
    startTs: account.startTs, endTs: account.endTs, resolved: account.resolved,
    side: account.winningSide === 1 ? 'YES' : account.winningSide === 2 ? 'NO' : null,
    status: account.resolved ? 'Resolved' : account.endTs * 1000 <= time ? 'Awaiting resolution' : 'Open',
    bound: Boolean(parseRule(account.name) || guard),
    reference: !!parseCoinbaseRule(account.name),
  };
}

const verdicts = {
  match: ['Settlement matched', 'pass'], mismatch: ['Settlement mismatch', 'fail'],
  corroborated: ['Settlement corroborated', 'pass'], contradicted: ['Reference contradicts settlement', 'fail'],
  ambiguous: ['Outcome ambiguous', 'warn'], source_conflict: ['Sources disagree', 'fail'], pending: ['Observation pending', 'warn'],
  unavailable: ['Evidence unavailable', 'unknown'], unresolved: ['Outcome not recorded', 'warn'],
  unbound: ['No bound outcome rule', 'unknown'],
};

export async function auditAccount(account, options = {}) {
  if ((account.cluster && account.cluster !== 'devnet') || (account.raw?.cluster && account.raw.cluster !== 'devnet') || account.raw?.runtime) {
    throw new Error('Public market audits require a devnet observation. Use the signed packet verifier for a local validator.');
  }
  const reference = parseCoinbaseRule(account.name);
  const guard = options.legacyRules ? null : parseGuardRule(account.name);
  const ruleAudit = guard ? await auditGuardSettlement(account,guard,options) : await (reference ? auditCoinbaseRule : auditMarketRule)(account,options);
  const now = new Date(account.verifiedAt ?? Date.now());
  const market = marketSummary(account, now.getTime(),guard);
  const checks = account.checks.map(check => ({id: check.id, label: check.label,
    status: check.ok === true ? 'pass' : check.ok === false ? 'fail' : 'unknown', detail: check.detail}));
  const check = (id, label, status, detail) => checks.push({id,label,status,detail});
  const vaultAmount = account.vaultBalanceRaw == null ? null : BigInt(account.vaultBalanceRaw);
  check('vault-funding', 'Collateral balance', vaultAmount === null ? 'unknown' : vaultAmount === 0n && !market.resolved ? 'warn' : 'pass',
    vaultAmount === null ? 'No verified vault balance was available.' : `${formatMicro(vaultAmount)} devnet mUSDC at the account-read slot. This balance alone does not establish solvency.`);
  check('expiry', 'Settlement window', market.status === 'Awaiting resolution' ? 'warn' : 'pass',
    market.status === 'Awaiting resolution' ? 'The market deadline has passed and its authority has yet to record a winner.' : `Market deadline ${new Date(market.endTs * 1000).toISOString()}. The on-chain state is ${market.status.toLowerCase()}.`);
  check('rule-binding',reference ? 'Venue and observation window' : 'Settlement rule',ruleAudit.rule ? 'pass' : 'unknown',(guard ? 'The exact XCI2 market name binds Coinbase SOL-USD, its UTC minute close and an inclusive threshold of $' + guard.threshold + '.' : ruleAudit.rule?.description) ?? 'The on-chain question has no supported independent outcome check.');
  const [label, severity] = verdicts[ruleAudit.status];
  if (ruleAudit.rule) check('resolution',guard ? 'Bound Coinbase minute close' : reference ? 'Venue corroboration' : 'Independent outcome check',severity,ruleAudit.explanation);
  const identityFailure = account.checks.some(c => c.ok !== true);
  const evidence = [{source:'Solana Explorer',url:explorer(account.address),detail:`pm-AMM account at finalized slot ${account.slot}`},
    {source:'Collateral vault',url:explorer(account.vaultAddress),detail:'Devnet SPL token account'}];
  const transaction = settlement.cases.map(item=>item.proof).find(proof=>proof.market===market.address && proof.marketId===market.marketId && proof.authority===market.authority && proof.winningSide===market.side && proof.slot <= account.slot);
  if(transaction) {
    evidence.push({source:'Settlement transaction',url:transaction.explorer,detail:`Finalized resolve_market at slot ${transaction.slot} · ${new Date(transaction.blockTime*1000).toISOString()}`,signature:transaction.signature,slot:transaction.slot,blockTime:transaction.blockTime});
    if(reference && transaction.blockTime < reference.timestamp+60) {
      check('resolution-timing','Resolution timing','warn','The authority settled before the full reference minute closed. The full-minute comparison is retrospective.');
    }
  }
  for (const source of ruleAudit.sources) evidence.push({source:source.name,url:source.links.data ?? source.links.height,detail:source.error ?? source.detail ?? (guard && source.candle ? 'Archived Coinbase minute close $' + source.candle.close + ' · response dated ' + source.providerHttpDate : source.hash ? `${source.txCount} transactions · ${source.confirmations} confirmations` : 'Target height pending'),...source});
  const report = {
    schema: guard ? GUARD_AUDIT_SCHEMA : SCHEMA, mode:'live', market,
    chain:{cluster:'devnet',commitment:'finalized',genesisHash:DEVNET_GENESIS,slot:account.slot,observedAt:now.toISOString(),programId:account.programId,
      collateralMint:account.collateralMint,vaultAddress:account.vaultAddress,vaultBalanceRaw:account.vaultBalanceRaw ?? null},
    raw:account.raw ?? null, rule:ruleAudit.rule, ruleStatus:ruleAudit.status,
    expected:ruleAudit.expected, actual:ruleAudit.actual, evidenceCheckedAt:ruleAudit.checkedAt,
    verdict:identityFailure ? {status:'identity_incomplete',label:'Account check incomplete',severity:'fail',detail:'A protocol identity check did not pass. Review the evidence before relying on this settlement.'} : {status:ruleAudit.status,label,severity,detail:ruleAudit.explanation},
    checks,evidence,
  };
  return {...report,digest:await receiptDigest(report)};
}

function formatMicro(raw) {
  const whole = (raw / 1000000n).toLocaleString('en-US');
  const cents = String(raw % 1000000n).padStart(6,'0').replace(/0+$/,'');
  return cents ? `${whole}.${cents}` : whole;
}
