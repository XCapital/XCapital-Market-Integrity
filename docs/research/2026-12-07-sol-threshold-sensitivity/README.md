# SOL threshold markets on Solana devnet

**7 December 2026.** A frozen directory of **7,964** binary devnet accounts contained **263** distinct markets with titles of the form `SOL > $<threshold> at HH:MM UTC`. These titles name a threshold and a time. They leave the trading venue and the price observation method unspecified. This note documents the on-chain sample and a method for comparing two possible interpretations. [Pinned directory](https://github.com/XCapital/XCapital-Market-Integrity/blob/42806315c646556d0afb5a43173c42a4e8e71ee6/src/directory-release.json)

## What the public records show

| At the 5 December snapshot | Count |
|---|---:|
| Binary market accounts in the directory | 7,964 |
| Distinct market addresses matching the title format | 263 |
| Distinct title strings among those addresses | 250 |
| Distinct UTC observation minutes among those addresses | 262 |
| Matching markets marked resolved | 260 |
| Matching markets still unresolved | 3 |

The directory was captured on 5 December at **09:46:24.230 UTC**, finalized slot **529702985**. Selection uses the complete, case-sensitive title. The UTC date comes from the scheduled trading expiry (`endTs`). Its hour and minute must match the title. The resulting dates span 2–5 December 2026. The 260 resolved accounts each refer to a distinct minute. [Selected accounts](cohort.csv) · [Count summary](summary.json)

Of the 260 resolved accounts, **256** have `endTs` exactly at the start of the named minute. Three expire one second later and one expires two seconds later. The minute close becomes observable after those deadlines. `endTs` marks scheduled expiry. The actual resolution time would require the corresponding signed transaction.

A separate public RPC check on 7 December found the **same resolution-authority key on all 263 accounts** across finalized slots **530528395**, **530528412** and **530528423**. The verifier checks account ownership, layout, address derivation, name and timestamps against the directory. A single key can control many markets. The number of operators, venues or XCapital users cannot be inferred from this series. [Authority evidence](authority-check/authority-result.json) · [Market account layout](https://github.com/XCapital/XCapital-Market-Integrity/blob/42806315c646556d0afb5a43173c42a4e8e71ee6/src/chain.js#L87)

## Comparing two possible price rules

Choose a venue and use minute candles you have permission to analyze. For a threshold `T`, the **high rule** gives YES when the highest trade during the named UTC minute exceeds `T`. The **close rule** gives YES when the last trade of that same minute exceeds `T`. Both comparisons use strict `>`, so equality gives NO. Each interval starts at the named minute and ends just before the next one.

In a **synthetic example** with a threshold of 100, a high of 102 and a close of 100, the high rule gives YES and the close rule gives NO. Prices from a chosen venue let a reviewer test how the wording could affect an answer. Establishing an incorrect payout would also require the governing rule and its source, together with the actual resolution. The on-chain counts measure market titles and account state. Pricing disagreements, avoided losses and demand for Settlement Guard require separate evidence.

## Reproduce the on-chain counts

From the repository root, run the following with Python 3.10 or later. The verifier checks file hashes, reproduces the selected accounts and counts, and verifies the archived authority responses without a network connection. [File hashes](SHA256SUMS)

```sh
cd docs/research/2026-12-07-sol-threshold-sensitivity
python3 -B replay.py
```

To compare the hypothetical rules locally, supply your own authorized candle CSV with the header `minute_utc,high,close`. Use `YYYY-MM-DDTHH:MM:00Z` for UTC timestamps. The command prints results for the data you provide. [Replay instructions](HOW-TO-REPLAY.md)

```sh
python3 -B replay.py --candles /path/to/authorized.csv
```

The directory’s SHA-256 is `6e18d86286645b0d34f4ed088071f35d0f4a3afee32f5c77506724a643ec9674`. The separate product demonstration uses a market created after the directory snapshot. [Historical v11.4.0 release](https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v11.4.0)
