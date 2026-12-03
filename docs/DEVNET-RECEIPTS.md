# Devnet settlement receipts

XCapital inspected two existing, independently operated pm-AMM markets on Solana devnet. Both recorded NO. Their settlement transactions are public third-party activity. XCapital’s work is the independent audit of those executions, their backing accounts and the venue evidence.

| Coinbase SOL-USD question, December 2, 2026 (UTC) | Finalized resolution | Independent market-data check |
| --- | --- | --- |
| At least $100 at 10:47 | NO at slot 528639416. [Account](https://explorer.solana.com/address/EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw?cluster=devnet) · [Transaction](https://explorer.solana.com/tx/CeQ5hr2QH5DYaBHnt8MhBEpdNdLfs1sBDhtkUz3K3eKvmB8hQgMmnwLmdVHNiqCLQTk4Ke5U9EttejCspyCWepu?cluster=devnet) | Every reported trade in that minute fell between $72.20 and $72.23. The high supports NO. [Coinbase candle](https://api.exchange.coinbase.com/products/SOL-USD/candles?start=2026-12-02T10:47:00Z&end=2026-12-02T10:48:00Z&granularity=60) |
| At least $72.30 at 10:35 | NO at slot 528636438. [Account](https://explorer.solana.com/address/8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ?cluster=devnet) · [Transaction](https://explorer.solana.com/tx/67QqAKGEuEpdvSEky2zgbDm6kokoPsHyCEdL9W8fWQ37B3eHBSujoxR9um2nh7a2ntd9fU6BhcS26HDjiQU3F6Di?cluster=devnet) | The minute ranged from $72.23 to $72.30. The inclusive threshold was touched. The wording gives no observation second, so the minute cannot certify the recorded NO. [Coinbase candle](https://api.exchange.coinbase.com/products/SOL-USD/candles?start=2026-12-02T10:35:00Z&end=2026-12-02T10:36:00Z&granularity=60) |

## Reproduce the chain evidence

From the repository root with its dependencies installed, run the following. The live command prints a new capture to standard output. It does not need a wallet.

```sh
node --use-env-proxy scripts/devnet-demo.cjs > settlement-live.json
node --test tests/settlement.test.js
```

The [committed evidence](../public/evidence/settlement-transaction.json) contains the original signed transaction bytes, RPC execution metadata, and the raw bytes of each market, its vault and its two outcome mints. The reader pins the devnet genesis hash, verifies the Ed25519 transaction signatures over the serialized messages and re-derives the account addresses. It locates the pm-AMM invocation inside the outer curated-market transaction, checks the protocol discriminator, authority, market and instruction argument, then compares it to the later finalized market state. For both transactions the instruction enum variant is 1 (No) and the market's recorded winning-side byte is 2 (NO). The decoder uses the contract's distinct encodings. [Protocol IDL](https://github.com/sparkfun-labs/pm-amm/blob/d5b407b6dbb83272e7dcd5b767270d5fd64786f1/packages/sdk/src/idl/pm_amm.json)

Execution metadata for cross-program calls, finalized slots and account states come from the RPC provider. The recorded signatures authenticate the submitted transaction messages. The included JSON supports offline inspection if devnet later prunes transaction history. Coinbase Exchange and Coinbase Advanced Trade are two interfaces to the same named venue.
