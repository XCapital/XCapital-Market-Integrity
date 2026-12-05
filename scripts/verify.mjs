import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { exchangeCandlesUrl } from '../src/coinbase.js';
import { canonical, verifyEnvelope } from '../src/receipt.js';
import { auditAccount } from '../src/audit.js';
import { readMarket, verifyRawMarket } from '../src/chain.js';

// Feed the receipt's saved public observations into the same bounded adapters
// used online. No URLs from a receipt are requested from the network here.
function archivedFetch(sources) {
  return async request => {
    const url = String(request);
    for (const source of sources) {
      const links = source.links;
      if (!links) continue;
      const unavailable = () => { throw new Error(source.error ?? 'Missing archived observation'); };
      if (url === links.tip) return source.tip == null ? unavailable() : new Response(String(source.tip));
      if (url === links.height) return source.hash == null ? unavailable() : new Response(source.hash);
      if (url !== links.data) continue;
      if (Object.hasOwn(source, 'txCount')) {
        return source.txCount == null ? unavailable() : Response.json({ id: source.hash, height: source.height, tx_count: source.txCount });
      }
      if (!Object.hasOwn(source, 'candle')) continue;
      if (!source.previous && source.error) unavailable();
      const rows = [source.previous, source.candle].filter(Boolean);
      // A failure while parsing the second minute can leave the first one valid.
      if (source.previous && !source.candle && source.error === 'Invalid traded range or volume') {
        rows.push({ timestamp: source.previous.timestamp + 60 });
      }
      const recorded=source.providerHttpDate ?? source.responseDate;
      const init=recorded ? {headers:{Date:new Date(instant(recorded,'source timestamp')).toUTCString()}} : undefined;
      if (source.name === 'Coinbase Exchange') {
        return Response.json(rows.map(r => [r.timestamp, r.low, r.high, r.open, r.close, r.volume]),init);
      }
      return Response.json({candles: rows.map(r => ({start: r.timestamp, low: r.low, high: r.high, open: r.open, close: r.close, volume: r.volume}))},init);
    }
    throw new Error('URL has no observation in the supplied receipt');
  };
}

function instant(value, field) {
  const millis = Date.parse(value);
  if (!Number.isFinite(millis) || value !== new Date(millis).toISOString()) throw new Error(`Invalid ${field} UTC timestamp.`);
  return millis;
}

/** Verifies raw account consistency and recomputes the verdict from recorded observations, entirely offline. */
export async function verifyReceipt(receipt) {
  if (!await verifyEnvelope(receipt)) throw new Error('Receipt schema or SHA-256 checksum failed.');
  if (!['live','captured'].includes(receipt.mode) || !Array.isArray(receipt.evidence)) throw new Error('Invalid receipt mode or evidence list.');
  instant(receipt.chain?.observedAt, 'account observation');
  const evidenceTime = instant(receipt.evidenceCheckedAt, 'evidence observation');
  const account = await verifyRawMarket(receipt.raw);
  account.verifiedAt = receipt.chain.observedAt;
  // Preserve V4 receipts with the former epoch-seconds Exchange URL. Only the exact canonical old route qualifies.
  const exchangeFormat = receipt.rule?.kind==='coinbase-minute-range'
    ? ['iso','epoch','milliseconds'].find(format=>receipt.evidence.some(e=>e.name==='Coinbase Exchange' && e.links?.data===exchangeCandlesUrl(receipt.rule.timestamp,format))) : undefined;
  const derived = await auditAccount(account, {fetchImpl:archivedFetch(receipt.evidence),now:evidenceTime,exchangeFormat});
  // Older receipts stored either the header or a local read time in responseDate.
  // Replay their original shape without attributing that historical time to Coinbase.
  for(const entry of derived.evidence) {
    const saved=receipt.evidence.find(s=>s.name===entry.name && s.url===entry.url);
    if(entry.providerHttpDate && saved?.responseDate && !saved.providerHttpDate) {
      entry.responseDate=entry.providerHttpDate;
      delete entry.providerHttpDate;
    }
  }
  for (const field of ['chain','market','checks','rule','ruleStatus','expected','actual','verdict','evidence']) {
    if (canonical(receipt[field]) !== canonical(derived[field])) {
      throw new Error(`Receipt ${field} does not match replayed accounts and observations.`);
    }
  }
  return derived;
}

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
