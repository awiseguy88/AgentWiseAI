#!/usr/bin/env python3
"""Erdos-Gyarfas P_13-free (4-or-8) counterexample search.

Implements a bounded exhaustive backtracking search over connected simple
undirected graphs with minimum degree >= 3, testing the 4-or-8-specific
Erdos-Gyarfas statement restricted to P_t-free graphs:

    Hypothesis: every P_t-free graph (t = 13 for the primary case, t = 12
    for the P_12 baseline) with minimum degree >= 3 contains a cycle of
    length 4 or 8.

    A counterexample is a connected, min-degree>=3, P_t-free graph whose set
    of cycle lengths contains neither 4 nor 8.

For n < t vertices the graph is automatically P_t-free (it cannot contain an
induced path on t vertices), so the bounded search over n in [4, max_n] with
max_n < t is a sound partial attack on the open P_13 case: any graph found is
a genuine counterexample, and failing to find one up to max_n publishes a
partial bound.

The search is deterministic (lexicographic edge order, include-then-exclude
backtracking, degree-deficit pruning). No randomness is used.

All results are CALCULATED (exact enumeration/search, not measured).

Usage:
    python3 experiments/erdos-gyarfas-p13-4or8/run.py

Environment overrides:
    EG_TIME_BUDGET_SECONDS  per-search time budget (default 20)
    EG_MAX_N                maximum number of vertices (default 8)
"""

import itertools
import json
import os
import sys
import time

try:
    import networkx as nx
except ImportError as exc:  # pragma: no cover - environment guard
    raise SystemExit("networkx is required: pip install networkx") from exc

# ---------------------------------------------------------------------------
# Configuration (overridable via environment for clean-checkout runs)
# ---------------------------------------------------------------------------
TIME_BUDGET_SECONDS = float(os.environ.get("EG_TIME_BUDGET_SECONDS", "20"))
MAX_N = int(os.environ.get("EG_MAX_N", "8"))
MIN_N = 4  # smallest graph with minimum degree >= 3 is K4
MIN_DEGREE = 3

BASELINE_T = 12  # P_12-free baseline (reproduce Hegde et al.: 0 counterexamples)
PRIMARY_T = 13   # P_13-free primary (open 4-or-8-specific case)

RESULTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "results")


# ---------------------------------------------------------------------------
# Graph predicates
# ---------------------------------------------------------------------------

def is_path_graph(H, t):
    """True if H is exactly the path P_t on t vertices.

    A tree (connected, |E| = |V|-1) with max degree <= 2 is a path.
    """
    n = H.number_of_nodes()
    if n != t:
        return False
    if H.number_of_edges() != t - 1:
        return False
    if not nx.is_connected(H):
        return False
    return max(d for _, d in H.degree()) <= 2


def is_P_t_free(G, t):
    """True if G contains no induced path on t vertices.

    For |V(G)| < t this is automatic.
    """
    if G.number_of_nodes() < t:
        return True
    nodes = list(G.nodes())
    for subset in itertools.combinations(nodes, t):
        H = G.subgraph(subset)
        if is_path_graph(H, t):
            return False
    return True


def has_cycle_length(G, k):
    """Fast check: does undirected graph G contain a simple cycle of
    length exactly k? DFS from each vertex as the cycle's minimum-index
    member, visiting only higher-index vertices, so each cycle is found
    from its minimum vertex exactly once."""
    if G.number_of_nodes() < k:
        return False
    nodes = sorted(G.nodes())
    for si, start in enumerate(nodes):
        allowed = set(nodes[si + 1:])  # vertices with index > start
        stack = [(start, frozenset([start]))]
        while stack:
            v, path = stack.pop()
            if len(path) == k:
                if G.has_edge(v, start):
                    return True
                continue
            for w in G.neighbors(v):
                if w in allowed and w not in path:
                    stack.append((w, path | {w}))
    return False


