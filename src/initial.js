import {OWNED_MARKET} from './review-case.js';
// The public page can display a dated, verified case while refreshing the chain.
export function embedCases(html, captures) {
  const cases=Object.values(captures).filter(r=>r.mode==='captured');
  const rank=r=>r.market.address===OWNED_MARKET?0:r.verdict.status==='corroborated'?1:r.market.reference?2:3;
  cases.sort((a,b)=>rank(a)-rank(b));
  const json=JSON.stringify(cases).replaceAll('<','\\u003c').replaceAll('&','\\u0026');
  return html.replace('<!--verified-cases-->',()=>`<template id="verified-cases" data-owned-market="${OWNED_MARKET}">${json}</template>`);
}
