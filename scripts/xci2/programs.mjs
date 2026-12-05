import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PublicKey } from '@solana/web3.js';
import { DEVNET_GENESIS, PROGRAM_ID, RPC_URL } from '../../src/chain.js';

const loader = 'BPFLoaderUpgradeab1e11111111111111111111111';
export const metadataProgram = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
const digests = {
  [PROGRAM_ID]: 'f8c52a12d4355fd6f1b9d82fd1e593513d7492791ec47f7e293cf697f5063460',
  [metadataProgram]: 'bb0842f6d5740eabe8f9fb3b723b9ecd89cadf9f48ef9ad6a9dc6cfa8a9658e4'
};
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function rpc(method, params = []) {
  const r = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(25000)
  });
  if (!r.ok) throw Error(method + ' HTTP ' + r.status);
  const j = await r.json();
  if (j.error || !j.result) throw Error(method + ' unavailable');
  return j.result;
}
export async function fetchPrograms() {
  if ((await rpc('getGenesisHash')) !== DEVNET_GENESIS) throw Error('Expect Solana public devnet');
  async function fetchProgram(programId) {
    const read = (address) =>
      rpc('getAccountInfo', [address, { encoding: 'base64', commitment: 'finalized' }]);
    const p = await read(programId),
      a = p.value;
    if (!a?.executable || a.owner !== loader) throw Error('unexpected loader for ' + programId);
    const header = Buffer.from(a.data[0], 'base64');
    if (header.length !== 36 || header.readUInt32LE(0) !== 2) throw Error('Wrong upgradeable program state');
    const dataAddress = new PublicKey(header.subarray(4)).toBase58(),
      d = await read(dataAddress),
      info = d.value;
    const bytes = Buffer.from(info.data[0], 'base64'),
      elf = bytes.subarray(45);
    if (
      info.owner !== loader ||
      info.executable ||
      bytes.readUInt32LE(0) !== 3 ||
      elf.subarray(0, 4).toString('hex') !== '7f454c46'
    )
      throw Error('Wrong ProgramData ELF');
    const digest = sha256(elf);
    if (digest !== digests[programId]) throw Error('Pinned deployment changed: ' + programId);
    return {
      elf,
      source: {
        programId,
        programData: dataAddress,
        loader,
        genesisHash: DEVNET_GENESIS,
        slot: d.context.slot,
        deploymentSlot: Number(bytes.readBigUInt64LE(4)),
        sha256: digest,
        bytes: elf.length
      }
    };
  }
  return Promise.all([PROGRAM_ID, metadataProgram].map(fetchProgram));
}

export async function readCachedPrograms(folder) {
  return Promise.all(
    Object.entries(digests).map(async ([programId, digest]) => {
      const elf = await readFile(join(folder, programId + '.so'));
      const source = JSON.parse(await readFile(join(folder, programId + '.json'), 'utf8'));
      if (
        sha256(elf) !== digest ||
        source.sha256 !== digest ||
        source.programId !== programId ||
        source.genesisHash !== DEVNET_GENESIS ||
        source.loader !== loader ||
        source.bytes !== elf.length
      )
        throw Error('Cached program does not match the pinned public deployment: ' + programId);
      return { elf, source };
    })
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const folder = process.argv[2];
    if (!folder) throw Error('Usage: programs.mjs OUTSIDE_CHECKOUT_DIRECTORY');
    await mkdir(folder, { recursive: true });
    for (const { elf, source } of await fetchPrograms()) {
      await writeFile(join(folder, source.programId + '.so'), elf, { flag: 'wx' });
      await writeFile(join(folder, source.programId + '.json'), JSON.stringify(source, null, 2) + '\n', {
        flag: 'wx'
      });
      console.log(source.programId, source.sha256);
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
