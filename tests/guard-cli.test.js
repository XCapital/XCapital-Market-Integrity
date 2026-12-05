import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../scripts/guard.mjs',import.meta.url));
const run = args => spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});

test('operator CLI composes an exact name and fails closed before a signer can run',() => {
  const name = 'XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30';
  const composed = run(['rule','2026-12-02T10:35:00Z','72.30']);
  assert.equal(composed.status,0);
  assert.equal(composed.stdout.trim(),name);
  assert.equal(run(['rule','2026-12-02T10:35:01Z','72.30']).status,1);
  const hold = run(['check','INVALID','INVALID','NO',name]);
  assert.equal(hold.status,2);
  assert.equal(JSON.parse(hold.stdout).instruction,null);
  assert.equal(run(['check','INVALID','INVALID','MAYBE',name]).status,1);
});
