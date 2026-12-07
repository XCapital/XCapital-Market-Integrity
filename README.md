# XCapital Market Integrity · Settlement Guard

Settlement Guard checks a prediction-market winner before the operator signs. **HOLD** explains which evidence is missing or which side conflicts with the market rule. **READY** supplies an unsigned PREDICT pm-AMM resolution instruction for the market authority.

**Studio Edition v11.4.0 · 6 December 2026** · [Watch the 54-second pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Watch the 82-second technical film](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Replay the signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof)

Of 7,964 binary Solana devnet accounts in the 5 December snapshot, 263 used the same SOL threshold title format and 260 of those were marked resolved. The titles name a threshold and time but leave the price venue and observation method open. On 7 December, all 263 accounts shared one resolution authority key. The post-release supplement shows how to verify the counts and compare minute highs and closes locally using price data you have permission to use. [7 December research supplement on GitHub](https://github.com/XCapital/XCapital-Market-Integrity/blob/main/docs/research/2026-12-07-sol-threshold-sensitivity/README.md)

[![A winning Solana devnet position redeemed 9.510799 test mUSDC. Its signed rule required a close of at least $61.43. Coinbase closed at $61.85 and the operator signed YES.](docs/media/settlement-proof.svg)](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof)

**Replay the public proof without a wallet.** Open the verified payout, select **Try a changed proposal**, then **Replay the recorded settlement**. Changing the winner from YES to NO produces `SIDE_MISMATCH`. Restoring the original verifies the signed payout again. [Open the proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Inspect the finalized claim](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

## What the public run proves

On **6 December 2026**, one test wallet created a market on public Solana devnet and bought both sides. At **15:22:53 UTC**, the signed creation set the rule for the upcoming **15:28 UTC** Coinbase SOL-USD minute. A close at or above **$61.43** would resolve YES. [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Original proof packet](public/evidence/xci2-public-lifecycle.json)

| Operator proposal | Available evidence | Guard response |
| --- | --- | --- |
| YES before close | At 15:22:54 UTC, the 15:28 observation minute had yet to begin. | **HOLD** · No instruction |
| NO after close | Two Coinbase interfaces reported a **$61.85** close on the same venue. | **HOLD** · Proposed side conflicts with the rule |
| YES after close | **$61.85 ≥ $61.43** | **READY** · Unsigned YES instruction |

The operator signed the matching instruction. Five finalized transactions cover market creation and funding, a purchase on each side, resolution and claim. The claim moved **9.510799 test mUSDC** from the market vault to the wallet. This is a one-wallet demonstration. Independent operator use and commercial revenue remain unmeasured. [Verify the five transactions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Scope and verification method](docs/OPERATIONS.md#replay-the-public-solana-devnet-coinbase-settlement)

<details>
<summary>View the restored result in the proof viewer</summary>

The viewer returns to **Signed payout verified** after the original proposal is restored. The screen identifies the closing price, signed outcome and redemption transaction.

[![The Studio Edition proof viewer after restoring the original. It confirms the signed YES payout and shows the buttons to change or replay the proposal.](docs/media/settlement-replay.webp)](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof)

</details>

### Why a closing rule matters

An earlier devnet market on **2 December 2026** asked whether SOL would be at least **$72.30**. The question left the observation method unspecified. Eight archived Coinbase trades touched $72.30. The minute closed at **$72.24**. The operator recorded NO at approximately **10:35:41 UTC**. A later redemption burned the remaining **4.627804 YES** for **zero test mUSDC**. Those records establish the timing, prices and payout. The authority’s intended observation remains unknown. [Inspect the original position](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position) · [Archived trade tape](public/evidence/settlement-guard-tape.json) · [Finalized redemption](https://explorer.solana.com/tx/4Yn6EFWf96AJtxeaS2d7PwAS6GGHLTeCbLePJ2XubVjnnAmbvxrPmfg848tGVTa31B163DR8TDFSNJWQwQzhTmbo?cluster=devnet)

The unsigned rehearsal applies a proposed closing rule to that historical minute. Try an early proposal, the wrong side, the matching side or an inclusive threshold equal to the close. [Early](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early) · [Wrong side](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=wrong-side) · [Ready](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready) · [Equality](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=equality)

## Run and verify locally

Use Node.js 24.5 or later, Git and npm. From the project root, run the following commands, then open `http://localhost:3000`. The home page links to both films and the interactive verifier.

```sh
npm ci
npm start
```

With dependencies installed, replay the signed packet from disk. Add `--live` to compare the archived transaction records with fresh finalized Solana RPC reads. The original Coinbase responses and historical account bytes come from the capture. [Verifier implementation](scripts/verify-public-xci2.mjs) · [Operations guide](docs/OPERATIONS.md)

```sh
npm run verify:public -- public/evidence/xci2-public-lifecycle.json
npm run verify:public -- public/evidence/xci2-public-lifecycle.json --live
npm test
npm run build
```

For an operator integration, provide the market address, authority’s public key, proposed side and expected rule. Exit code `0` returns READY and an unsigned instruction. Code `2` returns HOLD with a reason. Code `1` reports invalid arguments. [Guard CLI](scripts/guard.mjs) · [Integration guide](docs/OPERATIONS.md#check-a-proposal-before-signing) · [PREDICT protocol](https://predict-pm-amm.dev/)

```sh
node --use-env-proxy scripts/guard.mjs check "$MARKET_ADDRESS" "$AUTHORITY_PUBLIC_KEY" "$PROPOSED_SIDE" "$EXPECTED_RULE"
```

## Studio Edition and evidence provenance

Studio Edition v11.4.0 adds two narrated films, English captions and transcripts, a guided home page and a visual walkthrough of the settled market. The signed market record and verifier come from v11.3.0 at commit `7b9f6c49`. The v11.4.0 source ZIP contains the 6 December release. [Edition notes](docs/STUDIO-EDITION.md) · [Evidence baseline](https://github.com/XCapital/XCapital-Market-Integrity/commit/7b9f6c49b1606f5da006b87745ff88e972559573) · [Current release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json) · [Media credits](docs/THIRD-PARTY.md#studio-edition-media)

## Evidence and project history

| Record | What to inspect |
| --- | --- |
| **Earlier Coinbase experiment in LiteSVM** | A timestamped rule commitment, six locally executed signed transactions and **10.086819 locally issued test tokens** redeemed. [Original commitment](docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [GitHub workflow timestamp](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954) · [Replay](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) |
| **Bitcoin block-count demonstration** | A separate public devnet market used Bitcoin block 840,000’s **3,050 transactions**. The result was known at creation. [Signed transaction timeline](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle) · [Protocol and accounts](docs/LIFECYCLE.md) |
| **Technical and source review** | [Architecture and operating details](docs/OPERATIONS.md#architecture-and-evidence-boundaries) · [Technical audit](docs/AUDIT.md) · [Devnet receipts](docs/DEVNET-RECEIPTS.md) · [CI workflow](.github/workflows/verify.yml) |
| **Hackathon and research provenance** | [6 December submission copy](docs/APPLICATION.md) · [Judging criteria](docs/COMPETITION.md) · [Research lineage](docs/LINEAGE.md) · [Third-party notices](docs/THIRD-PARTY.md) |

[Security policy](SECURITY.md) · [MIT license](LICENSE)