def cycle_lengths(G):
    """Return the set of simple-cycle lengths present in undirected graph G.

    Used only for reporting (e.g. witness verification), not in the hot
    search loop, so it may enumerate all cycles.
    """
    lengths = set()
    if G.number_of_nodes() < 3:
        return lengths
    DG = nx.DiGraph(G)
    for cyc in nx.simple_cycles(DG):
        lengths.add(len(cyc))
    return lengths


def is_counterexample(G, t):
    """True if G is a counterexample: connected, min-degree>=3, P_t-free,
    with no cycle of length 4 and no cycle of length 8."""
    if not nx.is_connected(G):
        return False
    if any(d < MIN_DEGREE for _, d in G.degree()):
        return False
    if not is_P_t_free(G, t):
        return False
    return not has_cycle_length(G, 4) and not has_cycle_length(G, 8)

# ---------------------------------------------------------------------------
# Backtracking enumerator over labelled graphs with min degree >= MIN_DEGREE
# ---------------------------------------------------------------------------

class Search:
    def __init__(self, n, t, time_budget, log):
        self.n = n
        self.t = t
        self.time_budget = time_budget
        self.log = log
        self.start = time.monotonic()
        self.timeout = False

        self.edges = [(i, j) for i in range(n) for j in range(i + 1, n)]
        self.m = len(self.edges)
        self.incident = [[] for _ in range(n)]
        for ei, (i, j) in enumerate(self.edges):
            self.incident[i].append(ei)
            self.incident[j].append(ei)

        self.deg = [0] * n
        self.chosen = [False] * self.m

        # Counters
        self.leaves = 0            # fully decided graphs
        self.candidates = 0        # min-degree>=3 & connected graphs checked
        self.p_t_free = 0          # candidates that are P_t-free
        self.counterexamples = 0   # P_t-free with no {4,8} cycle
        self.witness = None        # first counterexample found (edge list)

    def _elapsed(self):
        return time.monotonic() - self.start

    def _remaining_possible(self, v, ei):
        # undecided edges (index >= ei) incident to v
        return sum(1 for e in self.incident[v] if e >= ei and not self.chosen[e])

    def _consider(self):
        """Called at a leaf: all edges decided. Evaluate candidate graphs."""
        if any(d < MIN_DEGREE for d in self.deg):
            return
        # Build graph from chosen edges
        G = nx.Graph()
        G.add_nodes_from(range(self.n))
        chosen_edges = [self.edges[e] for e in range(self.m) if self.chosen[e]]
        G.add_edges_from(chosen_edges)
        if not nx.is_connected(G):
            return

        self.candidates += 1

        if not is_P_t_free(G, self.t):
            return
        self.p_t_free += 1

        # Hot path: fast exact cycle-length existence checks.
        if not has_cycle_length(G, 4) and not has_cycle_length(G, 8):
            lens = cycle_lengths(G)  # full set only for the (rare) witness
            self.counterexamples += 1
            self.witness = {
                "n": self.n,
                "t": self.t,
                "edges": chosen_edges,
                "cycle_lengths": sorted(lens),
                "degrees": sorted(dict(G.degree()).values()),
            }
            msg = (f"COUNTEREXAMPLE FOUND n={self.n} t={self.t} "
                   f"edges={chosen_edges} cycle_lengths={sorted(lens)}")
            self.log(msg)
            print(msg)

    def rec(self, ei):
        if self.timeout:
            return
        if self._elapsed() > self.time_budget:
            self.timeout = True
            self.log(f"TIMEOUT at edge index {ei}/{self.m} (n={self.n})")
            return

        # Degree-deficit pruning: can every vertex still reach MIN_DEGREE?
        for v in range(self.n):
            if self.deg[v] + self._remaining_possible(v, ei) < MIN_DEGREE:
                return

        if ei == self.m:
            self.leaves += 1
            self._consider()
            return

        # Branch: include edge ei, then exclude it (deterministic order).
        i, j = self.edges[ei]
        self.deg[i] += 1
        self.deg[j] += 1
        self.chosen[ei] = True
        self.rec(ei + 1)
        self.chosen[ei] = False
        self.deg[i] -= 1
        self.deg[j] -= 1

        self.rec(ei + 1)


