# Sources — Erdos-Gyarfas P_13-free (4-or-8) Counterexample Search Experiment

## Primary Sources

- **Hegde, Sandeep & Shashank (2025).** "Induced subgraph bounds for the Erdos-Gyarfas conjecture." *arXiv:2410.22842* (Feb 2025).
  https://doi.org/10.48550/arxiv.2410.22842
  Proves the 4-or-8-specific Erdos-Gyarfas statement for P_12-free graphs (Theorem 2, `4-8-cycles` branch) and the general power-of-2 statement for P_13-free graphs. The 4-or-8-specific P_13 case is explicitly left as an open question (the paper asks whether its Algorithm 1 resolves P_k for k >= 14).

- **Erdos problem #64 (Erdos-Gyarfas conjecture).** Open on erdosproblems.com/64.
  https://www.erdosproblems.com/64
  States the conjecture that every graph with minimum degree >= 3 contains a cycle whose length is a power of 2. The 4-or-8-specific form asks whether every such graph contains a cycle of length 4 or 8.

## Supporting Sources

- **Erdos, P. & Gyarfas, A.** Original conjecture context (minimum degree >= 3 implies a cycle of length a power of two). See erdosproblems.com/64 for the canonical statement and known partial results.

- **nauty / geng (McKay & Piperno).** Canonical graph generation and labeling, the standard tool for exhaustive graph enumeration. Not required for this experiment (pure-Python search is used), but is the reference approach cited in the issue.

- **NetworkX (Hagberg, Schult & Swart).** Independent graph-algorithms library used here to cross-check the cycle-spectrum and P_t-free classification of any candidate graph and of the graphs examined by the primary search.

## Concept

A graph $G$ is **P_t-free** if it contains no induced subgraph isomorphic to the path $P_t$ on $t$ vertices (equivalently, no induced path with $t$ vertices / $t-1$ edges).

The **Erdos-Gyarfas 4-or-8 statement** for a graph class $\mathcal{C}$: every graph in $\mathcal{C}$ with minimum degree $\ge 3$ contains a cycle of length 4 or 8.

A **counterexample** is a graph $G \in \mathcal{C}$ that is connected, has minimum degree $\ge 3$, is P_t-free, and whose set of cycle lengths contains neither 4 nor 8.

The experiment performs an exhaustive backtracking search over connected graphs with minimum degree $\ge 3$, filters to P_t-free graphs, and counts those with an empty $\{4,8\}$ intersection with their cycle-length set.

## Prior Work

- Hegde et al. (2025) resolve the 4-or-8 statement for P_12-free graphs (0 counterexamples) and the general power-of-2 statement for P_13-free graphs, but leave the 4-or-8-specific P_13 case open.
- This experiment is a direct computational attack on that open case: it searches for a P_13-free graph with minimum degree $\ge 3$ and no 4- or 8-cycle.

## Notes

- All computations are performed in software only (Python + networkx). No physical measurement, hardware, fabrication, CAD, or real-world data collection is involved.
- Results are labeled **calculated** (exact enumeration/search, not measured).
- The formal stop condition is a runtime budget of ~6h (2x the P_12 budget); the clean-checkout reproduction uses a small configurable bound so the experiment is tractable, and reports INCONCLUSIVE with a partial bound when the bound is hit without completion.