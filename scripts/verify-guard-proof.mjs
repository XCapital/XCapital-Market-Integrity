import {readFile} from 'node:fs/promises';
import {verifyGuardProof} from '../src/guard-proof.js';

try {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/verify-guard-proof.mjs PATH_TO_PROOF.json');
  const file = await readFile(process.argv[2]);
  if (file.length > 4 * 1024 * 1024) throw new Error('Choose a proof no larger than 4 MiB.');
  console.log(JSON.stringify(await verifyGuardProof(JSON.parse(file.toString('utf8'))), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
