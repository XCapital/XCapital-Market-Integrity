# Release verification

A reviewer can reproduce the public source checkout and the four devnet receipts using read-only commands. Install Git, npm and Node.js 24.5 or later.

```sh
git clone https://xcapital-market-integrity.skyguyeth.chatgpt.site/source.git xcapital-market-integrity
cd xcapital-market-integrity
git fsck --full --strict
npm ci
npm test
npm audit --audit-level=low
npm run build
sha256sum dist/download/xcapital-market-integrity.zip
for receipt in public/evidence/report-*.json; do npm run verify -- "$receipt" || exit 1; done
npm run verify:lifecycle -- --live
```

Compare the ZIP hash and checkout commit with the [release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json). The supplied archive has one neutral public Git snapshot. The build rejects unapproved binaries, symlinks, credential-shaped material and keypair arrays. Both captioned videos, the interface screenshots, the banner and the icon are individually hash-pinned. Private development files, hosting configuration and signer state are outside the public release.

## Contest release and history

The GitHub repository preserves all 15 development revisions leading to the verified version 10 workbench. A separate export removed the deployment-only manifest from every revision. Each remaining historical file, commit message, author and date was compared with the development lineage. Removing that file changes Git object IDs. The original checkout was kept intact.

GitHub Actions runs the unit suite, build, offline receipt replay, signed lifecycle verification and a two-build ZIP comparison. The production smoke command below separately requires real external sources. No signing or transaction replay is part of CI. [GitHub Actions](https://github.com/XCapital/XCapital-Market-Integrity/actions/workflows/verify.yml)

## Version 11.3.0 evidence

The build verifies four separately labeled packets and includes their SHA-256 digests in the release manifest. The fourth case is the December 6 prospective Coinbase market on public Solana devnet, with five finalized transactions and a 9.510799 test mUSDC claim. CI verifies its signatures and replays its decisions offline. A separate live replay compared finalized transaction metadata and snapshot bank times with public devnet. [Public proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Live-verification commands](OPERATIONS.md#replay-the-public-solana-devnet-coinbase-settlement)

## Version 11.2.0 evidence

The source ZIP and release manifest cover the files served with the Worker. Each verified packet in the manifest has its own environment label and SHA-256 digest. The build replays the original December 5 LiteSVM settlement against its advance commitment, verifies the separate Bitcoin devnet payout and checks the December 2 devnet position against its signed transaction bytes and archived RPC metadata. Run `npm run verify:position -- --live` for a new check of the public network’s genesis and five finalized transaction records.

Version 11.1.0 remains reproducible from its December 5 GitHub source. Its synthetic public snapshot is `c18a60df5604b12cb7cec10226e5bbc4bc3c52e3`. Its 2,246,910-byte source ZIP has SHA-256 `8be7bf04c0d66293375309eef3037547ff013c713307ef4a3ebbeef5c253a0e2`. [Version 11.1.0 source](https://github.com/XCapital/XCapital-Market-Integrity/tree/720b467c9abc54a2deeac63e172f93323cfed231)

## Version 10.1.1 release materials

The release checkout passed 96 automated tests. The dependency audit reported zero known advisories. The application brief follows the official public submission interface and supplies distinct pitch and technical video links. The technical recording presents four pieces of real verifier output, including rejection of an edited disposable copy. The packaging workflow compares the deployed source ZIP with a CI build from its tag before attaching the public files. [Release verification](https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.1)

## Version 10.1.0 release checks

The release checkout passed 95 automated tests. The dependency audit reported zero known advisories. A fresh Worker process completed strict live enumeration and both Coinbase reviews, checked the Bitcoin evidence, and reproduced the signed payout. Regression tests cover two temporary failures alongside a permanently unavailable RPC provider and a twelve-second Retry-After within the eighteen-second request budget. The deployment-specific checks and source hashes accompany the [GitHub release](https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.0).

## Version 10 release checks

The clean release checkout passed 93 automated tests. The dependency audit reported zero known advisories. Browser testing covered the two counts, linked Bitcoin proof, two real exports, native media controls, seeking, English captions and the transcript at a mobile viewport. The downloadable video contains H.264 video and AAC narration. The local Worker live test verified the complete directory, both price outcomes and the owned-market payout.

## Inherited verification baseline

The preceding 9.2.1 checkout passed 84 automated tests. The dependency audit reported zero known advisories. Offline replay reproduced all four exported market reports. Read-only devnet replay matched the four previously recorded transactions, the Bitcoin evidence and the redemption of 9.510989 test mUSDC. These results cover the tested version and the observations at test time.

## Public service checks

```sh
base=https://xcapital-market-integrity.skyguyeth.chatgpt.site
npm run smoke -- "$base"
npm run smoke:workbench -- "$base"
npm run smoke:coinbase -- "$base"
```

The first command requires the public server to enumerate a recent, complete finalized directory. The second requires a live directory through the workbench and verifies the actual published browser module. Each verifies the account verdicts, the four signed lifecycle steps and the payout. The Coinbase check separately requires recent live account reads and both named venue interfaces.

## Trust boundaries and availability

- The HTTP application reads public accounts and source records. No signing key, wallet connection, arbitrary RPC relay, transaction submission or writable end-user route is part of the deployed app. The separate historical lifecycle tool requires explicit local operator setup.
- Chain identity and derived account relationships are verified. Finality, historical balances and inner instructions rely on the serving RPC. A digest detects edits to a receipt. A reviewer can independently read the sources to check its origin.
- External HTTP targets are fixed by the adapters. Market and source text is inserted as text. A same-origin content security policy limits scripts, frames and connections. The review-note download accepts HTTPS links from the five cited evidence hosts and removes control characters from human-readable source text.
- Shared RPCs can deny or throttle server egress. The server honors provider cooldowns and tries a configured endpoint first. The browser has an independent read path. When both paths fail, a featured capture still carries its original mode, timestamp and slot. The strict server can reuse a previously verified full directory only inside its original two-minute window. A deferred refresh retains its timestamp and is labeled. Outside that window a complete RPC outage produces HTTP 503.
- To provision a server RPC, store a devnet URL as the production secret `SOLANA_DEVNET_RPC_URL`, with permission for `getGenesisHash`, finalized `getProgramAccounts` and `getMultipleAccounts`. Apply the runtime configuration and run the **first** public smoke command again. The URL is never required in the browser or a review note. The public Solana and Uniblock devnet endpoints can enumerate the full directory without an application key.
