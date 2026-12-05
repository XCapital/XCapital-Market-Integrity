import {operatorAction,reviewNote,bitcoinComparison,coinbaseRuleComparison} from './review-note.js';

const $ = id => document.getElementById(id);
const registry = $('queue-items');
const panel = $('inspection');
const search = $('search');
const filter = $('status-filter');
const publicKey = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle:'medium', timeStyle:'medium', timeZone:'UTC' });
const state = { markets:[], total:null, featured:null, selected:null, pageSize:35, report:null, mode:null, queueRequest:0, reportRequest:0 };
let reportController;
let queueController;

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined && content !== null) node.textContent = String(content);
  return node;
}
function safeUrl(input) {
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function link(label, target, className='text-link') {
  const node = el('a', className, label);
  if (target.startsWith('/') && !target.startsWith('//')) node.href = target;
  else if (safeUrl(target)) {
    node.href = safeUrl(target);
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
  }
  return node;
}
function action(label, handler, className='btn') {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}
function formatDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const time = typeof value === 'number' && value < 100000000000 ? value * 1000 : value;
  const date = new Date(time);
  return Number.isNaN(date.valueOf()) ? null : dateFormat.format(date) + ' UTC';
}
function shortKey(key) { return key && key.length > 15 ? key.slice(0,6) + '…' + key.slice(-6) : key; }
function mark(text) { $('announce').textContent = text; }
function captureMode(value) { return Boolean(value && !['live','rpc'].includes(String(value).toLowerCase())); }
function getAddress() { return new URL(location.href).searchParams.get('market'); }
function setAddress(address, mode) {
  const url = new URL(location.href);
  if (url.searchParams.get('market') === address) return;
  if (mode==='push') url.searchParams.delete('mode');
  if (address) url.searchParams.set('market', address);
  else url.searchParams.delete('market');
  history[mode === 'push' ? 'pushState' : 'replaceState']({},'',url);
}
async function request(path, signal, onHeaders) {
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(path,{signal:signal ? AbortSignal.any([signal,timeout]) : timeout, cache:'no-store', headers:{Accept:'application/json'}});
  let result;
  try { result = await response.json(); } catch { throw new Error('The service returned an unreadable response.'); }
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : result.error?.message || 'The audit service returned HTTP ' + response.status + '.');
  onHeaders?.(response.headers);
  return result;
}
function box(title, message, retry) {
  const node = el('div','panel idle');
  const icon = el('span','idle-icon','◎'); icon.setAttribute('aria-hidden','true');
  node.append(icon,el('h2','',title),el('p','',message));
  if (retry) node.append(action('Try again',retry));
  return node;
}
function guide() {
  const box = el('section','panel guide');
  const copy = el('div');
  copy.append(el('h3','','Bitcoin rulebook'),el('p','','Preflight a block-height condition against two Bitcoin indexers before binding it to a market.'));
  box.append(copy,link('Open rulebook','/rulebook','btn'));
  return box;
}
function updateFilters() {
  const current=filter.value;
  filter.replaceChildren(new Option('All states',''));
  const statuses=[...new Set(state.markets.map(m => m.status).filter(Boolean))].sort();
  for(const status of statuses) filter.add(new Option(status,status));
  if(statuses.includes(current)) filter.value=current;
}
function renderRegistry() {
  registry.replaceChildren();
  $('more').hidden=true;
  const needle=search.value.trim().toLowerCase();
  const matches=state.markets.filter(m=>(!$('evidence-only').checked || m.reference || m.bound) && (!filter.value || m.status===filter.value) &&
    (!needle || (m.name || '').toLowerCase().includes(needle) || m.address.toLowerCase().includes(needle)));
  for(const market of matches.slice(0,state.pageSize)) {
    const item=action('',() => { choose(market.address,'push'); if(matchMedia('(max-width:720px)').matches) panel.scrollIntoView({block:'start'}); },'queue-item');
    item.setAttribute('aria-pressed',String(market.address===state.selected));
    item.append(el('span','queue-name',market.name || 'Unnamed market'));
    const meta=el('span','queue-meta');
    if(market.status) { const dot=el('i','state-dot'+(market.resolved?' resolved':'')); dot.setAttribute('aria-hidden','true'); meta.append(dot,el('span','',market.status)); }
    meta.append(el('span','',shortKey(market.address)));
    if(market.name?.startsWith('XCI1:BTC:') && market.bound) meta.append(el('span','badge','XCI1'));
    if(market.name?.startsWith('XCI2:') && market.bound) meta.append(el('span','badge','XCI2 close'));
    if(market.address===state.featured) meta.append(el('span','featured-label','Featured audit'));
    item.append(meta); registry.append(item);
  }
  if(!matches.length) {
    if(publicKey.test(search.value.trim())) {
      const row=el('div','queue-empty');
      row.append(action('Inspect this address',() => choose(search.value.trim(),'push')));
      registry.append(row);
    } else {
      registry.append(el('p','queue-empty', needle || filter.value ? 'No matching market in this registry.' : state.queueError ? 'Enter a market address above to request its account directly.' : state.total===null ? 'Requesting registry…':'The registry returned no markets.'));
    }
  }
  $('more').hidden=matches.length<=state.pageSize;
  $('more').textContent='Show more markets ('+Math.max(0,matches.length-state.pageSize)+')';
}
function showRegistry(data) {
  if(!Array.isArray(data.markets)) throw new Error('The registry response did not contain a market list.');
  state.markets=data.markets.filter(m=>m && typeof m.address==='string' && publicKey.test(m.address));
  state.total=Number.isSafeInteger(data.total)?data.total:state.markets.length;
  state.featured=data.featuredAddress;
  const featuredIndex=state.markets.findIndex(m=>m.address===state.featured);
  if(featuredIndex>0) state.markets.unshift(state.markets.splice(featuredIndex,1)[0]);
  state.mode=data.mode;
  state.queueError=null;
  $('queue-count').textContent=state.total.toLocaleString('en-US');
  $('supported-count').textContent=state.markets.filter(m=>m.bound || m.reference).length.toLocaleString('en-US');
  const when=formatDate(data.observedAt);
  $('sync').textContent=(captureMode(data.mode)?'Captured':data.transport==='browser-rpc'?'Live · browser RPC':'Live · server RPC')+(when?' · '+when:'');
  $('queue-scope').textContent=data.scope==='full' ? `Full binary-market registry · finalized slot ${Number(data.slot).toLocaleString('en-US')}` : '';
  const notes=[];
  if(captureMode(data.mode)) notes.push('Captured registry'+(when?' · '+when:'')+'.');
  if(data.warning) notes.push(String(data.warning));
  $('queue-notice').replaceChildren(...(notes.length?[el('p','notice',notes.join(' '))]:[]));
  updateFilters(); renderRegistry();
}
async function loadRegistry(refresh=false) {
  const id=++state.queueRequest;
  queueController?.abort(); queueController=new AbortController();
  $('refresh').disabled=true; $('sync').textContent='Reading registry…';
  let nextAddress=getAddress() || state.selected;
  const inspecting=Boolean(nextAddress);
  if(inspecting) void choose(nextAddress,'replace',refresh || !state.report);
  try {
    const signal=queueController.signal;
    const {workbenchDirectory}=await import('./registry-client.js');
    const data=new URL(location.href).searchParams.get('mode')==='captured' ? await request('/api/markets?mode=captured',signal) : await workbenchDirectory(()=>request('/api/markets',signal),{signal,onCapture:capture=>{
      if(id===state.queueRequest) {
        showRegistry(capture);
        $('sync').textContent='Checking live Solana RPC…';
      }
    }});
    if(id!==state.queueRequest) return;
    showRegistry(data);
    nextAddress=nextAddress || data.featuredAddress || state.markets[0]?.address;
    if(!nextAddress) {
      panel.setAttribute('aria-busy','false');
      panel.replaceChildren(box('No markets returned','Try refreshing the registry, or inspect a known pm-AMM market address.'),guide());
    }
  } catch(error) {
    if(id!==state.queueRequest || error.name==='AbortError') return;
    state.queueError=error.message;
    $('sync').textContent='Registry unavailable';
    $('queue-notice').replaceChildren(el('p','notice',state.markets.length?'Refresh failed. Showing the last registry loaded in this session.':'Registry unavailable. '+error.message));
    renderRegistry();
    if(!nextAddress) {
      panel.setAttribute('aria-busy','false');
      panel.replaceChildren(box('Registry unavailable','The service could not read the market list. You can retry or inspect a known address.',() => loadRegistry(true)),guide());
    }
  } finally { if(id===state.queueRequest) $('refresh').disabled=false; }
  // An explicit choice made while refreshing must take precedence.
  if(!inspecting && !state.selected && nextAddress) await choose(nextAddress,'replace',refresh || !state.report);
}
function factList(entries) {
  const dl=el('dl','fact-list');
  for(const [name,value] of entries) {
    if(value===null || value===undefined || value==='') continue;
    const row=el('div','fact'); row.append(el('dt','',name),el('dd','',value)); dl.append(row);
  }
  return dl;
}
function section(title,count) {
  const outer=el('section','panel card-inner');
  const header=el('div','card-heading'); header.append(el('h3','',title));
  if(Number.isFinite(count)) header.append(el('span','count',count));
  outer.append(header); return outer;
}
function headline(report) {
  const {market,chain}=report;
  const head=el('header','panel report-head');
  const top=el('div','report-top');
  const heading=el('div');
  heading.append(el('p','eyebrow section-code','Inspection report'),el('h2','',market.name || 'Unnamed market'));
  const meta=el('div','market-meta');
  if(market.status) meta.append(el('span','badge',market.status));
  if(market.marketId!=null) meta.append(el('span','', 'Market '+market.marketId));
  heading.append(meta);
  const actions=el('div','actions');
  actions.append(action('Copy link',share),action('Export JSON',download,'btn accent'),link('Verify a receipt','/verify','btn'));
  top.append(heading,actions);
  const foot=el('div','report-foot');
  const label=chain.slot!=null?(chain.commitment||'Observed')+' slot '+Number(chain.slot).toLocaleString('en-US'):'Slot unavailable';
  foot.append(el('span','chain-meta',label.charAt(0).toUpperCase()+label.slice(1)),
    link('View on Solana Explorer','https://explorer.solana.com/address/'+encodeURIComponent(market.address)+'?cluster=devnet'));
  head.append(top,foot);
  const comparison=market.address===ownedAddress ? initial.find(r=>r.verdict.status==='ambiguous') :
    market.reference && initial.find(r=>r.market.reference && r.market.address!==market.address);
  if (publicKey.test(market.address) && publicKey.test(market.authority) && !(market.resolved && report.rule?.kind==='coinbase-minute-close-v2')) {
    const query = new URLSearchParams({market:market.address,authority:market.authority});
    head.append(link('Check a proposal for this market','/guard?'+query+'#live','case-link'));
  }
  if(market.address===ownedAddress) head.append(link('Trace the winning payout →','/lifecycle','case-link'));
  if(comparison) {
    const swap=action(comparison.verdict.status==='ambiguous'?'Compare the $72.30 threshold touch':'Compare the $100 settlement',()=>choose(comparison.market.address,'push'),'case-link');
    head.append(swap);
  }
  return head;
}
function isReference(report) {
  return report.rule?.kind==='coinbase-minute-range' || ['corroborated','contradicted','ambiguous'].includes(report.verdict.status);
}
function conclusion(report) {
  const verdict=report.verdict;
  const severity=['pass','warn','fail'].includes(verdict.severity)?verdict.severity:'unknown';
  const block=el('section','verdict '+severity);
  block.append(el('p','eyebrow',isReference(report)?'Reference-price assessment':'Resolution verdict'),el('h3','',verdict.label || 'Verdict unavailable'),el('p','',verdict.detail));
  const proof=bitcoinComparison(report);
  if(proof) {
    const strip=el('div','btc-proof');
    strip.append(el('strong','',proof.expression),
      el('span','',`Transactions in Bitcoin block ${proof.height.toLocaleString('en-US')} · both indexers agree`));
    const links=el('span','proof-links');
    for(const source of proof.sources) links.append(link(source.name,source.links.block));
    strip.append(links);block.append(strip);
  }
  if(report.rule || report.actual || report.market.side) {
    const outcomes=el('div','outcomes');
    for(const [label,value] of [[report.rule?.kind==='coinbase-minute-close-v2'?'Bound rule outcome':'Reference outcome',report.expected ?? 'Undetermined'],['Recorded winner',report.actual ?? report.market.side ?? 'Unrecorded']]) {
      const cell=el('div','outcome'); cell.append(el('span','',label),el('strong','',value)); outcomes.append(cell);
    }
    block.append(outcomes);
  }
  const comparison=coinbaseRuleComparison(report);
  if(comparison) {
    const details=el('details','observation-compare');
    details.open=true;
    details.append(el('summary','','Compare observation rules'),el('p','compare-caption',comparison.caution));
    const grid=el('div','compare-grid');
    for(const row of comparison.rows) {
      const card=el('div','compare-card');
      card.append(el('h4','',row.label),el('span','compare-label',row.observation),
        el('strong','compare-formula',row.expression+' → '+row.outcome),
        el('span','compare-label','Hypothetical outcome'));
      grid.append(card);
    }
    details.append(grid,el('p','compare-timing',comparison.timing),el('p','compare-caption',comparison.recommendation));
    block.append(details);
  }
  const guidance=operatorAction(verdict.status,report.rule);
  if(guidance) {
    const next=el('div','operator-action');
    next.append(el('strong','','Operator review · '),document.createTextNode(guidance),
      action('Download review note',()=>exportFile(report,reviewNote(report),'text/plain','txt'),'case-link'));
    if (report.rule?.kind==='coinbase-minute-close-v2') {
      next.append(link('Replay the exported account receipt','/verify','case-link'),
        link('Verify a signed transaction packet','/proof','case-link'));
    }
    block.append(next);
  }
  return block;
}
const statusLabels={pass:['✓','Pass'],warn:['!','Review'],fail:['×','Fail'],unknown:['?','Unknown']};
function checksCard(report) {
  const items=Array.isArray(report.checks)?report.checks:[];
  const card=section('Integrity checks',items.length);
  const ul=el('ul','check-list');
  for(const item of items) {
    const status=Object.hasOwn(statusLabels,item.status)?item.status:'unknown';
    const [char,label]=statusLabels[status];
    const row=el('li'); const icon=el('span','signal '+status,char);icon.setAttribute('aria-hidden','true');
    const body=el('div'); body.append(el('div','check-title',item.label),el('p','check-copy',item.detail));
    row.append(icon,body,el('span','pill '+status,label));ul.append(row);
  }
  card.append(ul);
  if(!items.length) card.append(el('p','detail-note','This report contains no checks.'));
  return card;
}
function evidenceCard(report) {
  const sources=Array.isArray(report.evidence)?report.evidence:[];
  const card=section('Evidence sources',sources.length);
  const ul=el('ul','source-list');
  for(const source of sources) {
    const row=el('li');const url=safeUrl(source.url);
    row.append(url?link(source.source || source.name || 'Source',url,'source-link'):el('div','source-name',source.source || 'Source'));
    if(url) row.append(el('span','source-domain',new URL(url).hostname));
    if(source.detail) row.append(el('p','source-detail',source.detail));
    if(source.providerHttpDate) row.append(el('p','source-detail','Provider HTTP Date · '+formatDate(source.providerHttpDate)));
    else if(source.responseDate) row.append(el('p','source-detail','Archived timestamp (origin unspecified) · '+formatDate(source.responseDate)));
    else if(source.venue && !source.error) row.append(el('p','source-detail','Provider HTTP Date unavailable'));
    ul.append(row);
  }
  card.append(ul);
  if(!sources.length) card.append(el('p','detail-note','No source links were supplied.'));
  return card;
}
function provenanceCard(report) {
  const {market,chain}=report;const card=section('Chain record');
  card.append(factList([['Network',chain.cluster],['Observed',formatDate(chain.observedAt)],['Market address',market.address],['Authority',market.authority],['Market deadline',formatDate(market.endTs)],['Program',chain.programId]]));
  return card;
}
function ruleCard(report) {
  const reference=isReference(report);
  const card=section(reference?'Coinbase reference method':'Settlement rule');
  if(report.rule.kind==='coinbase-minute-close-v2') {
    card.append(el('p','detail-note standalone','The on-chain name binds the closing SOL-USD trade in the UTC minute beginning '+report.rule.minuteUTC+'. A close at or above $'+report.rule.threshold+' gives YES.'),
      el('p','reference-note','Coinbase Exchange and Advanced Trade report one venue. This account review compares the recorded side and dated closing prices. To establish who signed and when the transaction ran, inspect its signed packet.'));
    for(const source of report.evidence.filter(e=>e.candle && e.providerHttpDate)) {
      card.append(factList([[source.name+' close','$'+source.candle.close],['Provider response UTC',source.providerHttpDate]]));
    }
  } else card.append(el('p','detail-note standalone', report.rule.description || report.rule.name));
  if(reference) {
    const prices=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6});
    const price=x=>Number.isFinite(x)?prices.format(x):'Unavailable';
    const observations=(report.evidence || []).filter(s=>s.venue==='Coinbase SOL-USD spot');
    if(observations.length) {
      const region=el('div','table-region');
      const table=el('table','reference-table');
      const cap=el('caption','','SOL-USD spot · inclusive threshold '+price(report.rule.threshold));
      const head=el('thead'); const labels=el('tr');
      for(const name of ['Endpoint','Prior close','Minute low','Minute high']) {
        const th=el('th','',name);th.scope='col';labels.append(th);
      }
      head.append(labels);
      const body=el('tbody');
      for(const source of observations) {
        const tr=el('tr');const th=el('th','',source.name || source.source);th.scope='row';tr.append(th);
        tr.append(el('td','',price(source.previous?.close)),el('td','',price(source.candle?.low)),el('td','',price(source.candle?.high)));
        body.append(tr);
      }
      table.append(cap,head,body);region.append(table);card.append(region);
    }
    card.append(el('p','reference-note','Exchange and Advanced Trade report prices from one venue. The previous close and the named minute’s traded range constrain the reference outcome.'));
  }
  if(report.rule.name && !reference) card.append(el('p','rule-line',report.rule.name));
  card.append(factList([['Confirmation policy',report.rule.requiredConfirmations != null?report.rule.requiredConfirmations+' Bitcoin blocks':null],['Evidence check completed',formatDate(report.evidenceCheckedAt)]]));
  return card;
}
let settlementArchive;
async function addSettlementProof(report, anchor) {
  // Historical receipts are additional evidence, separate from a fresh audit.
  // Show them only when their identity and outcome agree with this live record.
  if (!report.market.resolved || !report.actual) return;
  try {
    settlementArchive ??= request('/evidence/settlement-transaction.json');
    const archive=await settlementArchive;
    if (state.report!==report || !anchor.isConnected || archive.cluster!=='devnet' ||
      archive.genesisHash!==report.chain.genesisHash || archive.commitment!=='finalized') return;
    const entry=archive.cases?.map(c=>c.proof).find(proof=>proof &&
      proof.market===report.market.address && proof.authority===report.market.authority &&
      proof.programId===report.chain.programId && proof.winningSide===report.actual &&
      proof.instruction==='resolve_market' && Number.isSafeInteger(proof.slot) && proof.slot<=report.chain.slot &&
      typeof proof.signature==='string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(proof.signature));
    if(!entry) return;
    const node=section('Settlement transaction');
    const detail=el('p','detail-note standalone',
      'The pm-AMM resolve_market instruction recorded '+entry.winningSide+' at slot '+entry.slot.toLocaleString('en-US')+'.');
    const row=el('div','report-foot');
    row.append(el('span','chain-meta',formatDate(entry.blockTime)),
      link('Open finalized transaction','https://explorer.solana.com/tx/'+entry.signature+'?cluster=devnet'));
    node.append(detail,row);anchor.replaceChildren(node);
  } catch {
    // An unavailable optional archive has no bearing on the report verdict.
    settlementArchive=null;
  }
}
function renderReport(report,warning) {
  state.report=report;
  const pieces=[];
  const archived=captureMode(report.mode);
  const label=archived?'Saved evidence':'Live account audit';
  const notice=el('div','mode-note audit-mode');
  notice.append(el('span','',label+' · '+(formatDate(report.chain.observedAt)||'time unavailable')+(warning?' · '+warning:'')));
  const params=new URLSearchParams({market:report.market.address,mode:archived?'live':'captured'});
  if(archived||initial.some(r=>r.market.address===report.market.address)) notice.append(link(archived?'Run live audit':'Open saved audit','/?'+params+'#inspection'));
  pieces.push(notice);
  pieces.push(headline(report),conclusion(report));
  if(report.rule) pieces.push(ruleCard(report));
  pieces.push(checksCard(report));
  const grid=el('div','metadata-grid');grid.append(evidenceCard(report),provenanceCard(report));pieces.push(grid);
  const proof=el('div','proof-mount');pieces.push(proof);
  const receipt=el('details','panel raw');receipt.append(el('summary','','Audit receipt'));
  receipt.append(factList([['Schema',report.schema],['SHA-256',report.digest]]));
  receipt.append(el('pre','',JSON.stringify(report,null,2)));pieces.push(receipt,guide());
  panel.replaceChildren(...pieces);panel.setAttribute('aria-busy','false');
  addSettlementProof(report,proof);
  mark('Loaded audit. '+(report.verdict.label || ''));
}
async function choose(address,mode='push',force=false) {
  if(state.selected===address && state.report && !force) return;
  const id=++state.reportRequest;
  reportController?.abort(); reportController=new AbortController();
  const previous = state.report?.market.address===address ? state.report : null;
  state.selected=address;state.report=previous;
  setAddress(address,mode);renderRegistry();
  panel.setAttribute('aria-busy','true');
  if(!address || !publicKey.test(address)) {
    panel.setAttribute('aria-busy','false');
    panel.replaceChildren(box('Invalid market address','Use a base58 Solana account address or select a market from the registry.'),guide());
    return;
  }
  const saved=initial.find(r=>r.market.address===address);
  const viewMode=new URL(location.href).searchParams.get('mode');
  if(viewMode==='captured' && saved){renderReport(saved);return;}
  if(!previous) panel.replaceChildren(box('Reading market account','Retrieving the pm-AMM account and its settlement evidence…'));
  try {
    const query = new URLSearchParams({market:address});
    if (viewMode==='captured' || viewMode==='live') query.set('mode',viewMode);
    const signal=reportController.signal;
    const {workbenchAudit}=await import('./registry-client.js');
    const remote=onHeaders=>request('/api/audit?'+query,signal,onHeaders);
    const data=viewMode==='captured'?{report:await remote(),transport:'saved'}:await workbenchAudit(address,remote,{origin:location.origin,signal});

    if(id!==state.reportRequest) return;
    const report=data.report || data;
    if(report?.market?.address!==address || !report.chain || !report.verdict) throw new Error('The receipt does not identify the requested market.');
    let warning=null;
    if(data.advancedRetryAt)warning='Coinbase Advanced Trade is rate-limiting this site. Retry after '+formatDate(data.advancedRetryAt)+'.';
    else if(data.transport==='browser-rpc')warning='Account read directly from Solana devnet.';
    else if(report.mode==='captured' && viewMode!=='captured')warning='Live sources are temporarily unavailable.';
    renderReport(report,warning);
  } catch(error) {
    if(id!==state.reportRequest || error.name==='AbortError') return;
    panel.setAttribute('aria-busy','false');
    if(saved && viewMode!=='live'){renderReport(saved,'Live service unavailable.');return;}
    const unavailable=box('Live audit unavailable',error.message,() => choose(address,'replace',true));
    if(saved) unavailable.append(link('Open verified saved audit','/?'+new URLSearchParams({market:address,mode:'captured'})+'#inspection'));
    panel.replaceChildren(unavailable,guide());
    mark('Audit unavailable');
  }
}
function download() {
  if(!state.report) return;
  exportFile(state.report,JSON.stringify(state.report,null,2)+'\n','application/json','json');
}
function exportFile(report,content,type,extension) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=el('a');a.href=url;a.download='xcapital-'+report.market.address+'.'+extension;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  mark(extension==='json'?'JSON audit exported.':'Operator review note exported.');
}
async function share(event) {
  const node=event.currentTarget;
  const url=new URL(location.href);
  if(state.report?.mode==='captured') url.searchParams.set('mode','captured');
  try {
    await navigator.clipboard.writeText(url.href);
    node.textContent='Copied';mark('Market link copied.');
    setTimeout(()=>{if(node.isConnected) node.textContent='Copy link';},1500);
  } catch {
    const field=el('input');field.type='text';field.value=url.href;field.readOnly=true;
    field.setAttribute('aria-label','Shareable audit URL');
    node.replaceWith(field);field.focus();field.select();mark('Shareable URL selected.');
  }
}
$('refresh').addEventListener('click',()=>loadRegistry(true));
$('more').addEventListener('click',()=>{state.pageSize+=35;renderRegistry();});
search.addEventListener('input',()=>{state.pageSize=35;renderRegistry();});
search.addEventListener('keydown',event=>{if(event.key==='Enter' && publicKey.test(search.value.trim())) choose(search.value.trim(),'push');});
$('evidence-only').addEventListener('change',()=>{state.pageSize=35;renderRegistry();});
filter.addEventListener('change',()=>{state.pageSize=35;renderRegistry();});
window.addEventListener('popstate',()=>{const addr=getAddress() || state.markets[0]?.address;if(addr)choose(addr,'replace',true);});
const dialog=$('method');
document.querySelectorAll('[data-method]').forEach(button=>button.addEventListener('click',()=>dialog.showModal()));
$('close-method').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close();});
const initial=JSON.parse(document.getElementById('verified-cases')?.content.textContent || '[]');
const ownedAddress=document.getElementById('verified-cases')?.dataset.ownedMarket;
const selected=initial.find(r=>r.market.address===getAddress()) || (!getAddress() ? initial[0] : null);
if(initial.length) {
  state.markets=initial.map(r=>r.market); state.total=initial.length; state.featured=initial[0].market.address;
}
if(selected && new URL(location.href).searchParams.get('mode')!=='live') {
  state.selected=selected.market.address; setAddress(state.selected,'replace'); renderReport(selected);
}
renderRegistry();
loadRegistry(true);
