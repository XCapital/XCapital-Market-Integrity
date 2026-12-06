import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const rootFiles = ['README.md', 'LICENSE', 'SECURITY.md', 'package.json', 'package-lock.json', '.gitignore'];
const directories = ['src', 'public', 'tests', 'scripts', 'docs', '.github'];
const extensions = new Set(['.md', '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.svg', '.ts', '.txt', '.vtt']);
const excludedNames = /(?:^|[-_. ])(?:build|coverage|dist|draft|internal|local|logs?|node_modules|private|scratch|secrets?|credentials?|keypairs?|mnemonic|tokens?|passwords?|backups?|tmp|temp|hosting)(?:$|[-_. ])/i;
const disallowedContent = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{15,}|AKIA[A-Z0-9]{16})\b/,
  /https?:\/\/[^\s/?#<>'"@]+:[^\s/?#<>'"@]+@/i,
  /[?&](?:api[_-]?key|access[_-]?token|password|signature|secret)=[A-Za-z0-9_%+\/-]{8,}/i,
  /(?:["']|\b)(?:private[_-]?key|secret[_-]?key|api[_-]?key|access[_-]?token|mnemonic|seed[_-]?phrase|password)["']?\s*[:=]\s*["'][^"'\n]{8,}["']/i,
  /\b(?:Bearer|Basic) [A-Za-z0-9/+_=.\-]{20,}/,
  /\b(?:ccaren[v]_|sediment:\/\/|skill:\/\/plugin_connector_|app:\/\/connector_|mc[p]__codex_apps__|\/workspace\/sites\/)/i,
  /https?:\/\/(?:[A-Za-z0-9-]+\.)?(?:chatgpt\.com\/(?:c|g|gg|share)\/|slack\.com\/archives\/|docs\.google\.com\/(?:document|spreadsheets)\/d\/|notion\.(?:so|site)\/)/i,
];

const staticAssets = new Set([
  'studio.css', 'walkthrough-poster.jpg', 'technical-poster.jpg', 'coinbase-tape.webp', 'app.js', 'review-note.js', 'demo.html', 'technical.html', 'technical.vtt', 'technical.mp4', 'walkthrough.vtt', 'walkthrough.mp4', 'fingerprint.js', 'guide.css', 'icon.ico', 'index.html', 'rulebook.html',
  'guard.html', 'guard.js', 'guard.css', 'proof.html', 'proof.css', 'lifecycle.html', 'lifecycle.css', 'rulebook.js', 'source.html', 'source.js', 'styles.css', 'verify.html',
]);
// Reviewed binary assets are content-pinned before they can enter either release.
const binaryAssets = new Map([
  ['public/technical-poster.jpg', 'f26d60295332009fe334cdca33bf5bca0ac2c16646ba2352a34010dc2a55cd78'],
  ['public/walkthrough-poster.jpg', 'ac30cae820b0e608c9be3476f570d7d3c39c2202c9ac792b3ee276ecd245776a'],
  ['public/coinbase-tape.webp', '7deafe695d8aeb1479ce956e1744b282f4ee56656860c4caf740eb3752eef955'],
  ['docs/media/settlement-replay.webp', 'a9b26ae6d678c020a5ce2f4cc7892ee277dc0ebac45415197b5389f0e4bf5b37'],
  ['docs/media/settlement-guard.webp', '8df1c4e360578b347e5940ba956cd33d66b62f74ed444e245e290664af66b345'],
  ['docs/media/banner.webp', '6f499780bcae49680a3595563ec92e5f362f673cdde7ae424be9363d394c39e1'],
  ['docs/media/bitcoin-review.webp', '510f8ea43f903e2f71dab3f55c16480b1da9dfbf05248b6b440eb50814062434'],
  ['docs/media/threshold-review.webp', 'ced6d33843a968c249040fcb55aa2c924b3f86742b9bec1ce9f1c05e093393b8'],
  ['public/icon.ico', '19043596cbc09bacec96708f0b6e86db47b79a36b2e88b3ce0d49e217d117ea8'],
  ['public/technical.mp4', '38843a41a9f91ae74ad6e1187d105e65f81a826f06928d3b570de00b9b36c77f'],
  ['public/walkthrough.mp4', '1f99b4604ff234c8977189b77e6be2d48e77b44cb8f8359f145305a434d8ef61'],
]);
const evidencePath = /^evidence\/(?:xci2-lifecycle|xci2-public-lifecycle|settlement-position|settlement-guard-tape|lifecycle|pm-amm-devnet-market|settlement-transaction|(?:raw|report)-[A-Za-z0-9][A-Za-z0-9-]{0,80})\.json$/;

const fixedDate = '2000-01-01T00:00:00Z';
const gitEnvironment = {
  PATH: process.env.PATH,
  LANG: 'C', LC_ALL: 'C', TZ: 'UTC',
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'Public Source', GIT_AUTHOR_EMAIL: 'source@example.invalid', GIT_AUTHOR_DATE: fixedDate,
  GIT_COMMITTER_NAME: 'Public Source', GIT_COMMITTER_EMAIL: 'source@example.invalid', GIT_COMMITTER_DATE: fixedDate,
};

function git(cwd, args) {
  return run('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', '-c', 'pack.threads=1', '-c', 'pack.writeReverseIndex=false', ...args], { cwd, env: gitEnvironment });
}

function checkText(bytes, relative) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error(`Non-UTF-8 public source: ${relative}`); }
  if (text.includes('\0') || disallowedContent.some(pattern => pattern.test(text))) {
    throw new Error(`Sensitive or binary content rejected in ${relative}`);
  }
  if (relative.endsWith('.json')) {
    JSON.parse(text, (key, value) => {
      if (Array.isArray(value) && value.length === 64 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
        throw new Error(`Potential keypair rejected in ${relative}`);
      }
      if (/^(?:secret[_-]?key|private[_-]?key|seed[_-]?phrase|mnemonic|access[_-]?token|api[_-]?key|password)$/i.test(key) && value) {
        throw new Error(`Sensitive JSON field rejected in ${relative}`);
      }
      return value;
    });
  }
}

