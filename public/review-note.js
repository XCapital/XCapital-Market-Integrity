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

export function operatorAction(status) {
  return Object.hasOwn(guidance,status) ? guidance[status] : null;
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
    'Reference outcome: '+(report.expected ?? 'Undetermined'),
    'Assessment: '+clean(report.verdict.label),clean(report.verdict.detail),
    'Next step: '+(operatorAction(report.verdict.status) ?? 'Inspect the receipt and its evidence.'),
    '', 'Evidence',
  ];
  for(const entry of report.evidence ?? []) {
    if(!entry.url || !URL.canParse(entry.url)) continue;
    const url=new URL(entry.url);
    if(url.protocol!=='https:' || url.username || url.password || !sourceHosts.has(url.host))continue;
    lines.push(clean(entry.source ?? entry.name ?? 'Source')+' | '+url.href);
    if(entry.detail)lines.push(clean(entry.detail));
    if(entry.providerHttpDate)lines.push('Provider HTTP Date: '+clean(entry.providerHttpDate));
    else if(entry.responseDate)lines.push('Archived timestamp (origin unspecified): '+clean(entry.responseDate));
  }
  lines.push('', 'Receipt SHA-256: '+report.digest,'Attach the exported JSON receipt to reproduce this observation.');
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
