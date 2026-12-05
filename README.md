<img src="docs/media/banner.webp" width="100%" alt="XCapital Market Integrity — Don't trust the outcome. Verify it.">

# XCapital Market Integrity

**Don't trust the outcome. Verify it.**

A Solana prediction market records which side won. Market Integrity helps the operator answer the next question a trader will ask: *why did that side pay?* Open a pm-AMM market address, compare its recorded winner with the evidence and export the review. No wallet is required.

[Open the workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Watch the 52-second demo](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Watch the technical replay](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Inspect the payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle) · [Download the release](https://github.com/XCapital/XCapital-Market-Integrity/releases/latest)

## Two decisions an operator can make

| Question | On-chain result | What the reviewer can establish |
| --- | --- | --- |
| Did Bitcoin block 840,000 contain more than 3,000 transactions? | YES | Two indexers agree on the block and count. **3,050 > 3,000** supports YES. The signed redemption shows what the winning tokens paid. [Owned market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=XoUEPy1BbPF274K34qiQn4BcEPi4511XDq6NpJF8izg&mode=captured) |
| Was SOL at or above $72.30 on Coinbase at the specified UTC minute? | NO | The low was $72.23 and the high touched $72.30. The minute contains observations on both sides of the condition. Ask the authority which tick governed settlement. [Threshold-touch review](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured) |

The authority keeps settlement control. The operator gets a plain-text handoff and a JSON receipt tied to the same observation slot and SHA-256. A second reviewer can replay the archived account bytes and source evidence offline or request fresh observations.

![Public workbench showing the recorded YES and the two-source Bitcoin proof](docs/media/bitcoin-review.webp)

<details>
<summary>See the ambiguous Coinbase settlement</summary>

![Public workbench showing the recorded NO, the threshold touch and the request for the observation rule](docs/media/threshold-review.webp)

Both screenshots were taken from the public workbench in **saved evidence** mode. They retain the time of the displayed observation.

</details>

## Follow the signed payout

The demo operator funded one market with 50 test mUSDC, bought YES with 5 test mUSDC gross, resolved the market after expiry and redeemed 9.510989 YES for 9.510989 test mUSDC. One test wallet performed the demonstration using a known historical Bitcoin block. These transactions establish protocol execution. Community adoption and fee revenue require separate evidence.

| Signed action | Finalized slot | Devnet transaction |
| --- | ---: | --- |
| Create and seed liquidity | 529,156,732 | [Open 4bfKRf2…QFic7P](https://explorer.solana.com/tx/4bfKRf2Gzf6cFhPJ8461SqFuBS8s9ydqCpF3vn1GRzRWZj5FK3ZVsw6FBEHGoDfydngFFFfcbvnQTHA9PVQFic7P?cluster=devnet) |
| Buy YES | 529,156,744 | [Open 3dpvmo4…3B2BiF](https://explorer.solana.com/tx/3dpvmo4zBhmW49j9oNLDxTkxJ3N8Wdfd7Vx1smmNfajB6C2ZwzePTLYd6hsFwxMZogMLfNDANMwLrAh9Y43B2BiF?cluster=devnet) |
| Resolve YES | 529,158,256 | [Open 4vsXTjM…gdJwU7](https://explorer.solana.com/tx/4vsXTjMWrjynEmQakTd6kNPbCt4gsnNsu9RYGxj5KKEMEiDohkqARtMXfQyKQxVSCXqzffScuGZKbkCBvXgdJwU7?cluster=devnet) |
| Claim winnings | 529,158,265 | [Open 4ikAzh9…ceFH68](https://explorer.solana.com/tx/4ikAzh94y7Gm4RNW8VkR65Q7MaJ6Fpsr5qAQAeUhjPRCqMiZAje6C268dvK2qUWvsGE5qWnn6xXadhMPr4ceFH68?cluster=devnet) |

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

Install Node.js 24.5 or later, Git and npm. The release was tested on Node.js 24.22.3.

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

The public release includes a reproducible ZIP and SHA-256 checksums. Compare `dist/download/xcapital-market-integrity.zip` from the tagged checkout with the published ZIP. GitHub’s automatically generated archives use GitHub’s own packaging. [Release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json) · [CI runs](https://github.com/XCapital/XCapital-Market-Integrity/actions/workflows/verify.yml)

## Review materials

- [Competition description and field-ready answers](docs/APPLICATION.md)
- [Technical audit and verification commands](docs/AUDIT.md)
- [Protocol lifecycle and evidence](docs/LIFECYCLE.md)
- [English demo scripts](docs/DEMO.md) and [accessible video transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo)
- [Assessment against the judging criteria](docs/COMPETITION.md) and [research lineage](docs/LINEAGE.md)
- [Security policy](SECURITY.md), [MIT license](LICENSE) and [third-party notices](docs/THIRD-PARTY.md)
