import {retryDelay} from './retry-after.js';
import { ed25519 } from '@noble/curves/ed25519';

// The binary layout, discriminator and PDA seeds are pinned to this release.
export const PROTOCOL_SOURCE = 'https://github.com/sparkfun-labs/pm-amm/blob/d5b407b6dbb83272e7dcd5b767270d5fd64786f1';
export const PROGRAM_ID = 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y';
export const COLLATERAL_MINT = '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ';
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const RPC_URL = 'https://api.devnet.solana.com';
const MARKET_SIZE = 443;
const DISCRIMINATOR = Uint8Array.of(219, 190, 213, 55, 0, 227, 198, 154);
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const enc = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function base58(bytes) {
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let result = '';
  while (value > 0n) {
    result = BASE58[Number(value % 58n)] + result;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    result = '1' + result;
  }
  return result;
}

function publicKeyBytes(address) {
  if (typeof address !== 'string' || address.length < 32 || address.length > 44) throw new Error('Expected a 32-byte Solana address.');
  let value = 0n;
  for (const char of address) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) throw new Error('Invalid character in Solana address.');
    value = value * 58n + BigInt(digit);
  }
  const bytes = new Uint8Array(32);
  for (let i = 31; i >= 0; i--) {
    bytes[i] = Number(value & 255n);
    value >>= 8n;
  }
  if (value !== 0n || base58(bytes) !== address) throw new Error('Expected a canonical 32-byte Solana address.');
  return bytes;
}

const program = publicKeyBytes(PROGRAM_ID);
const marker = enc.encode('ProgramDerivedAddress');
async function derivePda(seedName, seedBytes) {
  const seed = enc.encode(seedName);
  const index = seed.length + seedBytes.length;
  const input = new Uint8Array(index + 1 + program.length + marker.length);
  input.set(seed);
  input.set(seedBytes, seed.length);
  input.set(program, index + 1);
  input.set(marker, index + 1 + program.length);
  for (let bump = 255; bump >= 0; bump--) {
    input[index] = bump;
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    try {
      ed25519.Point.fromHex(digest, true);
    } catch {
      return { address: base58(digest), bump };
    }
  }
  throw new Error('No off-curve program-derived address found.');
}

function accountBytes(info, owner, size, label) {
  if (!info) throw new Error(`${label} account was not found on Solana devnet.`);
  if (info.owner !== owner || info.executable !== false) throw new Error(`${label} has an unexpected program owner or executable flag.`);
  if (info.data?.[1] !== 'base64' || typeof info.data[0] !== 'string') throw new Error(`${label} has no base64 account data.`);
  const binary = atob(info.data[0]);
  if (binary.length !== size) throw new Error(`${label} layout length is ${binary.length}; expected ${size}.`);
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}

function base58At(bytes, start) { return base58(bytes.subarray(start, start + 32)); }
function view(bytes) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
function timestamp(data, offset) {
  const value = Number(data.getBigInt64(offset, true));
  if (!Number.isSafeInteger(value) || Math.abs(value) > 8640000000000) throw new Error('Market timestamp is out of range.');
  return value;
}
function decodeMarket(address, info) {
  const bytes = accountBytes(info, PROGRAM_ID, MARKET_SIZE, 'Market');
  if (!DISCRIMINATOR.every((value, i) => bytes[i] === value)) throw new Error('The account is not a pm-AMM Market (Anchor discriminator mismatch).');
  if (bytes[312] > 1 || bytes[313] > 2) throw new Error('Invalid pm-AMM resolution fields.');
  const data = view(bytes);
  const groupAddress = bytes.subarray(381, 413);
  return {
    address, authority: base58At(bytes, 8), marketId: data.getBigUint64(40, true).toString(),
    collateralMint: base58At(bytes, 48), yesMint: base58At(bytes, 80), noMint: base58At(bytes, 112),
    vaultAddress: base58At(bytes, 144), startTs: timestamp(data, 176), endTs: timestamp(data, 184),
    resolved: bytes[312] === 1, winningSide: bytes[313], bump: bytes[314],
    name: decoder.decode(bytes.subarray(315, 379)).replace(/\0+$/u, ''),
    initialPriceBps: data.getUint16(379, true), group: groupAddress.some(byte => byte !== 0) ? base58(groupAddress) : null,
  };
}

