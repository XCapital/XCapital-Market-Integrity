import {retryDelay} from './retry-after.js';
/**
 * A corroboration adapter for existing pm-AMM accounts that explicitly name
 * SOL, Coinbase, a dollar threshold, a UTC minute and a date. Coinbase is the
 * sole venue. Its Exchange and Advanced Trade APIs expose the same spot tape.
 * The record can corroborate an outcome; it cannot establish the market
 * creator's unstated settlement methodology.
 */
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pattern = /^Will SOL be >= \$(0|[1-9][0-9]{0,5})(\.[0-9]{2})? on Coinbase at ([01][0-9]|2[0-3]):([0-5][0-9]) UTC, ([1-9]|[12][0-9]|3[01]) ([A-Z][a-z]{2}) (20[0-9]{2})\?$/u;

export function parseCoinbaseRule(name) {
  if (typeof name !== 'string' || name.length > 64) return null;
  const match = pattern.exec(name);
  if (!match || match[0] !== name) return null;
  const [, whole, cents, hour, minute, day, month, year] = match;
  const monthIndex = months.indexOf(month);
  if (monthIndex === -1) return null;
  const time = new Date(Date.UTC(+year, monthIndex, +day, +hour, +minute));
  if (time.getUTCDate() !== +day) return null;
  const threshold = Number(whole + (cents ?? ''));
  if (!threshold) return null;
  return {
    kind: 'coinbase-minute-range', name, product: 'SOL-USD', threshold,
    timestamp: time.getTime() / 1000, minuteUTC: time.toISOString(),
    description: `Corroboration using Coinbase SOL-USD spot trades at ${time.toISOString()}. Compare the previous minute’s final trade and the entire named minute’s traded range against the inclusive $${whole}${cents ?? ''} threshold.`,
  };
}

export function exchangeCandlesUrl(timestamp, format='iso') {
  const utc = n => new Date(n*1000).toISOString();
  const base='https://api.exchange.coinbase.com/products/SOL-USD/candles?';
  if(format==='epoch') return `${base}start=${timestamp-60}&end=${timestamp+60}&granularity=60`;
  if(format==='milliseconds') return `${base}start=${utc(timestamp-60)}&end=${utc(timestamp+60)}&granularity=60`;
  const query=new URLSearchParams({start:utc(timestamp-60).replace('.000Z','Z'),end:utc(timestamp+60).replace('.000Z','Z'),granularity:'60'});
  return base+query;
}

function sourceConfigs(timestamp, exchangeFormat) {
  const range = `start=${timestamp - 60}&end=${timestamp + 60}`;
  return [
    { name: 'Coinbase Exchange', format: 'exchange',
      url: exchangeCandlesUrl(timestamp, exchangeFormat),
      documentation: 'https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles' },
    { name: 'Coinbase Advanced Trade', format: 'advanced',
      url: `https://api.coinbase.com/api/v3/brokerage/market/products/SOL-USD/candles?${range}&granularity=ONE_MINUTE`,
      documentation: 'https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles' },
  ];
}

function numeric(value) {
  if (typeof value === 'string' && !/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/u.test(value)) return NaN;
  if (typeof value !== 'string' && typeof value !== 'number') return NaN;
  return Number(value);
}

function normalizedCandle(rows, timestamp, format) {
  const matches = rows.filter(row => numeric(format === 'exchange' ? row?.[0] : row?.start) === timestamp);
  if (matches.length !== 1) throw new Error('Missing or duplicate minute candle');
  const row = matches[0];
  const fields = format === 'exchange'
    ? row.slice(1, 6)
    : [row.low, row.high, row.open, row.close, row.volume];
  const [low, high, open, close, volume] = fields.map(numeric);
  if (![low, high, open, close, volume].every(n => Number.isFinite(n) && n > 0)
     || low > Math.min(open, close) || high < Math.max(open, close)) {
    throw new Error('Invalid traded range or volume');
  }
  return { timestamp, low, high, open, close, volume };
}

