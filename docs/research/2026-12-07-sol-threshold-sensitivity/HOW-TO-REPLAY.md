# Reproduce the on-chain cohort

From this directory, run the following command using Python 3.10 or later. It uses the standard library and reads local files without sending network requests or writing results.

```sh
python3 -B replay.py
```

A successful run verifies the evidence checksums, rebuilds `cohort.csv` from the frozen registry, checks `summary.json` and reproduces the later authority counts from the four public RPC responses in `authority-check/raw/`. The expected output is 263 matching accounts, 260 marked resolved at capture and one authority key across the later reads.

`directory-release.json` contains the on-chain names, addresses, market start and end times, and resolution flags as observed on 5 December. `authority-check/README.txt` documents the later RPC reads and the account layout. `protocol.txt` gives the selection rule and the interpretation of a hypothetical price comparison. `sources.json` records the public registry and RPC provenance. `SHA256SUMS` covers the evidence and verification tools. [Tagged registry](https://github.com/XCapital/XCapital-Market-Integrity/blob/42806315c646556d0afb5a43173c42a4e8e71ee6/src/directory-release.json)

## Use your own price observations

Supply a local CSV of minute observations you are authorized to use. It must use one chosen venue and the SOL-USD pair throughout. Keep the CSV outside this checksummed evidence directory. Keep the venue and provenance in your own records. Use these exact column names and order.

```csv
minute_utc,high,close
```

Each timestamp must have the form `YYYY-MM-DDTHH:MM:00Z`. Supply one row per UTC minute and positive decimal prices with `high >= close`. The program rejects duplicate timestamps and malformed prices.

```sh
python3 -B replay.py --candles /path/to/authorized.csv
```

The command prints the number of comparable and missing observations by market account, and the number for which `high > threshold` and `close > threshold` give different sides. It reports the full group and the resolved-at-snapshot subset. Multiple accounts may share an observation minute. A missing minute stays missing. The named minute can extend beyond trading expiry, and the title alone does not establish which observation a market operator intended.
