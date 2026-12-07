"""Verify the archived on-chain cohort and optionally compare reader-supplied candles."""

import argparse
import csv
import hashlib
import io
import json
import re
import runpy
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path


ROOT = Path(__file__).resolve().parent
REGISTRY_SHA = '6e18d86286645b0d34f4ed088071f35d0f4a3afee32f5c77506724a643ec9674'
TITLE = re.compile(r'SOL > \$([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?) at ([0-9]{2}):([0-9]{2}) UTC')
COLUMNS = ('address', 'title', 'threshold_usd', 'start_ts', 'end_ts', 'minute_utc', 'resolved_at_capture')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def verify_checksums():
    files = set()
    for line in (ROOT / 'SHA256SUMS').read_text(encoding='ascii').splitlines():
        expected, name = line.split('  ', 1)
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and name not in files, f'Invalid manifest path: {name}')
        require(sha256(path.read_bytes()) == expected, f'Checksum mismatch: {name}')
        files.add(name)
    expected_files = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*')
                      if p.is_file() and p.relative_to(ROOT).as_posix() not in {'SHA256SUMS', 'README.md'}
                      and '__pycache__' not in p.parts}
    require(files == expected_files, 'Evidence directory inventory and SHA256SUMS differ')


def build_cohort(registry):
    matches = {}
    for market in registry['markets']:
        match = TITLE.fullmatch(market['name'])
        if match is None:
            continue
        address = market['address']
        previous = matches.setdefault(address, market)
        require(previous == market, f'Conflicting records for {address}')
    rows = []
    for address, market in matches.items():
        threshold_text, hour, minute = TITLE.fullmatch(market['name']).groups()
        threshold = Decimal(threshold_text.replace(',', ''))
        end = datetime.fromtimestamp(market['endTs'], timezone.utc)
        require(threshold > 0 and (end.hour, end.minute) == (int(hour), int(minute)),
                f'Invalid threshold or title/end-time disagreement: {address}')
        rows.append(dict(address=address, title=market['name'], threshold_usd=str(threshold),
                         start_ts=market['startTs'], end_ts=market['endTs'],
                         minute_utc=end.strftime('%Y-%m-%dT%H:%M:00Z'), resolved_at_capture=market['resolved']))
    return sorted(rows, key=lambda row: row['address'])


def cohort_csv(rows):
    output = io.StringIO(newline='')
    writer = csv.DictWriter(output, fieldnames=COLUMNS, lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue().encode('utf-8')


def compare_inputs(rows, source):
    observations = {}
    reader = csv.DictReader(source)
    require(reader.fieldnames == ['minute_utc', 'high', 'close'], 'Expected CSV columns: minute_utc,high,close')
    for line, item in enumerate(reader, start=2):
        require(None not in item and None not in item.values(), f'Unexpected columns on line {line}')
        date = item['minute_utc']
        stamp = datetime.strptime(date, '%Y-%m-%dT%H:%M:00Z')
        require(date == stamp.strftime('%Y-%m-%dT%H:%M:00Z'), f'Invalid UTC minute on line {line}')
        high, close = Decimal(item['high']), Decimal(item['close'])
        require(high.is_finite() and close.is_finite() and high >= close > 0, f'Invalid prices on line {line}')
        require(date not in observations, f'Duplicate observation minute on line {line}')
        observations[date] = (high, close)
    def summarize(selected):
        compared = 0
        divergent = 0
        for row in selected:
            prices = observations.get(row['minute_utc'])
            if prices is None:
                continue
            high, close = prices
            threshold = Decimal(row['threshold_usd'])
            compared += 1
            divergent += (high > threshold) != (close > threshold)
        return {'accounts': len(selected), 'compared': compared, 'missing': len(selected) - compared,
                'different_sides': divergent}
    return {'reader_supplied_minutes': len(observations), 'all': summarize(rows),
            'resolved_at_snapshot': summarize([row for row in rows if row['resolved_at_capture']])}


def main(candles):
    verify_checksums()
    registry_path = ROOT / 'directory-release.json'
    data = registry_path.read_bytes()
    require(sha256(data) == REGISTRY_SHA, 'Unexpected registry')
    registry = json.loads(data)
    require(registry['total'] == len(registry['markets']) == 7964 and registry['slot'] == 529702985, 'Wrong snapshot')
    rows = build_cohort(registry)
    require(cohort_csv(rows) == (ROOT / 'cohort.csv').read_bytes(), 'cohort.csv differs')
    auth_root = ROOT / 'authority-check'
    authority = runpy.run_path(str(auth_root / 'verify_authority.py'))['verify'](registry_path, auth_root / 'raw')
    require(authority == json.loads((auth_root / 'authority-result.json').read_bytes()), 'Recorded authority summary differs')
    require(authority['records'] == len(rows), 'Authority cohort size differs')
    capture = datetime.fromisoformat(registry['observedAt'].replace('Z', '+00:00')).timestamp()
    resolved = sum(row['resolved_at_capture'] for row in rows)
    summary = {'registry_slot': registry['slot'], 'registry_observed_at_utc': registry['observedAt'],
               'binary_accounts_in_snapshot': registry['total'], 'matching_distinct_accounts': len(rows),
               'matching_distinct_titles': len({row['title'] for row in rows}), 'resolved_at_snapshot': resolved,
               'unresolved_at_snapshot': len(rows) - resolved,
               'accounts_with_named_minute_completed_at_snapshot': sum((r['end_ts'] // 60 + 1) * 60 <= capture for r in rows),
               'authority_read_slots_on_december_7': authority['authorityReadSlots'],
               'distinct_authority_keys_in_later_read': authority['uniqueAuthorityKeys']}
    require(summary == json.loads((ROOT / 'summary.json').read_bytes()), 'summary.json differs')
    require((len(rows), resolved, authority['uniqueAuthorityKeys']) == (263, 260, 1), 'Published on-chain totals differ')
    print('Verified offline: 263 matching accounts, 260 marked resolved at capture and one authority key across the later reads.')
    if candles is not None:
        with candles.open(encoding='utf-8-sig', newline='') as source:
            print(json.dumps(compare_inputs(rows, source), indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candles', type=Path, help='Optional local CSV of prices the reader is authorized to use')
    args = parser.parse_args()
    try:
        main(args.candles)
    except (OSError, ValueError, KeyError, InvalidOperation) as error:
        parser.exit(1, f'Verification failed: {error}\n')
