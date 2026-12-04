import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildPublicSource, readPublicAssets } from '../scripts/public-source.mjs';
import { createHandler, contentType } from '../src/http.js';

const run = promisify(execFile);

async function fixture(t) {
  const tmp = await fs.mkdtemp(path.join(tmpdir(), 'public-source-test-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const source = path.join(tmp, 'project');
  const output = path.join(tmp, 'dist');
  async function write(name, body) {
    const full = path.join(source, name);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, body);
  }
  await write('README.md', '# Public release\n');
  return { tmp, source, output, write };
}

async function httpAssets(t, root) {
  const handler = createHandler({ readAsset: async name => {
    try { return { body: await fs.readFile(path.join(root, name)), type: contentType(name) }; }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }});
  const server = createServer(async (req, res) => {
    try {
      const response = await handler(new Request(new URL(req.url, 'http://localhost'), { method: req.method }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500).end(); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/source.git`;
}

test('static HTTP clone and ZIP contain the same public commit with a neutral identity', async t => {
  const { source, output, tmp, write } = await fixture(t);
  for (const name of ['.gitignore', 'src/main.js', 'docs/LINEAGE.md', 'scripts/build.mjs', 'scripts/devnet-demo.cjs', 'scripts/capture.mjs', 'scripts/smoke.mjs', 'tests/http.test.js']) await write(name, 'public\n');
  for (const name of ['hosting.json', '.env', '.openai/hosting.json', 'docs/.git/config', 'src/.hidden/evidence.js', 'tests/data-keypair.json', 'public/credentials.json', 'public/node_modules/module.js', 'src/generated.log']) await write(name, 'local');
  await fs.symlink(path.join(source, '.env'), path.join(source, 'docs', 'notes.md'));
  const first = await buildPublicSource(source, output);
  const zipPath = path.join(output, 'xcapital-market-integrity.zip');
  const zip = await fs.readFile(zipPath);
  const repo = path.join(output, 'source.git');
  const { stdout: listed } = await run('unzip', ['-Z1', zipPath]);
  const prefix = 'xcapital-market-integrity/';
  const archived = listed.trim().split('\n').filter(name => !name.endsWith('/')).map(name => name.slice(prefix.length)).sort();
  const expected = ['.gitignore', 'README.md', 'docs/LINEAGE.md', 'scripts/build.mjs', 'scripts/capture.mjs', 'scripts/devnet-demo.cjs', 'scripts/smoke.mjs', 'src/main.js', 'tests/http.test.js'];
  assert.deepEqual(archived, expected);
  const packNames = await fs.readdir(path.join(repo, 'objects/pack'));
  assert.equal(packNames.length, 2);
  const packName = packNames.find(n => n.endsWith('.pack'));
  const pack = await fs.readFile(path.join(repo, 'objects/pack', packName));
  for (const sub of ['config', 'hooks', 'logs', 'description', 'index', 'packed-refs']) {
    await assert.rejects(fs.access(path.join(repo, sub)), { code: 'ENOENT' });
  }
  const cloned = path.join(tmp, 'clone');
  const url = await httpAssets(t, output);
  await run('git', ['-c', 'http.proxy=', 'clone', url, cloned]);
  const git = async args => (await run('git', ['-C', cloned, ...args])).stdout.trim();
  assert.deepEqual((await git(['ls-files'])).split('\n'), expected);
  assert.equal(await git(['rev-parse', 'HEAD']), first.commit);
  assert.equal(await git(['show', '-s', '--format=%an <%ae>']), 'Public Source <source@example.invalid>');
  assert.equal(await git(['rev-list', '--all', '--count']), '1');
  assert.equal(await git(['fsck', '--full', '--strict']), '');
  await fs.chmod(path.join(source, 'src/main.js'), 0o755);
  assert.deepEqual(await buildPublicSource(source, output), first);
  assert.deepEqual(await fs.readFile(zipPath), zip);
  assert.deepEqual(await fs.readFile(path.join(repo, 'objects/pack', packName)), pack);
});

test('release fails closed on public files with secrets and retains the prior release', async t => {
  const { source, output, write } = await fixture(t);
  const first = await buildPublicSource(source, output);
  const head = path.join(output, 'source.git', 'refs/heads/main');
  for (const body of [
    'gh' + 'p_' + 's'.repeat(36),
    'https://docs.' + 'google.com/document/d/' + 'a'.repeat(32),
    'https://provider.test/rpc?' + 'api-key=' + 'v'.repeat(24),
    'private' + '_key = "' + 'v'.repeat(20) + '"',
    Buffer.from([0x00, 0x72, 0x01]),
  ]) {
    await write('docs/LINEAGE.md', body);
    await assert.rejects(buildPublicSource(source, output), /rejected in docs\/LINEAGE.md/);
    assert.equal((await fs.readFile(head, 'utf8')).trim(), first.commit);
  }
  await write('docs/LINEAGE.md', 'public');
  await write('public/evidence/report-review.json', JSON.stringify(Array.from({ length: 64 }, (_, n) => n)));
  await assert.rejects(buildPublicSource(source, output), /Potential keypair/);
  assert.deepEqual((await fs.readdir(output)).sort(), ['source.git', 'xcapital-market-integrity.zip']);
});


test('public asset routes share the source allowlist and pin the approved icon', async t => {
  const { source, output, write } = await fixture(t);
  await write('public/index.html', 'Test');
  await write('public/evidence/memo.json', '{}');
  await write('public/evidence/settlement-transaction.json', '{}');
  await write('public/lab.js', 'local');
  await write('public/.staging/test.js', 'local');
  const icon = await fs.readFile(new URL('../public/icon.ico', import.meta.url));
  await write('public/icon.ico', icon);
  async function names() {
    const routes = [];
    for await (const { route } of readPublicAssets(source)) routes.push(route);
    return routes.sort();
  }
  assert.deepEqual(await names(), ['/evidence/settlement-transaction.json', '/icon.ico', '/index.html']);
  await buildPublicSource(source, output);
  const { stdout } = await run('unzip', ['-Z1', path.join(output, 'xcapital-market-integrity.zip')]);
  assert.match(stdout, /public\/icon\.ico\n/);
  assert.doesNotMatch(stdout, /memo|staging|lab\.js/);
  const changed = Buffer.from(icon);
  changed[changed.length - 1] ^= 1;
  await write('public/icon.ico', changed);
  await assert.rejects(names(), /Unapproved binary/);
  await assert.rejects(buildPublicSource(source, output), /Unapproved binary/);
});

test('the public screencast is pinned to the reviewed video bytes',async t=>{
  const {source,write}=await fixture(t);
  const file='public/walkthrough.mp4';
  const bytes=await fs.readFile(new URL('../'+file,import.meta.url));
  await write(file,bytes);
  const list=async()=>{for await(const asset of readPublicAssets(source))if(asset.route==='/walkthrough.mp4')return asset.data;};
  assert.deepEqual(await list(),bytes);
  const changed=Buffer.from(bytes);changed[changed.length-1]^=1;await write(file,changed);
  await assert.rejects(list(),/Unapproved binary asset/);
});
