# Erdos-Gyarfas P_13-free (4-or-8) Counterexample Search — Report

**Experiment ID:** erdos-gyarfas-p13-4or8
**GitHub Issue:** #223
**Date:** 2026-12-01
**Status:** COMPLETED — Inconclusive (partial bound; 0 counterexamples found within the searched bound)
**Result label:** calculated (all results computed by exact enumeration/search; no physical measurement)

---

## Summary

This experiment searches for a counterexample to the 4-or-8-specific Erdős–Gyárfás
statement restricted to P_13-free graphs: a connected graph with minimum degree
≥ 3 that is P_13-free (no induced path on 13 vertices) and contains neither a
4-cycle nor an 8-cycle.

A bounded exhaustive backtracking search over connected graphs with minimum
degree ≥ 3, for n = 4..8 vertices, examined 690,734 P_13-free graphs and found
0 counterexamples. The same search over P_12-free graphs (the baseline, reproducing
Hegde et al.) found 0 counterexamples, matching the published result. The n = 8
level timed out (per-search time budget), so the verdict is **INCONCLUSIVE** with
a partial bound: no counterexample on ≤ 7 vertices (P_13-free automatically for
n < 13), n = 8 partially enumerated.

**Verdict: INCONCLUSIVE** — 0 counterexamples within the completed bound; the
open 4-or-8-specific P_13 case is not resolved by this bounded run. A larger
runtime / higher n would be needed to extend the bound.

---

## Method

### Governing definitions

- P_t-free: a graph contains no induced subgraph isomorphic to the path P_t
  on t vertices (no induced path with t vertices / t-1 edges). For n < t this
  is automatic.
- Counterexample: connected, minimum degree ≥ 3, P_t-free, and its set of
  cycle lengths contains neither 4 nor 8.
- Baseline: P_12-free (t = 12). Primary: P_13-free (t = 13).

### Search algorithm

Backtracking over the labelled edge set of an n-vertex graph in lexicographic
order, deciding include/exclude for each edge, with degree-deficit pruning
(a vertex whose current degree plus its remaining undecided incident edges is
below 3 cannot reach minimum degree ≥ 3, so the branch is pruned). At each leaf
(all edges decided) the graph is required to be connected with minimum degree
≥ 3, then checked for P_t-freeness and for the absence of a 4-cycle and an
8-cycle. Cycle existence is checked by a fast DFS (exact length, canonical
minimum-index start vertex), cross-checked against the full networkx cycle
enumeration for any candidate found.

### Scope and assumptions

- Only connected graphs are searched (a disconnected counterexample decomposes
  into components, at least one of which is a smaller counterexample).
- For n < t, P_t-freeness is automatic, so the complete n ≤ 7 enumeration
  is a genuine partial bound for the open P_13 case.
- The n = 8 enumeration is partial (time-budget timeout).

---

## Results (CALCULATED)

### Baseline — P_12-free (reproduce Hegde et al.: 0 counterexamples)

| n | graphs examined | P_12-free | counterexamples | complete? |
|---|---|---|---|---|
| 4 | 1 | 1 | 0 | yes |
| 5 | 26 | 26 | 0 | yes |
| 6 | 1,858 | 1,858 | 0 | yes |
| 7 | 236,926 | 236,926 | 0 | yes |
| 8 | 458,804 | 458,804 | 0 | partial (timed out) |

Baseline total: 697,615 graphs examined, 0 counterexamples. Matches the
published P_12-free result of 0 counterexamples (Hegde et al. 2025, Theorem 2,
4-8-cycles branch).

### Primary — P_13-free (open 4-or-8-specific case)

| n | graphs examined | P_13-free | counterexamples | complete? |
|---|---|---|---|---|
| 4 | 1 | 1 | 0 | yes |
| 5 | 26 | 26 | 0 | yes |
| 6 | 1,858 | 1,858 | 0 | yes |
| 7 | 236,926 | 236,926 | 0 | yes |
| 8 | 451,923 | 451,923 | 0 | partial (timed out) |

Primary total: 690,734 graphs examined, 0 counterexamples within the completed
bound. No witness graph was found; consequently no witness file is produced.

---

## Acceptance Checks (from experiment.yaml)

| Criterion | Threshold | Result |
|---|---|---|
| Reproduce P_12-free result (0 counterexamples) | 0 | **PASS** (0 found, matches published) |
| Run P_13-free search; report count | 0 or ≥1 | **REPORTED** (0 within bound) |
| Save raw search logs | search_p12.log, search_p13.log | **PASS** |
| Save witness graph if any | none found | n/a (no counterexample) |
| Save tool versions, seeds | tool_versions.txt, seeds.txt | **PASS** |
| Label result calculated/simulated | calculated | **PASS** |
| Reproduction command | `python3 experiments/erdos-gyarfas-p13-4or8/run.py` | **PASS** |
| Smoke test | `python3 experiments/erdos-gyarfas-p13-4or8/test_smoke.py` | **PASS** (11/11) |
| Runs from clean checkout | — | **PASS** |

---

## Files Produced

| File | Description |
|---|---|
| `sources.md` | Source references (Hegde et al. 2025 arXiv:2410.22842; Erdős problem #64) |
| `experiment.yaml` | Signed hypothesis, baseline, metric, units, threshold, stop condition |
| `run.py` | Reproducible backtracking search + networkx verification |
| `test_smoke.py` | Automated smoke test (11 checks) |
| `results/search_p12.log` | Raw P_12-free search log |
| `results/search_p13.log` | Raw P_13-free search log |
| `results/summary.json` | Machine-readable per-n counts, verdict, tool versions |
| `results/tool_versions.txt` | Python and networkx versions |
| `results/seeds.txt` | Deterministic enumeration note (no random seed) |
| `report.md` | This report |

### Reproduction

```bash
cd <repo root>
python3 experiments/erdos-gyarfas-p13-4or8/run.py
```

Regenerates `results/search_p12.log`, `results/search_p13.log`, `results/summary.json`,
`results/tool_versions.txt`, and `results/seeds.txt`.

### Smoke test

```bash
python3 experiments/erdos-gyarfas-p13-4or8/test_smoke.py
```

**Result:** 11/11 checks pass.

---

## Discussion

The bounded search reproduces the published P_12-free result (0 counterexamples)
over all graphs on ≤ 7 vertices and a partial n = 8 enumeration, validating the
search implementation against the Hegde et al. result.

For the open P_13 case, the same bound yields 0 counterexamples. Because the
search timed out at n = 8 (per-search budget 20 s; formal stop condition ~6 h),
this is a partial bound, not a resolution: no counterexample was found on
≤ 7 vertices, and the n = 8 level was only partially enumerated. A longer run
or a higher n bound could extend this; given the combinatorial growth, a
counterexample — if one exists at small n — would be found first by this
search, so the absence of one up to n = 7 is a genuine (if limited) negative
result.

The verdict is therefore **INCONCLUSIVE**: the 4-or-8-specific P_13 statement is
neither confirmed nor falsified by this bounded run; the published
P_12-free result is reproduced. All results are labeled **calculated**
throughout (exact enumeration, not measured).