async function observe(config, timestamp, fetchImpl, signal, candles) {
  const prior=await candles?.get(config.url);
  if(prior) return prior;
  const ttl=Date.now()/1000-timestamp>3600?3600:60;
  const source = {
    name: config.name, venue: 'Coinbase SOL-USD spot', links: {
      data: config.url, product: 'https://exchange.coinbase.com/trade/SOL-USD', documentation: config.documentation,
    }, detail: '', previous: null, candle: null, error: null,
  };
  try {
    if(candles?.paused?.(config.url))throw new Error('HTTP 429 (provider cooldown)');
    const read=()=>fetchImpl(config.url,{signal,headers:{Accept:'application/json','User-Agent':'XCapital-Market-Integrity/9.0 (+https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)'},
      cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':ttl,'400-599':0}}});
    let response=await read();
    for(let attempt=0;attempt<2 && [429,502,503,504].includes(response.status);attempt++){
      const after=response.headers.get('Retry-After');
      const waitMs=retryDelay(after) ?? 1000*(attempt+1);
      if(Number.isFinite(waitMs) && waitMs<=6000) {
        await response.body?.cancel();
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,waitMs)));
        signal.throwIfAborted();
        response=await read();
      }else break;
    }
    if (!response.ok) {
      if(response.status===429)candles?.pause?.(config.url,retryDelay(response.headers.get('Retry-After')) ?? 30000);
      let detail='';
      try {
        const body=await response.json();
        const message=body?.message ?? body?.error_response?.message;
        if(typeof message==='string' && /^[\w .,:/()'-]{1,140}$/.test(message)) detail=` (${message})`;
      } catch { /* Keep the status when the public service provides no JSON error. */ }
      throw new Error(`HTTP ${response.status}${detail}`);
    }
    const data = await response.json();
    const rows = config.format === 'exchange' ? data : data?.candles;
    if (!Array.isArray(rows)) throw new Error('Invalid candle response');
    source.previous = normalizedCandle(rows, timestamp - 60, config.format);
    source.candle = normalizedCandle(rows, timestamp, config.format);
    const range = `$${source.candle.low.toFixed(2)}–$${source.candle.high.toFixed(2)}`;
    source.detail = `SOL-USD spot traded ${range} in the named UTC minute; previous close $${source.previous.close.toFixed(2)}.`;
    const httpDate=Date.parse(response.headers.get('Date'));
    if(Number.isFinite(httpDate))source.responseDate=new Date(httpDate).toISOString();
    if(candles){
      source.responseDate??=new Date(Math.floor(Date.now()/1000)*1000).toISOString();
      await candles.put(config.url,source,ttl);
    }
  } catch (error) {
    source.error = error instanceof Error ? error.message : 'Coinbase request failed';
    source.detail = source.error;
  }
  return source;
}

// Serve only this fixed public venue and minute; callers cannot supply a URL.
export function readAdvancedMinute(timestamp,fetchImpl,candles){
  const advanced=sourceConfigs(timestamp,'iso').find(config=>config.format==='advanced');
  return observe(advanced,timestamp,fetchImpl,AbortSignal.timeout(18000),candles);
}

export async function auditCoinbaseRule(market, { fetchImpl = globalThis.fetch, signal, now = Date.now(), exchangeFormat = 'iso', candles } = {}) {
  const rule = parseCoinbaseRule(market?.name);
  const side = market?.winningSide;
  const yes = side === 1 || side === 'YES';
  const no = side === 2 || side === 'NO';
  let actual = null;
  if (market?.resolved === true && yes) actual = 'YES';
  if (market?.resolved === true && no) actual = 'NO';
  const report = { rule, actual, expected: null, sources: [] };
  function result(status, explanation) {
    return { ...report, status, explanation, checkedAt: new Date().toISOString() };
  }
  if (!rule) return result('unbound', 'The on-chain question has no supported Coinbase spot comparison.');
  const open = market.resolved === false && (side === 0 || side === null);
  if (!actual && !open) {
    return result('unavailable', 'The on-chain resolution fields are missing or inconsistent.');
  }
  if (now < (rule.timestamp + 60) * 1000) {
    return result('pending', 'The named UTC minute must finish before the venue can supply a complete candle.');
  }

  const timeout = AbortSignal.timeout(18000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  report.sources = await Promise.all(sourceConfigs(rule.timestamp, exchangeFormat).map(config => observe(config, rule.timestamp, fetchImpl, requestSignal, candles)));
  if (signal?.aborted) signal.throwIfAborted();

  const [first, second] = report.sources;
  if (report.sources.some(source => source.error)) {
    return result('unavailable', 'Both Coinbase APIs must supply valid, complete spot candles.');
  }
  const differentPrices = ['low', 'high', 'open', 'close'].some(field => first.candle[field] !== second.candle[field]);
  if (differentPrices || first.previous.close !== second.previous.close) {
    return result('source_conflict', 'The two Coinbase interfaces report different prices for the same SOL-USD observation.');
  }
  const low = Math.min(first.previous.close, first.candle.low);
  const high = Math.max(first.previous.close, first.candle.high);
  if (low >= rule.threshold) report.expected = 'YES';
  if (high < rule.threshold) report.expected = 'NO';
  if (!report.expected) return result('ambiguous', 'The observed prices include values on both sides of the inclusive threshold. A single tick could change the answer.');
  if (!actual) return result('unresolved', 'The trading range gives an unambiguous comparison. The Solana market has no recorded outcome.');
  if (actual === report.expected) return result('corroborated', 'The whole Coinbase SOL-USD spot range and the previous close support the recorded outcome. Both APIs report data from this one venue.');
  return result('contradicted', 'The whole Coinbase SOL-USD spot range and the previous close contradict the recorded outcome under this spot-trade interpretation.');
}