async function* approvedFiles(project, relative) {
  const workflow = relative === '.github/workflows/verify.yml';
  if (relative.startsWith('.github/') && relative !== '.github/workflows' && !workflow) return;
  if (relative.startsWith('public/')) {
    const asset = relative.slice('public/'.length);
    if (asset !== 'evidence' && !staticAssets.has(asset) && !evidencePath.test(asset)) return;
  }
  const source = path.join(project, relative);
  const stat = await fs.lstat(source);
  if (stat.isSymbolicLink()) return;
  if ((rootFiles.includes(relative) && !stat.isFile()) || (directories.includes(relative) && !stat.isDirectory())) {
    throw new Error(`Unexpected type for public source path: ${relative}`);
  }
  if (stat.isDirectory()) {
    const entries = (await fs.readdir(source)).sort();
    for (const name of entries) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) continue;
      // Both recipes are reviewed source. The local runtime driver generates fresh keys
      // in memory and serializes only public proof data.
      const sourcePath = path.join(relative, name);
      if (excludedNames.test(name) && !['scripts/build.mjs','scripts/xci2/local-run.mjs'].includes(sourcePath)) continue;
      yield* approvedFiles(project, path.join(relative, name));
    }
    return;
  }
  const binaryHash = binaryAssets.get(relative);
  if (!stat.isFile() || (!workflow && !binaryHash && !rootFiles.includes(relative) && !extensions.has(path.extname(relative)))) return;
  if (stat.nlink !== 1 || stat.size > 5 * 1024 * 1024) throw new Error(`Unexpected public source file: ${relative}`);
  const file = await fs.open(source, constants.O_RDONLY | constants.O_NOFOLLOW);
  let bytes;
  try { bytes = await file.readFile(); } finally { await file.close(); }
  if (binaryHash) {
    if (createHash('sha256').update(bytes).digest('hex') !== binaryHash) {
      throw new Error('Unapproved binary asset: '+relative);
    }
  } else {
    checkText(bytes, relative);
  }
  yield { relative, bytes };
}

