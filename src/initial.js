// The public page can display a dated, verified case while refreshing the chain.
export function embedCases(html, captures) {
  const cases=Object.values(captures).filter(r=>r.mode==='captured' && r.market.reference)
    .sort((a,b)=>Number(b.verdict.status==='corroborated')-Number(a.verdict.status==='corroborated'));
  const json=JSON.stringify(cases).replaceAll('<','\\u003c').replaceAll('&','\\u0026');
  return html.replace('<!--verified-cases-->',()=>`<template id="verified-cases">${json}</template>`);
}
