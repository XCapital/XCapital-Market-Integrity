"""Offline replay of a later authority observation for a frozen pm-AMM title cohort."""

import argparse
import base64
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
TITLE = re.compile(r'SOL > \$(?:0|[1-9][0-9]*)(?:\.[0-9]+)? at (?:[01][0-9]|2[0-3]):[0-5][0-9] UTC')
GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
PROGRAM = 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y'
FROZEN = '6e18d86286645b0d34f4ed088071f35d0f4a3afee32f5c77506724a643ec9674'
RAW_HASHES = {
    'getGenesisHash.json': '9d0f36530a5526131672857c8ff1d2b6dbcbab3e18f347161fc36b2c3a0825c3',
    'getMultipleAccounts-000.json': '18e51add73c88619fc50d0cc76695f8845e865fe3dcbfc9043d701dee579b7ce',
    'getMultipleAccounts-090.json': '0df478e7bf66cc39a1f1f112bd6cf9e9345a80a3bccdc8f11d08169199ed3a82',
    'getMultipleAccounts-180.json': '0264b59784b16548098141ddddef911be860b15ed26f76b9478b3b50b545409a',
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path, expected):
    contents = path.read_bytes()
    require(hashlib.sha256(contents).hexdigest() == expected, f'Hash mismatch for {path.name}')
    return json.loads(contents)


def b58decode(value):
    result = 0
    for char in value:
        result = result * 58 + ALPHABET.index(char)
    leading = len(value) - len(value.lstrip('1'))
    return bytes(leading) + result.to_bytes((result.bit_length() + 7) // 8, 'big')


def b58encode(raw):
    number = int.from_bytes(raw, 'big')
    suffix = ''
    while number:
        number, residue = divmod(number, 58)
        suffix = ALPHABET[residue] + suffix
    return '1' * (len(raw) - len(raw.lstrip(b'\x00'))) + suffix


def checked_result(directory, filename):
    reply = read_json(directory / filename, RAW_HASHES[filename])
    require(reply.get('jsonrpc') == '2.0' and reply.get('id') == 1 and 'result' in reply,
            f'Invalid JSON-RPC response in {filename}')
    return reply['result']


def verify(registry, raw_dir):
    frozen = read_json(registry, FROZEN)
    require(checked_result(raw_dir, 'getGenesisHash.json') == GENESIS == frozen['genesisHash'], 'Wrong cluster')
    require(frozen['programId'] == PROGRAM and frozen['total'] == len(frozen['markets']), 'Wrong registry')
    rows = sorted((row for row in frozen['markets'] if TITLE.fullmatch(row['name'])), key=lambda row: row['address'])
    require(len(rows) == len({row['address'] for row in rows}) == 263, 'Unexpected cohort')
    discriminator = hashlib.sha256(b'account:Market').digest()[:8]
    authorities = Counter()
    slots = []
    for first in range(0, len(rows), 90):
        chunk = rows[first:first + 90]
        result = checked_result(raw_dir, f'getMultipleAccounts-{first:03d}.json')
        require(result['context']['slot'] >= frozen['slot'], 'Response predates frozen registry')
        slots.append(result['context']['slot'])
        for row, account in zip(chunk, result['value'], strict=True):
            address = row['address']
            require(account and account['owner'] == PROGRAM and account['data'][1] == 'base64', f'Owner or encoding mismatch for {address}')
            data = base64.b64decode(account['data'][0], validate=True)
            require(len(data) == 443 and data[:8] == discriminator, f'Invalid Market record for {address}')
            # pm-AMM market PDA seeds are b'market', little-endian market ID, and the stored bump.
            seeds = b'market' + data[40:48] + data[314:315] + b58decode(PROGRAM) + b'ProgramDerivedAddress'
            require(b58encode(hashlib.sha256(seeds).digest()) == address, f'Address mismatch for {address}')
            require(data[315:379].rstrip(b'\x00').decode('utf-8') == row['name'], f'Name changed at {address}')
            require(int.from_bytes(data[176:184], 'little', signed=True) == row['startTs'], f'Start changed at {address}')
            require(int.from_bytes(data[184:192], 'little', signed=True) == row['endTs'], f'End changed at {address}')
            authorities[b58encode(data[8:40])] += 1
    return {'registrySlot': frozen['slot'], 'authorityReadSlots': slots, 'records': len(rows),
            'authorityPublicKeys': dict(authorities), 'uniqueAuthorityKeys': len(authorities)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('registry', type=Path, help='Tagged src/directory-release.json')
    parser.add_argument('--raw-dir', type=Path, default=ROOT / 'raw')
    args = parser.parse_args()
    print(json.dumps(verify(args.registry, args.raw_dir), indent=2))