/** Serve exactly the same reviewed public assets that ship in the source snapshot. */
export async function* readPublicAssets(projectRoot) {
  for await (const { relative, bytes } of approvedFiles(await fs.realpath(projectRoot), 'public')) {
    yield { route: relative.slice('public'.length), data: bytes };
  }
}

export async function* readReviewerGuides(projectRoot) {
  for(const name of ['DEMO.md','STUDIO-EDITION.md','SUBMISSION.md','LIFECYCLE.md','COMPETITION.md','AUDIT.md','OPERATIONS.md','APPLICATION.md','LINEAGE.md','THIRD-PARTY.md']) {
    for await(const file of approvedFiles(await fs.realpath(projectRoot),'docs/'+name)) {
      yield {route:'/'+file.relative,data:file.bytes};
    }
  }
}

async function copyGitFiles(work, destination) {
  const data = path.join(work, '.git');
  const packs = await fs.readdir(path.join(data, 'objects/pack'));
  const pack = packs.find(name => /^pack-[a-f0-9]{40}\.pack$/.test(name));
  if (!pack || packs.filter(name => name.endsWith('.pack')).length !== 1) throw new Error('Expected one public Git pack');
  const files = ['HEAD', 'refs/heads/main', 'info/refs', 'objects/info/packs', `objects/pack/${pack}`, `objects/pack/${pack.replace(/\.pack$/, '.idx')}`];
  for (const file of files) {
    await fs.mkdir(path.dirname(path.join(destination, file)), { recursive: true });
    await fs.copyFile(path.join(data, file), path.join(destination, file));
  }
}

const artifacts = ['source.git', 'xcapital-market-integrity.zip'];

async function replaceArtifacts(stage, output) {
  const saved = [], installed = [];
  try {
    for (const name of artifacts) {
      try { await fs.rename(path.join(output, name), path.join(stage, `previous-${name}`)); saved.push(name); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    for (const name of artifacts) {
      await fs.rename(path.join(stage, name), path.join(output, name));
      installed.push(name);
    }
  } catch (error) {
    for (const name of installed) await fs.rm(path.join(output, name), { recursive: true, force: true });
    for (const name of saved) await fs.rename(path.join(stage, `previous-${name}`), path.join(output, name));
    throw error;
  }
}

/** Export the approved source tree as a static dumb-HTTP repository and matching ZIP. */
export async function buildPublicSource(projectRoot, outDir) {
  const project = await fs.realpath(projectRoot);
  await fs.mkdir(outDir, { recursive: true });
  const output = await fs.realpath(outDir);
  if (directories.some(dir => (output + path.sep).startsWith(path.join(project, dir) + path.sep))) {
    throw new Error('Output must be outside published source directories');
  }
  const work = await fs.mkdtemp(path.join(tmpdir(), 'public-source-'));
  const lock = path.join(output, '.public-source-build');
  try {
    await fs.mkdir(lock);
    try {
      const entries = new Set(await fs.readdir(project));
      for (const relative of [...rootFiles, ...directories]) {
        if (!entries.has(relative)) continue;
        for await (const { relative: file, bytes } of approvedFiles(project, relative)) {
          const destination = path.join(work, file);
          await fs.mkdir(path.dirname(destination), { recursive: true });
          await fs.writeFile(destination, bytes, { mode: 0o644 });
        }
      }
      await git(work, ['init', '--template=', '--initial-branch=main', '--object-format=sha1', '.']);
      await git(work, ['add', '--force', '--', '.']);
      await git(work, ['commit', '--no-gpg-sign', '-m', 'Public source release']);
      await git(work, ['repack', '-a', '-d']);
      await git(work, ['update-server-info']);
      await git(work, ['fsck', '--full', '--strict']);
      await copyGitFiles(work, path.join(lock, artifacts[0]));
      await git(work, ['archive', '--format=zip', '--prefix=xcapital-market-integrity/', `--output=${path.join(lock, artifacts[1])}`, 'HEAD']);
      const { stdout } = await git(work, ['rev-parse', 'HEAD']);
      await replaceArtifacts(lock, output);
      return { commit: stdout.trim() };
    } finally { await fs.rm(lock, { recursive: true, force: true }); }
  } finally { await fs.rm(work, { recursive: true, force: true }); }
}
