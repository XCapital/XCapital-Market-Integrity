import {inspectProof} from './verify.mjs';

export async function renderLifecycle(template,proof){
  const summary=await inspectProof(proof);
  const amount=raw=>(Number(raw)/1e6).toLocaleString('en-US',{maximumFractionDigits:6});
  const rows=[
    ['create','Create and seed','50 mUSDC deposited into the market vault.'],
    ['trade','Buy YES',`5 mUSDC gross input purchased ${amount(summary.tradeOutputRaw)} YES. The wallet also received the 0.05 mUSDC creator fee.`],
    ['resolve','Resolve YES','The authority recorded YES after the market closed.'],
    ['claim','Redeem the winning tokens',`${amount(summary.claimRaw)} YES burned for ${amount(summary.claimRaw)} mUSDC.`]
  ].map(([key,title,detail])=>{
    const {signature,slot,blockTime}=proof.steps[key];
    return `<li><h3>${title}</h3><p>${detail}<br><small>${new Date(blockTime*1000).toISOString().replace('.000Z',' UTC').replace('T',' ')} · slot ${slot.toLocaleString('en-US')}</small></p><a href="https://explorer.solana.com/tx/${signature}?cluster=devnet">Transaction ↗</a></li>`;
  }).join('');
  return template.replace('<!--lifecycle-record-->',`<section class="receipt"><h2>Verified payout · saved transaction evidence</h2><div class="payout">${amount(summary.claimRaw)} mUSDC</div><p><a href="/?market=${proof.market}&amp;mode=live">Run a live audit →</a> · <a href="/?market=${proof.market}&amp;mode=captured">Open saved audit</a></p></section><h2 class="steps-head">Transaction history</h2><ol class="events">${rows}</ol><p>Market <a class="ident" href="https://explorer.solana.com/address/${proof.market}?cluster=devnet">${proof.market}</a></p><p>Authority <a class="ident" href="https://explorer.solana.com/address/${proof.authority}?cluster=devnet">${proof.authority}</a></p>`).replace('<!--bitcoin-block-url-->','https://mempool.space/block/'+proof.ruleEvidence.sources[0].hash);
}