function rpcClient({ rpcUrl = RPC_URL, fetchImpl = globalThis.fetch, signal } = {}) {
  const requestSignal = signal ?? AbortSignal.timeout(10000);
  return async (method, params = []) => {
    let response;
    try {
      response = await fetchImpl(rpcUrl, { method: 'POST', signal: requestSignal, redirect: 'manual',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    } catch (error) {
      requestSignal.throwIfAborted();
      throw new Error(`Devnet RPC ${method}: network request failed`,{cause:error});
    }
    if (!response.ok) {
      const error=new Error(`Devnet RPC ${method}: HTTP ${response.status}`);
      error.status=response.status;error.retryAfterMs=retryDelay(response.headers.get('Retry-After'));
      throw error;
    }
    const packet = await response.json();
    if (packet.error) {
      const error=new Error(`Devnet RPC ${method}: ${packet.error.message ?? packet.error.code}`);
      error.rpcMethod=method;
      if(Number.isInteger(packet.error.code))error.rpcCode=packet.error.code;
      throw error;
    }
    if (packet.jsonrpc !== '2.0' || packet.id !== 1 || !Object.hasOwn(packet, 'result')) throw new Error(`Malformed devnet RPC response for ${method}.`);
    return packet.result;
  };
}

function checkGenesis(hash) {
  if (hash !== DEVNET_GENESIS) throw new Error('RPC genesis hash does not match Solana devnet.');
}
function readSlot(result) {
  if (!Number.isSafeInteger(result?.context?.slot) || result.context.slot < 1) throw new Error('RPC response has no valid context slot.');
  return result.context.slot;
}

/** Full accounts are verified against program ownership, layout, and derived addresses on inspection. */
export async function listMarkets(options = {}) {
  const rpc = rpcClient(options);
  const requested = options.limit ?? 100;
  if (!Number.isInteger(requested) || requested < 1 || requested > 100) throw new Error('Market list limit must be 1–100.');
  const [genesis, list] = await Promise.all([rpc('getGenesisHash'), rpc('getProgramAccounts', [PROGRAM_ID, {
    commitment: 'finalized', withContext: true, encoding: 'base64', filters: [
      { dataSize: MARKET_SIZE }, { memcmp: { offset: 0, bytes: base58(DISCRIMINATOR) } },
      { memcmp: { offset: 48, bytes: COLLATERAL_MINT } },
    ],
  }])]);
  checkGenesis(genesis);
  const slot = readSlot(list);
  if (!Array.isArray(list.value)) throw new Error('Malformed program account list.');
  // The directory counts distinct accounts with the supported layout. Verify
  // cheap fields for every row, and encode public keys only for the visible
  // page. Detail inspection separately verifies the PDAs and custody accounts.
  const collateral = publicKeyBytes(COLLATERAL_MINT);
  const addresses = new Set();
  const index = [];
  for (const row of list.value) {
    const info = row?.account;
    const address = row?.pubkey;
    if (typeof address !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/u.test(address)
        || addresses.has(address) || info?.owner !== PROGRAM_ID || info.executable !== false
        || (info.space !== undefined && info.space !== MARKET_SIZE) || info.data?.[1] !== 'base64') continue;
    const encoded = info.data[0];
    if (typeof encoded !== 'string' || encoded.length !== Math.ceil(MARKET_SIZE / 3) * 4) continue;
    try {
      const bytes = typeof Uint8Array.fromBase64 === 'function'
        ? Uint8Array.fromBase64(encoded)
        : accountBytes(info, PROGRAM_ID, MARKET_SIZE, 'Market');
      if (bytes.length !== MARKET_SIZE || !DISCRIMINATOR.every((value, i) => bytes[i] === value)
          || !collateral.every((value, i) => bytes[48 + i] === value) || bytes[312] > 1 || bytes[313] > 2) continue;
      const data = view(bytes);
      const startTs = timestamp(data, 176);
      timestamp(data, 184);
      decoder.decode(bytes.subarray(315, 379));
      addresses.add(address);
      index.push({row, startTs});
    } catch {
      // A malformed or newer layout is outside this directory. One such row
      // must not suppress healthy markets or inflate the reported total.
    }
  }
  index.sort((a, b) => b.startTs - a.startTs || a.row.pubkey.localeCompare(b.row.pubkey));
  const markets = index.slice(0, requested).map(({row}) => decodeMarket(row.pubkey, row.account));
  return { slot, total: index.length, skipped: list.value.length - index.length, markets };
}

// A single finalized bank supplies the directory for all collateral mints. The listing
// needs only the lifetime, resolution flags and name. Full custody checks run on inspection.
export async function listRegistry(options = {}) {
  const rpc = rpcClient(options);
  const genesis=await rpc('getGenesisHash');
  checkGenesis(genesis);
  const list=await rpc('getProgramAccounts', [PROGRAM_ID, {
    commitment: 'finalized', withContext: true, encoding: 'base64', filters: [
      {dataSize: MARKET_SIZE}, {memcmp:{offset:0,bytes:base58(DISCRIMINATOR)}},
    ], dataSlice:{offset:176,length:203},
  }]);
  const slot = readSlot(list);
  if (!Array.isArray(list.value)) throw new Error('RPC omitted the market directory.');
  const addresses = new Set();
  const markets = list.value.map(({pubkey:address,account}) => {
    if (typeof address!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) || addresses.has(address) || (account.space !== undefined && account.space !== MARKET_SIZE)) {
      throw new Error('Invalid or duplicate market in the RPC directory.');
    }
    addresses.add(address);
    const bytes=accountBytes(account,PROGRAM_ID,203,'Directory row');
    const data=view(bytes);
    if(bytes[136]>1 || bytes[137]>2) throw new Error('Unsupported market resolution encoding.');
    return {address, name:decoder.decode(bytes.subarray(139)).replace(/\0+$/u,''),
      startTs:timestamp(data,0),endTs:timestamp(data,8),resolved:bytes[136]===1,winningSide:bytes[137]};
  });
  markets.sort((a,b)=>b.startTs-a.startTs || a.address.localeCompare(b.address));
  return {genesisHash:genesis,programId:PROGRAM_ID,slot,observedAt:new Date().toISOString(),markets,total:markets.length};
}

function mintEvidence(info, market, label) {
  const bytes = accountBytes(info, TOKEN_PROGRAM, 82, label);
  return { valid: view(bytes).getUint32(0, true) === 1 && base58At(bytes, 4) === market && bytes[45] === 1 && bytes[44] === 6,
    supplyRaw: view(bytes).getBigUint64(36, true).toString() };
}

/** Replay a captured RPC response. This verifies contents and cross-account consistency, not freshness or RPC authenticity. */
export async function verifyRawMarket(raw) {
  checkGenesis(raw?.genesisHash);
  if (raw.runtime !== undefined || (raw.cluster !== undefined && raw.cluster !== 'devnet')) throw new Error('Public devnet observations cannot carry a local runtime marker.');
  return decodeRawMarket(raw, 'devnet');
}

/** Validate locally executed account bytes without asserting public-chain finality. */
export async function verifyLocalRawMarket(raw) {
  if (raw?.cluster !== 'local-validator' || raw.runtime !== 'litesvm' || raw.genesisHash !== null) throw new Error('Expected a local LiteSVM observation without a public genesis hash.');
  return decodeRawMarket(raw, 'local-validator');
}

async function decodeRawMarket(raw, cluster) {
  const slot = readSlot(raw?.accounts);
  const address = raw.address;
  const marketKey = publicKeyBytes(address);
  const infos = raw.accounts.value;
  if (!Array.isArray(infos) || infos.length !== 4) throw new Error('Expected one slot-coherent market, vault, YES mint and NO mint read.');
  const market = decodeMarket(address, infos[0]);
  const id = new Uint8Array(8);
  view(id).setBigUint64(0, BigInt(market.marketId), true);
  const [canonicalMarket, vault, yes, no] = await Promise.all([derivePda('market', id), derivePda('vault', marketKey),
    derivePda('yes_mint', marketKey), derivePda('no_mint', marketKey)]);
  const expectedKeys = [address, vault.address, yes.address, no.address];
  if (raw.keys?.length !== 4 || !expectedKeys.every((key, i) => raw.keys[i] === key)) throw new Error('RPC account lookup keys do not match canonical PDAs.');
  const vaultData = accountBytes(infos[1], TOKEN_PROGRAM, 165, 'Vault');
  const vaultMint = base58At(vaultData, 0);
  const vaultAuthority = base58At(vaultData, 32);
  const validVault = vault.address === market.vaultAddress && vaultData[108] === 1 && vaultMint === market.collateralMint && vaultAuthority === address;
  const expectedMint = cluster === 'devnet' ? COLLATERAL_MINT : raw.localCollateralMint;
  const supportedMint = market.collateralMint === expectedMint;
  const validMarketPda = canonicalMarket.address === address && canonicalMarket.bump === market.bump;
  const yesInfo = mintEvidence(infos[2], address, 'YES mint');
  const noInfo = mintEvidence(infos[3], address, 'NO mint');
  const validMints = yes.address === market.yesMint && no.address === market.noMint && yesInfo.valid && noInfo.valid;
  const sideConsistent = market.resolved ? market.winningSide !== 0 : market.winningSide === 0;
  const checks = [
    cluster === 'devnet'
      ? { id: 'devnet', label: 'Devnet identity', ok: true, detail: `Genesis ${DEVNET_GENESIS}. All four accounts share finalized slot ${slot}.` }
      : { id: 'local-runtime', label: 'Local execution', ok: true, detail: `LiteSVM account snapshot at local slot ${slot}.` },
    { id: 'market-owner', label: 'Program and layout', ok: true, detail: `pm-AMM owner, Market discriminator and ${MARKET_SIZE}-byte layout verified.` },
    { id: 'market-pda', label: 'Market address', ok: validMarketPda, detail: `Derived canonical market PDA ${canonicalMarket.address} from ID ${market.marketId} with bump ${canonicalMarket.bump}.` },
    { id: 'mint-identity', label: 'Collateral mint', ok: supportedMint, detail: cluster === 'devnet' ? `Market collateral is ${market.collateralMint}. Supported devnet mUSDC is ${COLLATERAL_MINT}.` : `Local market collateral is ${market.collateralMint}. Expected local mint is ${expectedMint}.` },
    { id: 'vault-link', label: 'Vault identity and custody', ok: validVault, detail: `Derived vault ${vault.address}. SPL state ${vaultData[108]}, mint ${vaultMint}, token authority ${vaultAuthority}.` },
    { id: 'outcome-mints', label: 'Outcome tokens', ok: validMints, detail: `Checked YES/NO mint PDAs, SPL ownership, six decimals, initialization and mint authority at slot ${slot}.` },
    { id: 'side-consistency', label: 'Resolution fields', ok: sideConsistent, detail: `On-chain resolved flag ${market.resolved}, winning side ${market.winningSide} (0 undecided, 1 YES, 2 NO).` },
  ];
  return { ...market, cluster, slot, programId: PROGRAM_ID, vaultBalanceRaw: validMarketPda && validVault && supportedMint ? view(vaultData).getBigUint64(64, true).toString() : null,
    checks, raw, yesSupplyRaw: yesInfo.supplyRaw, noSupplyRaw: noInfo.supplyRaw, sourceUrl: cluster === 'devnet' ? `https://explorer.solana.com/address/${address}?cluster=devnet` : null };
}

/** Fetch all custody and resolution evidence from one finalized bank. No wallet or signer is needed. */
export async function readMarket(address, options = {}) {
  const marketKey = publicKeyBytes(address);
  const rpc = rpcClient(options);
  const [genesisHash, vault, yes, no] = await Promise.all([rpc('getGenesisHash'), derivePda('vault', marketKey),
    derivePda('yes_mint', marketKey), derivePda('no_mint', marketKey)]);
  checkGenesis(genesisHash);
  const keys = [address, vault.address, yes.address, no.address];
  const accounts = await rpc('getMultipleAccounts', [keys, { commitment: 'finalized', encoding: 'base64' }]);
  const market = await verifyRawMarket({ address, genesisHash, keys, accounts });
  return { ...market, verifiedAt: new Date().toISOString() };
}
