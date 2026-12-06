# XCapital Market Integrity v11.4.0 · Studio Edition

A market operator has to decide whether to sign a proposed winner. This edition follows one decision from a rule signed before the price window to a finalized transfer of **9.510799 test mUSDC**. The operator’s single test wallet funded the public Solana devnet market and bought both sides. [Replay the public proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof)

## Watch the release

- **Product pitch · 54 seconds.** See why a threshold touch and a closing price gave different readings on December 2. Follow the separately predeclared December 6 closing rule, then change the winner in a copy of the signed record. [Watch the pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo)
- **Technical walkthrough · 82 seconds.** Inspect the five signed transactions, the unsigned instruction produced by READY, the vault debit and wallet credit, an offline replay and a fresh finalized-chain comparison. [Watch the technical film](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical)
- **Guided website and repository.** The home page links directly to the verifier, both narrated films and their English transcripts. The repository includes both MP4s, selectable English captions and an operating guide. [Open the site](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Files and demonstration guide](DEMO.md) · [Media credits](THIRD-PARTY.md#studio-edition-media)

## Evidence baseline

The December 6 evidence packet and verifier originate in v11.3.0 at `7b9f6c49b1606f5da006b87745ff88e972559573`. The signed creation fixed a $61.43 threshold for the closing price of the 15:28 UTC Coinbase minute. The two Coinbase interfaces both reported $61.85. The five devnet transactions cover creation, two purchases, resolution and claim. The verifier can re-read the finalized transactions. It replays the historical price observations from the archived provider responses. [Baseline commit](https://github.com/XCapital/XCapital-Market-Integrity/commit/7b9f6c49b1606f5da006b87745ff88e972559573) · [Proof packet](../public/evidence/xci2-public-lifecycle.json) · [Verification commands](OPERATIONS.md#replay-the-public-solana-devnet-coinbase-settlement) · [Source and manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
