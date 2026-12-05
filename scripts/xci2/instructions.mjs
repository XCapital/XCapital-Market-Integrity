import { SystemProgram, TransactionInstruction } from '@solana/web3.js';
import protocol from '../lifecycle/protocol.cjs';

const { ata, marketKeys, initialize, buy, claim, DAO } = protocol;
const u64 = (n) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const key = (pubkey, isSigner = false, isWritable = false) => ({ pubkey, isSigner, isWritable });
export function keysFor(authority, id, mint) {
  const k = marketKeys(authority, id);
  return { ...k, mint, collateral: ata(authority, mint), dao: ata(DAO, mint) };
}
export function localMintSetup(k, mintSigner, rent) {
  const owner = k.authority,
    mint = mintSigner.publicKey;
  // SPL Token InitializeMint2, CreateIdempotent ATA, MintTo. No injected account data.
  const associate = buy(k)[0].programId;
  return [
    SystemProgram.createAccount({
      fromPubkey: owner,
      newAccountPubkey: mint,
      lamports: Number(rent),
      space: 82,
      programId: k.token
    }),
    new TransactionInstruction({
      programId: k.token,
      keys: [key(mint, false, true)],
      data: Buffer.concat([Buffer.from([20, 6]), owner.toBuffer(), Buffer.from([0])])
    }),
    new TransactionInstruction({
      programId: associate,
      keys: [
        key(owner, true, true),
        key(k.collateral, false, true),
        key(owner),
        key(mint),
        key(k.system),
        key(k.token)
      ],
      data: Buffer.from([1])
    }),
    new TransactionInstruction({
      programId: k.token,
      keys: [key(mint, false, true), key(k.collateral, false, true), key(owner, true)],
      data: Buffer.concat([Buffer.from([7]), u64(100000000)])
    })
  ];
}
export function createMarket(k, id, end, ruleName) {
  const [init, deposit] = initialize(k, id, end);
  const title = Buffer.from(ruleName, 'ascii'),
    length = Buffer.alloc(4);
  length.writeUInt32LE(title.length);
  init.data = Buffer.concat([init.data.subarray(0, 24), length, title, init.data.subarray(-2)]);
  return [init, deposit];
}
export function tradeSide(k, side, createAccounts) {
  const [yes, no, dao, swap] = buy(k);
  dao.keys[1].pubkey = k.dao;
  dao.keys[3].pubkey = k.mint;
  swap.data = Buffer.concat([
    swap.data.subarray(0, 8),
    Buffer.from([side === 'YES' ? 0 : 1]),
    u64(5000000),
    u64(1000000)
  ]);
  return createAccounts ? [yes, no, dao, swap] : [swap];
}
export const claimWinnings = claim;
