// Compare the two public Coinbase representations of the same SOL-USD executions.
// ID, price and size are exact. One API rounds some microsecond timestamps up.
const scale = 100000000n;
const endpoints = [
  'https://api.coinbase.com/api/v3/brokerage/market/products/SOL-USD/ticker?start=1796207680&end=1796207780&limit=1000',
  'https://api.exchange.coinbase.com/products/SOL-USD/trades?after=363876365&limit=150',
];

function decimal(text) {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(text);
  if (!match) throw new Error('Invalid trade amount');
  return BigInt(match[1]) * scale + BigInt((match[2] || '').padEnd(8, '0'));
}

function microseconds(time) {
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)\.(\d{1,6})Z$/.exec(time);
  if (!match) throw new Error('Invalid trade timestamp');
  const value = Date.parse(match[1] + 'Z') * 1000 + Number(match[2].padEnd(6, '0'));
  if (!Number.isSafeInteger(value)) throw new Error('Invalid trade timestamp');
  return value;
}

function readTrades(rows, advanced) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Missing archived trade rows');
  const trades = rows.map(row => {
    const id = Number(row.trade_id);
    const price = decimal(row.price);
    const size = decimal(row.size);
    if (!Number.isSafeInteger(id) || id < 1 || price <= 0n || size <= 0n ||
        (advanced && row.product_id !== 'SOL-USD')) throw new Error('Invalid trade identification');
    return {id, time: row.time, at: microseconds(row.time), price, size};
  }).sort((a, b) => a.id - b.id);
  for (let i = 1; i < trades.length; i++) {
    if (trades[i].id !== trades[i-1].id + 1 || trades[i].at < trades[i-1].at) {
      throw new Error('Trade IDs or timestamps do not form a continuous sequence');
    }
  }
  return trades;
}

function display(trade) {
  // SOL-USD quote tick size in this archive is one cent.
  if (trade.price % 1000000n !== 0n) throw new Error('Unexpected quote precision');
  const cents = trade.price / 1000000n;
  return {id: String(trade.id), time: trade.time, price: (cents / 100n) + '.' + String(cents % 100n).padStart(2, '0')};
}

export function replayTradeTape(bundle) {
  if (bundle.schemaVersion !== 'xcapital.coinbase-trade-tape.v1' ||
      bundle.venue !== 'Coinbase' || bundle.product !== 'SOL-USD' ||
      bundle.market !== '8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ' ||
      bundle.windowStart !== '2026-12-02T10:35:00.000Z' ||
      bundle.windowEnd !== '2026-12-02T10:36:00.000Z' ||
      bundle.recordedBlockTime !== '2026-12-02T10:35:41.000Z' || bundle.threshold !== '72.30' ||
      bundle.sources?.length !== endpoints.length ||
      !endpoints.every((url, i) => bundle.sources[i].url === url)) throw new Error('Unexpected trade-tape scope');
  const start = microseconds(bundle.windowStart);
  const end = microseconds(bundle.windowEnd);
  const resolution = microseconds(bundle.recordedBlockTime);
  const advanced = readTrades(bundle.sources[0].body.trades, true);
  const exchange = new Map(readTrades(bundle.sources[1].body, false).map(t => [t.id, t]));
  const minute = advanced.filter(t => t.at >= start && t.at < end);
  const previous = advanced.findLast(t => t.at < start);
  const next = advanced.find(t => t.at >= end);
  if (!previous || !minute.length || !next) throw new Error('The archived rows do not bracket the minute');
  for (const trade of [previous, ...minute, next]) {
    const other = exchange.get(trade.id);
    if (!other || other.price !== trade.price || other.size !== trade.size ||
        Math.abs(other.at - trade.at) > 1 || (other.at < start) !== (trade.at < start) ||
        (other.at < end) !== (trade.at < end) || (other.at < resolution) !== (trade.at < resolution)) {
      throw new Error('Coinbase interfaces disagree on a trade');
    }
  }
  const threshold = decimal(bundle.threshold);
  const touches = minute.filter(t => t.price >= threshold);
  const before = minute.findLast(t => t.at < resolution) || previous;
  return {count: minute.length, firstTouch: touches.length ? display(touches[0]) : null,
    lastTouch: touches.length ? display(touches.at(-1)) : null, previous: display(previous),
    last: display(minute.at(-1)), latestBeforeResolution: display(before), touches: touches.length};
}
