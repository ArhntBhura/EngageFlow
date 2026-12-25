# EngageFlow product requirements

## Audience and problem

Independent D2C brands, Shopify merchants and small commerce teams need repeat purchases without exhausting their audiences. Broad discounts can erode margin, overlapping contacts increase fatigue, and click reports may count purchases that would have happened anyway. EngageFlow provides a fictional storefront where a team can rehearse targeting, timing and measurement before choosing a campaign strategy.

## Personas and user stories

| Persona           | Job                                                              | Decision supported                                         |
| ----------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Growth marketer   | Describe an objective and review suggested rules, costs and copy | Is this audience reachable and is the offer appropriate?   |
| Retention manager | Build a timed follow-up with purchase and consent checks         | Should another message be attempted?                       |
| Product analyst   | Compare randomized variants with a holdout                       | Does the evidence support an incremental gain?             |
| Store owner       | Configure limits, review spend and approve a simulation          | Is expected contribution worth the cost and customer risk? |

## MVP scope

Use synthetic UrbanNest commerce records, fictional contacts and a virtual clock. Support channel preferences, suppression, dynamic nested segments, lifecycle scoring, personalized templates, editable mock or Groq proposals, approvals, scheduled simulation, five journey presets, experiments, attribution, profitability, recommendations and CSV export. Provide a browser demo and an authenticated PostgreSQL option. No real promotional delivery, storefront synchronization, billing or production customer imports.

```mermaid
flowchart LR
  Goal --> Audience --> Eligibility --> Content --> Experiment --> Review
  Review --> Approval --> Schedule --> Recheck --> Simulation
  Simulation --> Attribution --> Decision
  Simulation --> HoldoutAnalysis --> Decision
  Decision --> Goal
```

## Hypotheses and success measures

- Editable proposals can shorten the path from objective to reviewed draft. Measure completion time, correction rate and abandoned drafts in usability sessions.
- Triggered reminders can improve repeat purchases with fewer contacts. Compare conversions, messages per shopper, opt-outs and net contribution against a holdout.
- Separating attribution from incrementality can improve budget decisions. Ask analysts to identify a high-attribution, low-contribution campaign and explain uncertainty.
- Policy checks can block inappropriate delivery. Require zero sends to the experimental holdout, zero duplicate sends within a campaign and zero new sends after channel revocation unless consent is explicitly renewed.

These are hypotheses and acceptance measures. The product has no external usage telemetry. Simulated financial results cannot demonstrate commercial success.

## Risks and roadmap

Small samples, selection bias, overlapping treatments, inaccurate margin assumptions, model errors and overconfidence in synthetic results can lead to poor decisions. Mitigations include reviewed proposals, configurable costs, assignment-based reporting, interval estimates and explicit simulation labels. Access controls, revision checks and bounded jobs address operational risks.

Next priorities are stronger experimental power planning, time-aware historical membership, richer synthetic inventory events, incremental reporting for larger workspaces and operational monitoring. Any future live provider or real-data integration requires separate authorization, legal review, privacy controls and a new delivery safety assessment.