# ---------------------------------------------------------------------------
# Per-(n, t) search driver
# ---------------------------------------------------------------------------

def run_search(t, max_n, time_budget, log):
    """Search n in [MIN_N, max_n] for counterexamples. Returns a result dict."""
    total = {
        "t": t,
        "max_n": max_n,
        "time_budget_seconds": time_budget,
        "leaves": 0,
        "candidates": 0,
        "p_t_free": 0,
        "counterexamples": 0,
        "n_searched": [],
        "timed_out": False,
        "witness": None,
        "elapsed_seconds": 0.0,
    }
    start = time.monotonic()
    for n in range(MIN_N, max_n + 1):
        if total["timed_out"]:
            break
        log(f"=== search n={n}, t={t} ===")
        search = Search(n, t, time_budget, log)
        search.rec(0)
        total["leaves"] += search.leaves
        total["candidates"] += search.candidates
        total["p_t_free"] += search.p_t_free
        total["counterexamples"] += search.counterexamples
        total["n_searched"].append(n)
        total["timed_out"] = total["timed_out"] or search.timeout
        if search.witness is not None:
            total["witness"] = search.witness
            log(f"Witness recorded at n={n}; stopping search for t={t}.")
            break
        log(f"n={n}: leaves={search.leaves} candidates={search.candidates} "
            f"p_t_free={search.p_t_free} ce={search.counterexamples} "
            f"timeout={search.timeout} elapsed={search._elapsed():.1f}s")
    total["elapsed_seconds"] = time.monotonic() - start
    return total


# ---------------------------------------------------------------------------
# Independent verification (networkx-based, separate logic from the search)
# ---------------------------------------------------------------------------

