/**
 * XCI1 interprets an exact pm-AMM market name as a Bitcoin mainnet settlement
 * rule. It compares two public indexers. A full node can independently verify
 * the block and the transaction count; a block header alone does not commit
 * directly to a transaction count.
 *
 * API specifications:
 * https://github.com/Blockstream/esplora/blob/master/API.md#blocks
 * https://mempool.space/docs/api/rest
 */
export const REQUIRED_CONFIRMATIONS = 6;

const explorers = [
  { name: 'mempool.space', base: 'https://mempool.space' },
  { name: 'Blockstream', base: 'https://blockstream.info' },
];

const marketPattern = /^XCI1:BTC:(0|[1-9][0-9]{0,8}):TXS>(0|[1-9][0-9]{0,8})$/u;
const blockHashPattern = /^[0-9a-f]{64}$/u;

function readName(value) {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value) && !(value instanceof Uint8Array)) return '';
  if (value.length > 64 || !value.every(n => Number.isInteger(n) && n >= 0 && n < 128)) {
    return '';
  }
  // The account uses a fixed-size, zero-padded field. Embedded NULs stay
  // intact and therefore cannot turn a different name into a valid binding.
  return String.fromCharCode(...value).replace(/\0+$/u, '');
}

export function parseRule(value) {
  const name = readName(value);
  const match = marketPattern.exec(name);
  if (!match || match[0] !== name) return null;
  const height = Number(match[1]);
  const threshold = Number(match[2]);
  return {
    version: 'XCI1',
    name,
    network: 'bitcoin-mainnet',
    height,
    threshold,
    requiredConfirmations: REQUIRED_CONFIRMATIONS,
    description: `YES if Bitcoin mainnet block ${height} contains more than ${threshold} transactions, including its coinbase transaction; otherwise NO.`,
  };
}

function settlementState(market) {
  const side = market?.winningSide;
  if (market?.resolved === false && (side === 0 || side === null)) {
    return { valid: true, actual: null };
  }
  if (market?.resolved === true) {
    if (side === 1 || side === 'YES') return { valid: true, actual: 'YES' };
    if (side === 2 || side === 'NO') return { valid: true, actual: 'NO' };
  }
  return { valid: false, actual: null };
}

async function request(fetchImpl, url, signal) {
  const response = await fetchImpl(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

async function observe(explorer, height, fetchImpl, signal) {
  const api = `${explorer.base}/api`;
  const links = {
    tip: `${api}/blocks/tip/height`,
    height: `${api}/block-height/${height}`,
    data: null,
    block: null,
  };
  const evidence = {
    name: explorer.name, height, tip: null, confirmations: null,
    hash: null, txCount: null, links, error: null,
  };
  try {
    const tip = (await (await request(fetchImpl, links.tip, signal)).text()).trim();
    if (!/^(0|[1-9][0-9]{0,8})$/u.test(tip)) throw new Error('Invalid chain tip');
    evidence.tip = Number(tip);
    evidence.confirmations = Math.max(0, evidence.tip - height + 1);
    if (!evidence.confirmations) return evidence;

    const hash = (await (await request(fetchImpl, links.height, signal)).text()).trim();
    if (!blockHashPattern.test(hash)) throw new Error('Invalid block hash');
    evidence.hash = hash;
    links.block = `${explorer.base}/block/${hash}`;
    links.data = `${api}/block/${hash}`;
    const block = await (await request(fetchImpl, links.data, signal)).json();
    if (block?.id !== hash || block.height !== height) throw new Error('Block identity mismatch');
    if (!Number.isSafeInteger(block.tx_count) || block.tx_count < 1) {
      throw new Error('Invalid block transaction count');
    }
    evidence.txCount = block.tx_count;
  } catch (error) {
    evidence.error = error instanceof Error ? error.message : 'Explorer request failed';
  }
  return evidence;
}

/**
 * Audit a decoded pm-AMM market. Callers must validate the account owner,
 * discriminator and cluster when obtaining the market. Can be run in a
 * browser or in Node 20+. All outcomes are advisory and read-only.
 */
export async function auditMarketRule(market, { fetchImpl = globalThis.fetch, signal } = {}) {
  const rule = parseRule(market?.name);
  const { actual, valid } = settlementState(market);
  const report = { rule, actual, expected: null, sources: [] };
  function result(status, explanation) {
    return { ...report, status, explanation, checkedAt: new Date().toISOString() };
  }
  if (!rule) return result('unbound', 'The on-chain name has no exact XCI1 Bitcoin rule.');
  if (!valid) return result('unavailable', 'The on-chain resolution fields are missing or inconsistent.');

  const timeout = AbortSignal.timeout(18000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  report.sources = await Promise.all(explorers.map(source => observe(source, rule.height, fetchImpl, requestSignal)));
  if (signal?.aborted) signal.throwIfAborted();

  const [first, second] = report.sources;
  if (report.sources.some(source => source.error)) {
    return result('unavailable', 'At least one explorer could not supply valid evidence.');
  }
  if (first.hash && second.hash && (first.hash !== second.hash || first.txCount !== second.txCount)) {
    return result('source_conflict', 'The explorers disagree about the canonical block or its transaction count.');
  }
  if (report.sources.some(source => source.confirmations < REQUIRED_CONFIRMATIONS)) {
    return result('pending', 'Both explorers must see the target block with at least six confirmations.');
  }
  report.expected = first.txCount > rule.threshold ? 'YES' : 'NO';
  if (!actual) return result('unresolved', 'The Bitcoin result is available. The Solana market has no recorded outcome.');
  if (actual === report.expected) return result('match', 'The recorded Solana outcome agrees with the Bitcoin rule.');
  return result('mismatch', 'The recorded Solana outcome disagrees with the Bitcoin rule.');
}
