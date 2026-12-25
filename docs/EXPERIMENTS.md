# Controlled campaigns

## Design

Start with one business hypothesis, an observation window, a primary metric and guardrails. For example: “A discount improves net contribution per eligible shopper compared with a reminder alone.” A typical allocation is 10% control, 45% A and 45% B. Control receives no experimental message. A receives the original message. B receives the alternative and may have a discount. Without an experiment the campaign uses A only.

Eligibility is evaluated first. A stable hash of the campaign UUID and customer UUID determines a bucket in `[0,100)`. Control takes the first interval, A the next, and B the remainder. Allocations must be positive and sum to 100%. Finite samples may differ from target proportions. Duplicating a campaign gives it a new ID and a new allocation.

Consent, suppression, caps, quiet hours and purchase state are checked again at dispatch. A failed or suppressed send does not reassign the shopper. Analysis follows original assignment. Overlap counts customers sent another campaign during the outcome window. Overlapping exposures, selection after assignment and incomplete windows can distort comparisons. Avoid summing overlapping tests as if they were independent causal estimates.

## Estimands

For each arm, take all non-cancelled orders in `[assigned start, start + window)` up to the virtual clock. This includes organic purchases and purchases without a click. Count each shopper with positive net order value once as a purchaser. Each order contributes its own net amount. Pool A and B by summing their numerators and denominators.

Let `T` and `C` be assigned treatment and control sizes, `pT` and `pC` their purchaser fractions, and `rT`, `rC`, `mT`, `mC` their respective mean net revenue and contribution per assigned customer.

| Metric                      | Calculation                                                               |
| --------------------------- | ------------------------------------------------------------------------- |
| Absolute lift               | `pT − pC` (a difference in percentage points when displayed as a percent) |
| Relative lift               | `(pT − pC) / pC`                                                          |
| Incremental orders estimate | `(pT − pC) × T`                                                           |
| Incremental revenue         | `(rT − rC) × T`                                                           |
| Incremental contribution    | `(mT − mC) × T`                                                           |
| Campaign ROI                | `100 × incremental contribution / investment`                             |

The order estimate uses purchaser lift, so it estimates extra converting shoppers, even when some shoppers place multiple orders. Revenue includes those additional orders. Missing groups or a zero denominator produce an unavailable value. A zero control conversion rate still permits absolute lift.

Example: 45 of 900 assigned treatment shoppers buy, compared with 4 of 100 controls. Absolute lift is 1 percentage point, relative lift is 25%, and the estimate is nine additional converting shoppers. If mean net revenue is ₹150 versus ₹120, estimated incremental revenue is ₹27,000. This arithmetic example is illustrative.

## Uncertainty and decision-making

Each conversion rate uses a two-sided 95% Wilson score interval with `z = 1.96`. The difference uses a Newcombe interval combining the Wilson distances in quadrature. The UI marks a closed comparison inconclusive when either pooled group has fewer than 100 assignments, comparison data is missing, or its difference interval includes zero. This threshold is only a caution. Use expected baseline, minimum useful effect, allocation and desired power to plan real sample sizes.

Intervals are exploratory, unadjusted for repeated looks and multiple comparisons, and apply to conversion only. They do not establish uncertainty bounds for profit or revenue. A higher conversion rate may still reduce contribution. Inspect overlap, unsubscribes, sample size, cost assumptions and the full window before deciding. No automatic winner is selected.

## Simulation assumptions

A seeded draw gives all assigned customers a baseline purchase opportunity. Delivered messages can change the baseline by configured percentage points, and clicked messages offer another purchase opportunity. At most one order is created per dispatch. Control customers can buy independently. Message text is illustrative: the engine does not infer behaviour from prose. Outcomes demonstrate the measurement pipeline and cannot predict a real intervention. Click attribution follows a separate observational model described in [METRICS.md](METRICS.md).
