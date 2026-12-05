import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { exchangeCandlesUrl } from '../src/coinbase.js';
import { canonical } from '../src/receipt.js';
import { auditAccount } from '../src/audit.js';
import { readMarket } from '../src/chain.js';

import { verifyReceipt } from '../src/replay.js';
export { verifyReceipt };

/** Keep the historical identity/outcome comparison stable as slots and confirmation counts advance. */
export function semanticSummary(report) {
  const { address, marketId, name, authority, group, startTs, endTs, resolved, side } = report.market;
  const { genesisHash, cluster, commitment, programId, collateralMint, vaultAddress } = report.chain;
  const observations = report.evidence.filter(e => e.links).map(e => {
    if (Object.hasOwn(e, 'candle')) {
      const url = e.name==='Coinbase Exchange' && ['epoch','milliseconds'].some(format=>e.links.data===exchangeCandlesUrl(report.rule.timestamp,format)) ? exchangeCandlesUrl(report.rule.timestamp) : e.links.data;
      return {source:e.name, venue:e.venue, url, previous:e.previous, candle:e.candle, error:e.error};
    }
    return { source: e.name, height: e.height, hash: e.hash, txCount: e.txCount, error: e.error };
  });
  return { address, marketId, name, authority, group, startTs, endTs, resolved, side,
    genesisHash, cluster, commitment, programId, collateralMint, vaultAddress,
    rule: report.rule, actual: report.actual, expected: report.expected, verdict: report.verdict.status, observations };
}

/** Independent network reads may show a changed state, or an external data source may be unavailable. */
export async function verifyLive(receipt, { read = readMarket, audit = auditAccount, rpcUrl, fetchImpl = globalThis.fetch } = {}) {
  await verifyReceipt(receipt);
  const fresh = await read(receipt.market.address, { rpcUrl, fetchImpl });
  const live = await audit(fresh, { fetchImpl });
  const recorded = semanticSummary(receipt);
  const current = semanticSummary(live);
  return {
    consistent: canonical(recorded) === canonical(current),
    evidenceAvailable: !['unavailable','source_conflict','identity_incomplete'].includes(current.verdict),
    recordedSlot: receipt.chain.slot, liveSlot: live.chain.slot,
    recordedVaultBalanceRaw: receipt.chain.vaultBalanceRaw, liveVaultBalanceRaw: live.chain.vaultBalanceRaw,
    recorded, current,
  };
}

async function main(args) {
  const paths = args.filter(arg => arg !== '--live');
  if (paths.length !== 1 || paths[0].startsWith('--')) throw new Error('Usage: npm run verify -- report.json [--live]');
  const receipt = JSON.parse(await readFile(paths[0], 'utf8'));
  if (args.includes('--live')) {
    const result = await verifyLive(receipt, { rpcUrl: process.env.SOLANA_DEVNET_RPC_URL });
    console.log(JSON.stringify(result, null, 2));
    if (!result.consistent || !result.evidenceAvailable) process.exitCode = 1;
  } else {
    await verifyReceipt(receipt);
    console.log(`Checksum, account bytes and recorded evidence are consistent. Account ${receipt.market.address}, finalized slot ${receipt.chain.slot}, observed ${receipt.chain.observedAt}.`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
