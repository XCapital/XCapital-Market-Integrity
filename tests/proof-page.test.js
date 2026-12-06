import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {browserModule} from '../scripts/browser-registry.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const element = () => ({
  textContent:'', dataset:{}, listeners:{}, attributes:{}, children:[],
  append(...items) {this.children.push(...items);},
  replaceChildren(...items) {this.children = items;},
  setAttribute(name,value) {this.attributes[name] = value;},
  addEventListener(event,fn) {this.listeners[event] = fn;},
});

async function openProofPage(search) {
  const page = await readFile(new URL('../public/proof.html',import.meta.url),'utf8');
  assert.match(page,/connect-src 'none'/);
  const own = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],element()]));
  const javascript = await browserModule(root,'proof-review.js');
  const runtime = {
    document:{getElementById:id=>own.get(id),createElement:element},
    location:{search},
    TextEncoder,TextDecoder,Uint8Array,URL,URLSearchParams,Response,Headers,AbortSignal,crypto:globalThis.crypto,
    atob,btoa,structuredClone,setTimeout,clearTimeout,console,
  };
  runInNewContext(javascript.toString(),runtime);
  async function settled() {
    const start = Date.now();
    while (own.get('proof-result').attributes['aria-busy'] === 'true' && Date.now()-start < 5000) {
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.equal(own.get('proof-result').attributes['aria-busy'],'false',own.get('proof-summary').textContent);
  }
  await settled();
  return {own, settled};
}

test('the offline local proof checks the signed outcome and recovers after a changed proposal or rehearsal upload', async () => {
  const {own, settled} = await openProofPage('?case=local');
  assert.equal(own.get('proof-result').dataset.state,'verified',own.get('proof-summary').textContent);
  assert.equal(own.get('outcome-title').textContent,'Signed instruction verified');
  own.get('altered').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'rejected');
  assert.equal(own.get('proof-details').hidden,true);
  assert.equal(own.get('public-claim').hidden,true);
  assert.match(own.get('proof-summary').textContent,/SIDE_MISMATCH/);
  const file = new File([JSON.stringify({schema:'xcapital.settlement-guard-rehearsal/1'})],'rehearsal.json');
  own.get('proof-file').listeners.change({currentTarget:{files:[file]}});
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'rehearsal');
  assert.equal(own.get('rehearsal-replay').hidden,false);
  own.get('example').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'verified');
  assert.equal(own.get('rehearsal-replay').hidden,true);
});

test('the default viewer replays the public settlement, links its five signatures and rejects the opposite winner', async () => {
  const {own, settled} = await openProofPage('');
  assert.equal(own.get('proof-result').dataset.state,'verified',own.get('proof-summary').textContent);
  assert.equal(own.get('outcome-title').textContent,'Signed payout verified');
  assert.match(own.get('proof-summary').textContent,/9\.510799 test mUSDC/);
  assert.equal(own.get('proof-precommit').hidden,true);
  const packet = JSON.parse(await readFile(new URL('../public/evidence/xci2-public-lifecycle.json',import.meta.url),'utf8'));
  const stages = ['create','buyYes','buyNo','resolve','claim'];
  const links = own.get('transaction-links').children.map(item => item.children[0].href);
  assert.deepEqual(links, stages.map(kind => 'https://explorer.solana.com/tx/' + packet.steps[kind].signature + '?cluster=devnet'));
  assert.equal(own.get('public-claim').href, links.at(-1));
  own.get('altered').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'rejected');
  assert.match(own.get('proof-summary').textContent,/altered proposal says NO.*61\.85.*supports YES.*SIDE_MISMATCH/);
  assert.equal(own.get('public-claim').hidden,true);
  own.get('example').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'verified');
  assert.equal(own.get('public-claim').hidden,false);
});
