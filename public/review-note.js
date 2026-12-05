const sourceHosts=new Set(['explorer.solana.com','api.exchange.coinbase.com','api.coinbase.com','mempool.space','blockstream.info']);
const guidance={
    ambiguous:'Request the observation second or tick-selection rule from the resolution authority before accepting the payout.',
    mismatch:'Hold approval and compare the signed resolution against the rule and both block records.',
    contradicted:'Escalate to the resolution authority with the recorded side, candle and transaction.',
    source_conflict:'Hold approval until the two sources agree on the observation.',
    unavailable:'Retry the live evidence before approving settlement. A dated receipt is available for featured markets.',
    unbound:'Document the source, cutoff and tie-breaking rule before attempting outcome verification.',
    unresolved:'The authority has not recorded a winning side. Check expiry before taking settlement action.',
    match:'Compare the signed resolution and redemption before closing the payout review.',
    corroborated:'Retain the two candle records and confirm that the authority used the stated observation method.',
    identity_incomplete:'Review the market and token account identities before approving the payout.',
    pending:'Wait for the required observation window or confirmations, then recheck.'
  };

export function operatorAction(status,rule) {
  if (rule?.kind === 'coinbase-minute-close-v2') {
    if (status === 'match') return 'Save both dated Coinbase observations. If signature or execution time matters, verify the signed transaction separately.';
    if (status === 'mismatch') return 'Escalate the recorded side, exact on-chain rule and dated Coinbase closes to the resolution authority.';
    if (status === 'unresolved') return 'Review the proposed side in Settlement Guard against a fresh account observation before signing.';
  }
  return Object.hasOwn(guidance,status) ? guidance[status] : null;
}

// Counterfactual rule semantics, never a new settlement or change to a receipt.
export function coinbaseRuleComparison(report) {
  const {rule,market,verdict,chain,evidence}=report;
  if(verdict?.status!=='ambiguous' || report.expected!==null ||
     rule?.kind!=='coinbase-minute-range' || rule.product!=='SOL-USD' ||
     !market?.resolved || !['YES','NO'].includes(report.actual) || market.side!==report.actual ||
     chain?.cluster!=='devnet' || chain.commitment!=='finalized' ||
     !Number.isFinite(rule.threshold) || rule.threshold<=0 ||
     !Number.isSafeInteger(rule.timestamp) || rule.timestamp<=0 || rule.timestamp%60!==0 ||
     Date.parse(rule.minuteUTC)!==rule.timestamp*1000 || !Array.isArray(evidence))return null;
  const end=rule.timestamp+60;
  if(!(Date.parse(report.evidenceCheckedAt)>=end*1000))return null;
  const sources=['Coinbase Exchange','Coinbase Advanced Trade'].map(name=>
    evidence.filter(s=>s.name===name && s.source===name));
  const keys=['low','high','open','close'];
  if(!sources.every(matches=>matches.length===1))return null;
  const candles=sources.map(matches=>matches[0]);
  if(!candles.every(s=>s.venue==='Coinbase SOL-USD spot' && s.error===null &&
    s.candle?.timestamp===rule.timestamp &&
    keys.every(k=>Number.isFinite(s.candle[k]) && s.candle[k]>0) &&
    s.candle.low<=Math.min(s.candle.open,s.candle.close) &&
    s.candle.high>=Math.max(s.candle.open,s.candle.close)))return null;
  const c=candles[0].candle;
  if(!keys.every(k=>candles[1].candle[k]===c[k]) ||
    !(c.high>=rule.threshold && c.close<rule.threshold))return null;
  const money=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:20});
  const rows=[
    {label:'Any trade in the minute',observation:'Minute high',expression:money(c.high)+' ≥ '+money(rule.threshold),outcome:'YES'},
    {label:'Last trade in the minute',observation:'Minute close',expression:money(c.close)+' < '+money(rule.threshold),outcome:'NO'}
  ];
  const tx=evidence.filter(s=>s.source==='Settlement transaction');
  const t=tx[0]?.blockTime;
  const utc=n=>new Date(n*1000).toISOString().slice(11,19)+' UTC';
  const timing=tx.length===1 && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(tx[0].signature??'') &&
    Number.isSafeInteger(tx[0].slot) && tx[0].slot<=chain.slot &&
    Number.isSafeInteger(t) && t>=rule.timestamp && t<end
    ? 'Solana recorded '+report.actual+' in a block at '+utc(t)+', '+(end-t)+' seconds before the minute ended at '+utc(end)+'. The candle does not timestamp its high.'
    : 'The candle does not timestamp its high; it cannot establish the exact tick at settlement.';
  return {rows,timing,caution:'Illustrative rules for the completed minute, not a finding about the original rule. Both Coinbase interfaces agree; they cover one venue.',
    recommendation:'For future markets, specify the observation method before trading and wait until the specified observation is complete.'};
}

