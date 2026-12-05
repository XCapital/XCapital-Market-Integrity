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

test('the offline browser proof page checks signed bytes, rejects a changed side, and permits replay', async () => {
  const page = await readFile(new URL('../public/proof.html',import.meta.url),'utf8');
  assert.match(page,/connect-src 'none'/);
  const own = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],element()]));
  const javascript = await browserModule(root,'proof-review.js');
  const runtime = {
    document:{getElementById:id=>own.get(id),createElement:element},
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
  assert.equal(own.get('proof-result').dataset.state,'verified',own.get('proof-summary').textContent);
  assert.equal(own.get('outcome-title').textContent,'Signed instruction verified');
  own.get('altered').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'rejected');
  assert.equal(own.get('proof-details').hidden,true);
  own.get('example').listeners.click();
  await settled();
  assert.equal(own.get('proof-result').dataset.state,'verified');
});
