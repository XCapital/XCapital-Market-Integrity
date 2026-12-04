export function retryDelay(value,now=Date.now()){
  if(value==null || value.trim()==='')return null;
  const seconds=/^\d+$/.test(value)?Number(value):null;
  const delay=seconds===null?Date.parse(value)-now:seconds*1000;
  return Number.isFinite(delay)?Math.max(0,delay):null;
}
