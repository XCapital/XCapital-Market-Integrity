# Market resolution and verification

## The operator’s question

When a binary market closes, can a reviewer reproduce the recorded winner? XCapital reads the Solana pm-AMM account and exports the observations used in the comparison. Two market types support an outcome check.

- **Third-party SOL price markets.** For a supported question that names Coinbase, a dollar threshold and a UTC minute, compare the authority’s recorded side with the previous minute’s final trade and the full high–low range of the named minute. If all observations satisfy the inclusive threshold, the expected side is YES. If all are below, it is NO. A range spanning both sides gives an inconclusive result. Coinbase Exchange and Advanced Trade are two interfaces to the same trading venue. Their agreement corroborates the market’s outcome under this spot-price interpretation. [Coinbase Exchange candles](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) · [Coinbase Advanced Trade candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles)
- **Bitcoin block activity.** The exact `XCI1` market name binds the Bitcoin block height, strict greater-than operator and transaction-count threshold. After six confirmations, two public indexers must agree on the block and its transaction count. Other market questions still support Solana account, authority and lifecycle checks.

| Reference | What it already provides | Where the XCapital workflow fits |
| --- | --- | --- |
| PREDICT pm-AMM | The resolution authority chooses the winner. The program supports redemption of winning tokens. The project lists centralized resolution as a current limitation. [Protocol overview](https://predict-pm-amm.dev/) | Start with the same account and authority. A reviewer can independently compare the recorded outcome with the evidence for a supported rule. The authority retains settlement control. |
| Polymarket and UMA | Polymarket defines the source, timing and edge cases for UMA-resolved markets. Participants can propose outcomes, challenge them and submit evidence. Certain price markets instead settle from Chainlink time-weighted average prices. [Resolution documentation](https://docs.polymarket.com/concepts/resolution) | XCapital serves a narrower use case on Solana. Its receipt gives a reviewer the inputs for a pm-AMM outcome check. A discrepancy in that receipt has no power to change a payout. |
| Jupiter Prediction | Jupiter exposes market rules, results and position data, and supports outcome-token redemption. [Prediction API](https://developers.jup.ag/docs/prediction) | A reported result answers which side won. The receipt additionally answers whether a second person can reproduce that result from the recorded question and cited observations. |

A reviewer can replay a Bitcoin receipt with a node or compare the cited Coinbase candles with the reported price range. Each report keeps the authority’s recorded outcome and the external observations separate.

## Hackathon field

On 2 December 2026, the event page published a submission count. The official showcase listed projects from the earlier Stocklana event. I could verify no named entries from the current competition in those listings. The products above are public market references. [Event](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) · [Showcase](https://hackathons.solana.com/showcase)
