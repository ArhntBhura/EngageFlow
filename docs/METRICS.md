# Metric definitions

Reports use the workspace timezone for display. Presets run through the selected day, bounded by virtual time. The prior comparison uses an equal-length preceding period. Reports use 24-hour buckets; consider daylight-saving transitions when interpreting other timezones. The seed covers roughly 90 days, so some prior windows have little or no coverage.

## Commerce and attribution

- **Gross sales** are non-cancelled order totals before reductions. **Net revenue** is gross less discounts and refunds. A fully refunded sale contributes zero net revenue. Money is recorded in minor units. Currency changes adjust display, with no exchange rate conversion.
- **Click attribution** scans the same shopper's simulated clicks at or before each purchase within the configured lookback. First click selects the earliest qualifying interaction; last click selects the latest. Each event has a unique ID. Select the credit before applying report filters, so filtering cannot transfer credit to another campaign. Multiple orders may credit one click. Unmatched orders remain organic. A control purchase cannot receive credit from its own holdout campaign, but an eligible click from another campaign can receive credit.
- **Attributed revenue** is net revenue credited by click, dated to the purchase. **Estimated incremental revenue** compares net revenue per original assignment, including purchases without clicks. See [EXPERIMENTS.md](EXPERIMENTS.md). Experiment totals select campaigns starting in the period and use the available outcome window. Open windows can change.
- **Attributed contribution** is credited net revenue less estimated cost of goods, actual simulated send charges and configured AI cost for campaigns starting in the period. This accounting view cannot establish causality. **Incremental contribution** compares contribution per assigned shopper against control. The estimated cost of goods is a configured share of net sales. Investment is messaging plus AI. Discounts already reduce net revenue. Never subtract investment again from incremental contribution. Negative figures are retained.
- **Break-even incremental conversion** divides treatment investment by treatment size times observed net margin before campaign spend per purchaser. Zero margin or missing purchaser data prevents a meaningful estimate.
- **Recovered carts** count distinct shoppers with a positive net order after their cart timestamp in the report. This is a recovery proxy; it does not require the same SKU or prove message impact. **Repeat purchases** are orders after the customer's first completed purchase.

## Engagement

Sent, delivered, read, clicked and unsubscribe totals count events. Unique recipients count distinct customers with a send. Delivery rate divides deliveries by sends. Read, click and campaign opt-out rates divide the relevant events by deliveries. Conversion divides distinct campaign/customer pairs with both a send and a credited positive purchase in the period by sends. A delayed sale can contribute revenue without being added to a later send cohort. Experiment opt-outs instead use assigned customers. Unavailable ratios display a dash.

Active customers include customers whose recorded latest activity or read/click interaction falls in the period. Segment filters evaluate current membership. Channel, campaign, objective and variant filters restrict commerce totals to attributed orders. The segment and lifecycle charts show the overall workspace. The campaign table sorts by attributed revenue. Exported monetary amounts are in major currency units and rates are fractions.

## RFM

Recency is whole days since the latest completed purchase. Frequency counts completed orders during the analysis window. Monetary sums net value during that window. Cancelled orders are excluded; refunds reduce spend. Scores start at 1. Each recency threshold at or above the elapsed days adds one point. Each frequency or spend threshold reached adds one point. Ties receive identical scores. Defaults are 7/14/30/60 days, 1/2/3/5 orders and 1,000/3,000/6,000/12,000 currency units. Configure ascending cutoffs in Settings.

Classify in order: no completed purchases → No purchases; R1 → Lost; R2 → At-risk if F ≥ 3, otherwise Hibernating; R, F and M all ≥ 4 → Champions; remaining F ≥ 4 → Loyal; F ≥ 3 → Potential loyalists; R5 → New; otherwise Promising. Movement is the count difference versus the same scoring procedure 30 days earlier. RFM AOV is total window net divided by window orders; frequency is mean orders per member. Saved audience segments and RFM stages use different criteria.

## Fatigue and consent

Evaluate in order: suppression, no consent or a revocation within 30 days; rolling seven-day cap; configured consecutive unanswered sends within 30 days; earlier reads with recent sends but no reads this week; more than one send this week. These are review flags. Only deterministic policy controls delivery. Frequency counts attempts across channels. Consent uses the most recent channel decision. Quiet hours include the start hour and exclude the end; equal hours disable that interval. Both workspace and campaign quiet hours apply. Reactivation requires a prior purchase at least 30 days ago. Cart recovery requires a still-open cart. The first failing check determines the exclusion reason.
