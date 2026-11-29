# Archived synthetic evaluation runs

**Synthetic test data, not user research.** See [../SYNTHETIC_EVALUATION.md](../SYNTHETIC_EVALUATION.md).

| Run | Mode | Commit | Result |
|---|---|---|---|
| [2026-11-29T20-44-24-mock](2026-11-29T20-44-24-mock/report.md) | mock (simulated demo AI) | `85d5e73` | 12 pass · 1 fail |
| [2026-11-29T20-46-59-fake-live](2026-11-29T20-46-59-fake-live/report.md) | fake-live (real live pipeline, scripted fake model, no OpenAI) | `85d5e73` | 11 pass · 2 fail |

No live (paid) evaluation has been run yet.

Each folder holds `report.md` and `results.json`. Screenshots are not archived; re-run the same
mode on the same commit (`npm run eval` / `npm run eval -- --mode fake-live`) to regenerate them
in `eval-results/`.
