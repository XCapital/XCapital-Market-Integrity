<a href="https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle"><img src="docs/media/banner.webp" width="100%" alt="XCapital Market Integrity. Don't trust the outcome. Verify it. A signed Solana devnet redemption paid 9.510989 test mUSDC at slot 529,158,265."></a>

# Settlement reviews for Solana prediction markets

A trader asks, “Why did NO pay when SOL touched $72.30?” **XCapital Market Integrity** gives a market operator the recorded winner, the rule and the evidence needed to answer. The operator can send a plain-text review and a matching JSON receipt that another reviewer can replay. No wallet required.

[Review the $72.30 case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection) · [Watch the 52-second pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Watch the technical replay](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical)

| Open a saved case | What the evidence says | Operator decision |
| --- | --- | --- |
| [Coinbase SOL/USD at $72.30](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection) | The market recorded NO. The minute low was **$72.23**, and the high touched the inclusive **$72.30** threshold. | Compare two hypothetical observation rules: minute high **$72.30 ≥ $72.30 → YES**; minute close **$72.24 < $72.30 → NO**. Ask which tick governed settlement. The original verdict remains ambiguous. |
| [Bitcoin block 840,000](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg&mode=captured#inspection) | Two indexers counted **3,050 transactions**. The rule required **more than 3,000**. The market recorded YES. | Explain the payout. Follow the signed claim for **9.510989 test mUSDC**. |

The Coinbase comparison uses the same completed minute from both Coinbase interfaces (one venue). Solana recorded NO in a block at 10:35:41 UTC, 19 seconds before the minute ended. The candle does not identify the time of its high. These hypothetical rules do not establish which observation the authority used.

Pass the downloaded JSON to a second reviewer. In the [browser verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify), they can replay the archived account bytes and observations on their own device. The $72.30 example also shows why changing the recorded outcome and calculating a new checksum still fails replay.

Both links open dated evidence. The workbench also supports fresh reads. Each exported note and receipt share a finalized slot and SHA-256 digest.

![Public workbench showing the recorded YES and the two-source Bitcoin proof](docs/media/bitcoin-review.webp)

<details>
<summary>See the ambiguous Coinbase settlement</summary>

![Public workbench showing the recorded NO, the threshold touch and the request for the observation rule](docs/media/threshold-review.webp)

These screenshots show the v10.1.2 workbench in **saved evidence** mode. The current workbench adds a comparison of hypothetical observation rules to the ambiguous case; the original receipts and their observation times are unchanged.

</details>

## Follow the signed payout

The demo operator funded one market with 50 test mUSDC, bought YES with 5 test mUSDC gross, resolved the market after expiry and redeemed 9.510989 YES for 9.510989 test mUSDC. One test wallet performed the demonstration using a known historical Bitcoin block. These transactions establish protocol execution. Community adoption and fee revenue require separate evidence.

| Signed action | Finalized slot | Devnet transaction |
| --- | ---: | --- |
| Create and seed liquidity | 529,156,732 | [Open 4bfKRf2…QFic7P](https://explorer.solana.com/tx/4bfKRf2Gzf6cFhPJ8461SqFuBS8s9ydqCpF3vn1GRzRWZj5FK3ZVsw6FBEHGoDfydngFFFfcbvnQTHA9PVQFic7P?cluster=devnet) |
| Buy YES | 529,156,744 | [Open 3dpvmo4…3B2BiF](https://explorer.solana.com/tx/3dpvmo4zBhmW49j9oNLDxTkxJ3N8Wdfd7Vx1smmNfajB6C2ZwzePTLYd6hsFwxMZogMLfNDANMwLrAh9Y43B2BiF?cluster=devnet) |
| Resolve YES | 529,158,256 | [Open 4vsXTjM…gdJwU7](https://explorer.solana.com/tx/4vsXTjMWrjynEmQakTd6kNPbCt4gsnNsu9RYGxj5KKEMEiDohkqARtMXfQyKQxVSCXqzffScuGZKbkCBvXgdJwU7?cluster=devnet) |
| Claim winnings | 529,158,265 | [Open 4ikAzh9…ceFH68](https://explorer.solana.com/tx/4ikAzh94y7Gm4RNW8VkR65Q7MaJ6Fpsr5qAQAeUhjPRCqMiZAje6C268dvK2qUWvsGE5qWnn6xXadhMPr4ceFH68?cluster=devnet) |

## Who would use it

The first prospective user is the operator handling payout questions for a prediction-market venue. Today that reviewer can inspect protocol transactions in an explorer and prices or block data at the source. Market Integrity connects those records to the exact market and produces a handoff the next reviewer can verify. A pilot could use existing settlement tickets to measure time to a reproducible answer and identify rules that repeatedly need clarification. External adoption and revenue have yet to be demonstrated.

## How verification works

```mermaid
flowchart LR
    W["Wallet-free workbench"] --> A["Read-only audit"]
    S["Solana devnet: pm-AMM market, vault, YES and NO mints"] --> A
    B["Bitcoin block records"] --> R["Rule comparison"]
    C["Coinbase spot candles"] --> R
    A --> R
    R --> N["Operator note and JSON receipt"]
    N --> V["Independent offline or live replay"]
```

The account reader checks the devnet genesis, program owner, account layout, derived addresses, token authorities and resolution fields. The directory counts every discovered binary market separately from those matching a supported rule. Each live review displays the slot and time. A saved receipt keeps its original observation. The strict directory endpoint returns an error when it cannot supply a full read within its two-minute freshness window. [Architecture and operating details](docs/OPERATIONS.md)

## Run it locally

Install Node.js 24.5 or later, Git and npm. The release was tested on Node.js 24.22.3. Clone the current public source to reproduce the current site. The immutable v10.1.2 release is also available for reproducing the preceding presentation.

```sh
git clone https://github.com/XCapital/XCapital-Market-Integrity.git
cd XCapital-Market-Integrity
npm ci
npm test
npm run build
npm start
```

Open `http://localhost:3000`. Verify the original four signed transactions and replay the disputed price observation with these read-only commands.

```sh
npm run verify:lifecycle
npm run verify -- public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json
npm run verify:lifecycle -- --live
npm run smoke -- https://xcapital-market-integrity.skyguyeth.chatgpt.site
```

The current public site exposes a reproducible source ZIP and SHA-256 manifest. Compare `dist/download/xcapital-market-integrity.zip` from the corresponding public source with the site ZIP. The manifest also identifies its synthetic source snapshot. GitHub’s automatically generated archives use GitHub’s own packaging. [Release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json) · [CI runs](https://github.com/XCapital/XCapital-Market-Integrity/actions/workflows/verify.yml)

The preceding [v10.1.2](https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.2) and v10.1.1 releases retain their own source ZIPs, Git bundles and checksums. [Reproduce v10.1.1](https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.1)

## Review materials

- [Competition description and field-ready answers](docs/APPLICATION.md)
- [Technical audit and verification commands](docs/AUDIT.md)
- [Protocol lifecycle and evidence](docs/LIFECYCLE.md)
- [English demo scripts](docs/DEMO.md) and [accessible video transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo)
- [Assessment against the judging criteria](docs/COMPETITION.md) and [research lineage](docs/LINEAGE.md)
- [Security policy](SECURITY.md), [MIT license](LICENSE) and [third-party notices](docs/THIRD-PARTY.md)
