import { VersionedTransaction } from '@solana/web3.js';
import { ed25519 } from '@noble/curves/ed25519';
import bs58 from 'bs58';

function requireProof(condition, message) { if (!condition) throw new Error(message); }

export function checkedMessage(base64, signatureId) {
  requireProof(typeof base64 === 'string' && base64.length <= 1644, 'Invalid Solana transaction length.');
  const wire = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
  requireProof(wire.length > 0 && wire.length <= 1232, 'Invalid Solana wire transaction.');
  const tx = VersionedTransaction.deserialize(wire);
  const bytes = tx.serialize();
  requireProof(bytes.length === wire.length && bytes.every((b,i) => b === wire[i]), 'Noncanonical signed transaction encoding.');
  const msg = tx.message;
  const keys = msg.staticAccountKeys;
  const signedBytes = msg.serialize();
  requireProof(tx.signatures.length > 0 && tx.signatures.length === msg.header.numRequiredSignatures && bs58.encode(tx.signatures[0]) === signatureId,
    'Resolution transaction identity does not match the wire signature.');
  for (const [i, signature] of tx.signatures.entries()) {
    requireProof(ed25519.verify(signature, signedBytes, keys[i].toBytes(), {zip215:false}), 'Invalid Ed25519 transaction signature.');
  }
  return msg;
}