// A plain-text handoff refers back to the exact receipt that was on screen.
export function reviewNote(report) {
  const clean=value=>String(value).replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/gu,' ').trim();
  const lines=[
    'XCapital Market Integrity | Settlement review',
    clean(report.market.name), 'Market: '+report.market.address, 'Authority: '+report.market.authority,
    'Observation: '+(report.mode==='captured'?'Saved evidence':'Live account audit')+' | '+report.chain.observedAt,
    'Solana devnet | finalized slot '+report.chain.slot,
    'Recorded winner: '+(report.actual ?? report.market.side ?? 'Unrecorded'),
    (report.rule?.kind==='coinbase-minute-close-v2'?'Bound rule outcome: ':'Reference outcome: ')+(report.expected ?? 'Undetermined'),
    'Assessment: '+clean(report.verdict.label),clean(report.verdict.detail),
    'Next step: '+(operatorAction(report.verdict.status,report.rule) ?? 'Inspect the receipt and its evidence.'),
    '',
  ];
  if(report.rule?.kind==='coinbase-minute-close-v2') {
    lines.push('Bound on-chain rule: '+clean(report.rule.name),'Close of the UTC minute beginning '+clean(report.rule.minuteUTC)+' | YES at or above $'+clean(report.rule.threshold),
      'Scope: devnet account and two Coinbase interfaces reporting one venue. Signed instructions and execution timing require a transaction record.','');
  }
  const comparison=coinbaseRuleComparison(report);
  if(comparison) {
    lines.push('Compare observation rules',comparison.caution);
    for(const row of comparison.rows)lines.push(row.label+' | '+row.observation+' | '+row.expression+' → '+row.outcome+' (hypothetical)');
    lines.push(comparison.timing,comparison.recommendation,'');
  }
  lines.push('Evidence');
  for(const entry of report.evidence ?? []) {
    if(!entry.url || !URL.canParse(entry.url)) continue;
    const url=new URL(entry.url);
    if(url.protocol!=='https:' || url.username || url.password || !sourceHosts.has(url.host))continue;
    lines.push(clean(entry.source ?? entry.name ?? 'Source')+' | '+url.href);
    if(entry.detail)lines.push(clean(entry.detail));
    if(entry.providerHttpDate)lines.push('Provider HTTP Date: '+clean(entry.providerHttpDate));
    else if(entry.responseDate)lines.push('Archived timestamp (origin unspecified): '+clean(entry.responseDate));
  }
  lines.push('', 'Receipt SHA-256: '+report.digest,'Attach the exported JSON receipt to reproduce this observation. Open https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify and select the file.');
  return lines.join('\n')+'\n';
}

export function bitcoinComparison(report) {
  const {rule,expected}=report;
  if(rule?.version!=='XCI1' || !['YES','NO'].includes(expected) || report.verdict.status==='identity_incomplete')return null;
  const sources=['mempool.space','Blockstream'].map(name=>report.evidence.find(s=>s.name===name));
  const first=sources[0];
  if(!sources.every(s=>s && !s.error && s.height===rule.height && s.confirmations>=rule.requiredConfirmations &&
    s.hash===first.hash && /^[a-f0-9]{64}$/.test(s.hash) && s.links?.block && Number.isSafeInteger(s.txCount) && s.txCount===first.txCount))return null;
  const greater=first.txCount>rule.threshold;
  if((greater?'YES':'NO')!==expected)return null;
  return {height:rule.height,sources,expression:`${first.txCount.toLocaleString('en-US')} ${greater?'>':'≤'} ${rule.threshold.toLocaleString('en-US')} → ${expected}`};
}