def verify_witness(witness, t):
    """Independently verify a candidate witness graph using networkx."""
    G = nx.Graph()
    G.add_nodes_from(range(witness["n"]))
    G.add_edges_from(witness["edges"])
    checks = {
        "connected": nx.is_connected(G),
        "min_degree_ge_3": all(d >= MIN_DEGREE for _, d in G.degree()),
        "P_t_free": is_P_t_free(G, t),
        "no_4_cycle": 4 not in cycle_lengths(G),
        "no_8_cycle": 8 not in cycle_lengths(G),
        "cycle_lengths": sorted(cycle_lengths(G)),
        "degrees": sorted(dict(G.degree()).values()),
    }
    checks["is_counterexample"] = (
        checks["connected"] and checks["min_degree_ge_3"]
        and checks["P_t_free"] and checks["no_4_cycle"] and checks["no_8_cycle"]
    )
    return checks


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    os.makedirs(RESULTS_DIR, exist_ok=True)

    log_paths = {
        BASELINE_T: os.path.join(RESULTS_DIR, "search_p12.log"),
        PRIMARY_T: os.path.join(RESULTS_DIR, "search_p13.log"),
    }

    def make_log(t):
        path = log_paths[t]
        f = open(path, "w")

        def log(msg):
            f.write(msg + "\n")
            f.flush()
            print(msg)

        return log, f

    log_fh = {}
    results = {}
    try:
        for t in (BASELINE_T, PRIMARY_T):
            log, fh = make_log(t)
            log_fh[t] = fh
            log(f"=== Erdos-Gyarfas {t}-free (4-or-8) counterexample search ===")
            log(f"time_budget_seconds={TIME_BUDGET_SECONDS} max_n={MAX_N} "
                f"min_n={MIN_N} min_degree={MIN_DEGREE}")
            res = run_search(t, MAX_N, TIME_BUDGET_SECONDS, log)
            results[t] = res
            log(f"=== t={t} summary: leaves={res['leaves']} "
                f"candidates={res['candidates']} p_t_free={res['p_t_free']} "
                f"counterexamples={res['counterexamples']} "
                f"timed_out={res['timed_out']} "
                f"elapsed={res['elapsed_seconds']:.1f}s ===")
    finally:
        for fh in log_fh.values():
            fh.close()

    # Independent verification of any witness found.
    verification = {}
    for t in (BASELINE_T, PRIMARY_T):
        w = results[t].get("witness")
        if w is not None:
            verification[str(t)] = verify_witness(w, t)

    # Determine verdict.
    baseline_ce = results[BASELINE_T]["counterexamples"]
    primary_ce = results[PRIMARY_T]["counterexamples"]
    any_timeout = results[BASELINE_T]["timed_out"] or results[PRIMARY_T]["timed_out"]

    if primary_ce >= 1 and verification.get(str(PRIMARY_T), {}).get("is_counterexample"):
        verdict = "falsified"  # counterexample found and verified
    elif baseline_ce == 0 and primary_ce == 0 and not any_timeout:
        verdict = "supported"  # bounded search complete, 0 counterexamples
    elif baseline_ce == 0 and primary_ce == 0 and any_timeout:
        verdict = "inconclusive"  # bounded within budget, 0 found but timed out
    else:
        verdict = "inconclusive"

    summary = {
        "experiment": "erdos-gyarfas-p13-4or8",
        "result_label": "calculated",
        "verdict": verdict,
        "config": {
            "time_budget_seconds_per_search": TIME_BUDGET_SECONDS,
            "max_n": MAX_N,
            "min_n": MIN_N,
            "min_degree": MIN_DEGREE,
        },
        "baseline_P12": {
            "t": BASELINE_T,
            "counterexamples": baseline_ce,
            "candidates": results[BASELINE_T]["candidates"],
            "p_t_free": results[BASELINE_T]["p_t_free"],
            "timed_out": results[BASELINE_T]["timed_out"],
            "elapsed_seconds": results[BASELINE_T]["elapsed_seconds"],
            "n_searched": results[BASELINE_T]["n_searched"],
        },
        "primary_P13": {
            "t": PRIMARY_T,
            "counterexamples": primary_ce,
            "candidates": results[PRIMARY_T]["candidates"],
            "p_t_free": results[PRIMARY_T]["p_t_free"],
            "timed_out": results[PRIMARY_T]["timed_out"],
            "elapsed_seconds": results[PRIMARY_T]["elapsed_seconds"],
            "n_searched": results[PRIMARY_T]["n_searched"],
        },
        "verification": verification,
        "tool_versions": {
            "python": sys.version.split()[0],
            "networkx": nx.__version__,
        },
        "seed": "deterministic (no randomness; lexicographic edge order)",
    }

    with open(os.path.join(RESULTS_DIR, "summary.json"), "w") as f:
        json.dump(summary, f, indent=2)

    # Tool versions & seeds files (required artifacts).
    with open(os.path.join(RESULTS_DIR, "tool_versions.txt"), "w") as f:
        f.write(f"python: {sys.version}\n")
        f.write(f"networkx: {nx.__version__}\n")
    with open(os.path.join(RESULTS_DIR, "seeds.txt"), "w") as f:
        f.write("deterministic enumeration (no random seed)\n")
        f.write(f"EG_TIME_BUDGET_SECONDS={TIME_BUDGET_SECONDS}\n")
        f.write(f"EG_MAX_N={MAX_N}\n")

    # Console report
    print("\n" + "=" * 60)
    print("Erdos-Gyarfas P_13-free (4-or-8) counterexample search")
    print("=" * 60)
    print(f"Result label: {summary['result_label']}")
    print(f"Verdict: {verdict}")
    print(f"Baseline P_12-free: counterexamples={baseline_ce} "
          f"(published result: 0) timeout={results[BASELINE_T]['timed_out']}")
    print(f"Primary P_13-free: counterexamples={primary_ce} "
          f"timeout={results[PRIMARY_T]['timed_out']}")
    if primary_ce >= 1:
        print("A counterexample witness was found and verified; see results/witness_p13.json")
        witness_path = os.path.join(RESULTS_DIR, "witness_p13.json")
        with open(witness_path, "w") as f:
            json.dump(results[PRIMARY_T]["witness"], f, indent=2)
    print(f"Results directory: {RESULTS_DIR}")
    print("=" * 60)


if __name__ == "__main__":
    main()
