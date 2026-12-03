import {writeFile} from 'node:fs/promises';
import {auditAccount} from '../src/audit.js';
import {readMarket} from '../src/chain.js';
import {receiptDigest} from '../src/receipt.js';
const markets=process.argv.slice(2);
if(!markets.length)throw new Error('Provide at least one Solana devnet pm-AMM market address.');
for(const address of markets){
  const account=await readMarket(address);
  const {digest:liveDigest,...body}=await auditAccount(account);
  if(body.checks.some(c=>c.status==='fail') || body.ruleStatus==='unavailable') throw new Error('Cannot save a capture with failed identity or unavailable evidence.');
  body.mode='captured';
  const report={...body,digest:await receiptDigest(body)};
  await writeFile(new URL(`../public/evidence/report-${address}.json`,import.meta.url),JSON.stringify(report,null,2)+'\n');
  console.log(address,report.chain.slot,report.verdict.status,report.digest);
}
