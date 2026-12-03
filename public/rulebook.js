const find=id=>document.getElementById(id);
const name=()=>`XCI1:BTC:${find('height').value}:TXS>${find('threshold').value}`;
let revision=0;
function update(){revision++;find('rule').textContent=name();find('command').textContent=`bitcoin-cli getblockstats ${find('height').value} '["txs"]'`;find('sources').replaceChildren();find('status').textContent='Run the check to read the current source evidence.';find('run').disabled=false;}
find('rule-form').addEventListener('input',update);update();
find('rule-form').addEventListener('submit',async e=>{
  e.preventDefault();const run=++revision;find('run').disabled=true;find('sources').replaceChildren();find('status').textContent='Reading both Bitcoin explorers…';
  try {
    const res=await fetch('/api/rule?'+new URLSearchParams({name:name()}));const result=await res.json();if(run!==revision)return;
    if(!res.ok)throw new Error(result.error);
    find('status').textContent=result.expected ? `Rule outcome ${result.expected}. Both explorers agree. Checked ${result.checkedAt}.` : result.explanation;
    for(const source of result.sources){const li=document.createElement('li'),a=document.createElement('a');a.textContent=source.name;a.href=source.links.data ?? source.links.height;a.target='_blank';a.rel='noopener noreferrer';li.append(a,document.createTextNode(' · '+(source.error ?? (source.hash ? `${source.txCount} transactions · ${source.confirmations} confirmations · ${source.hash}` : 'Target block pending'))));find('sources').append(li);}
  }catch(error){if(run===revision)find('status').textContent=error.message ?? 'Evidence unavailable.';}finally{if(run===revision)find('run').disabled=false;}
});
