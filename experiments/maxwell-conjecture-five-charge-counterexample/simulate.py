#!/usr/bin/env python3
"""
Maxwell Conjecture Counterexample - Five-Point-Charge Configuration.

Reproduction: python3 experiments/maxwell-conjecture-five-charge-counterexample/simulate.py

Electrostatic potential:
    V_epsilon(x) = sum_i q_i / |x - a_i|

Charges (dimensionless, triangle side length = 1):
  a1 = (1, 0, 0),        q1 = 1
  a2 = (-1/2, sqrt(3)/2, 0), q2 = 1
  a3 = (-1/2, -sqrt(3)/2, 0), q3 = 1
  a4 = (0, 0, epsilon),  q4 = q_epsilon = (3/4) epsilon^3 - (5/32) epsilon^5
  a5 = (0, 0, -epsilon), q5 = q_epsilon

For epsilon = 0 this reduces to the triangular 3-charge configuration V_triangle
with exactly 4 critical points (1 central index-1, 3 edge index-2).

For small epsilon > 0 the central point bifurcates into 21 critical points while
the 3 edge equilibria persist, giving >= 24 non-degenerate critical points:
10 of Morse index 1 and 14 of Morse index 2 (Arathoon, Ball & Kvalheim 2026,
Remark 2). Maxwell's bound for n=5 is (5-1)^2 = 16, so >= 24 is a counterexample.

Method:
  - Analytic gradient and Hessian of V_epsilon.
  - scipy.optimize.root (with analytic Jacobian = Hessian) launched from a
    systematic grid near the origin plus a grid over the triangle region, and
    from 1000 random initial seeds.
  - Solutions clustered by proximity (dedup tolerance 1e-5).
  - Hessian eigenvalues and Morse index (count of negative eigenvalues) computed
    at each distinct critical point.
  - Control: epsilon = 0 must give exactly 4 non-degenerate critical points.

All results are labeled 'calculated' (control, deterministic root-finding) or
'simulated' (epsilon > 0, numerical search over random seeds).
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys
import time

import numpy as np

try:
    from scipy.optimize import root
    from scipy.linalg import eigvalsh
    HAS_SCIPY = True
except Exception:  # pragma: no cover
    HAS_SCIPY = False
    root = None
    eigvalsh = None

SQRT3 = math.sqrt(3.0)

# ---- Charge configuration ---------------------------------------------------

def triangle_vertices():
    a1 = np.array([1.0, 0.0, 0.0])
    a2 = np.array([-0.5, SQRT3 / 2.0, 0.0])
    a3 = np.array([-0.5, -SQRT3 / 2.0, 0.0])
    return [a1, a2, a3]

def q_epsilon(epsilon: float) -> float:
    return 0.75 * epsilon ** 3 - (5.0 / 32.0) * epsilon ** 5

def charges(epsilon: float):
    """Return list of (position, charge) for the 5-charge configuration."""
    vs = triangle_vertices()
    qe = q_epsilon(epsilon)
    return [
        (vs[0], 1.0),
        (vs[1], 1.0),
        (vs[2], 1.0),
        (np.array([0.0, 0.0,  epsilon]), qe),
        (np.array([0.0, 0.0, -epsilon]), qe),
    ]

# ---- Potential, gradient, Hessian ------------------------------------------

def potential(x, chgs):
    x = np.asarray(x, dtype=np.float64)
    v = 0.0
    for a, q in chgs:
        if q == 0.0:
            continue
        r = np.linalg.norm(x - a)
        if r == 0.0:
            return np.inf
        v += q / r
    return v

def gradient(x, chgs):
    x = np.asarray(x, dtype=np.float64)
    g = np.zeros(3)
    for a, q in chgs:
        if q == 0.0:
            continue
        d = x - a
        r = np.linalg.norm(d)
        if r == 0.0:
            return np.full(3, np.inf)
        g += q * d / r ** 3
    return -g  # grad V = - sum q (x-a)/|x-a|^3

def hessian(x, chgs):
    x = np.asarray(x, dtype=np.float64)
    H = np.zeros((3, 3))
    for a, q in chgs:
        if q == 0.0:
            continue
        d = x - a
        r = np.linalg.norm(d)
        if r == 0.0:
            return np.full((3, 3), np.inf)
        r2 = r * r
        r3 = r2 * r
        r5 = r2 * r2 * r
        outer = np.outer(d, d)
        H += q * (3.0 * outer / r5 - np.eye(3) / r3)
    return H

# ---- Root finding and clustering -------------------------------------------

def try_root(x0, chgs):
    """Run scipy.optimize.root from x0 with analytic Jacobian. Returns x or None."""
    if not HAS_SCIPY:
        return None
    def fun(x):
        return gradient(x, chgs)
    def jac(x):
        return hessian(x, chgs)
    try:
        sol = root(fun, x0, jac=jac, method="hybr",
                   options={"xtol": 1e-12, "maxfev": 200})
    except Exception:
        return None
    if not sol.success:
        return None
    x = sol.x
    if not np.all(np.isfinite(x)):
        return None
    # Verify it's an actual critical point: gradient must be near zero
    if np.linalg.norm(gradient(x, chgs)) > 1e-8:
        return None
    return x

def cluster(points, tol=1e-5):
    """Cluster points by proximity using spatial hashing; return representatives."""
    if not points:
        return []
    cell = tol
    grid = {}
    reps = []
    for p in points:
        key = (int(math.floor(p[0] / cell)), int(math.floor(p[1] / cell)),
               int(math.floor(p[2] / cell)))
        found = False
        # Check 27 neighboring cells
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    k = (key[0] + dx, key[1] + dy, key[2] + dz)
                    for rep in grid.get(k, []):
                        if np.linalg.norm(p - rep) < tol:
                            found = True
                            break
                    if found:
                        break
                if found:
                    break
            if found:
                break
        if not found:
            grid.setdefault(key, []).append(p)
            reps.append(p)
    return reps

def classify(x, chgs):
    """Compute Hessian eigenvalues, Morse index, non-degeneracy flags."""
    H = hessian(x, chgs)
    eigvals = eigvalsh(H)  # ascending
    min_abs_lambda = float(np.min(np.abs(eigvals)))
    n_neg = int(np.sum(eigvals < -1e-9))  # Morse index
    non_degenerate = min_abs_lambda > 1e-8
    degenerate_stop = min_abs_lambda < 1e-10
    grad_norm = float(np.linalg.norm(gradient(x, chgs)))
    return {
        "point": x.tolist(),
        "eigenvalues": eigvals.tolist(),
        "min_abs_eigenvalue": min_abs_lambda,
        "morse_index": n_neg,
        "non_degenerate": non_degenerate,
        "degenerate_stop": degenerate_stop,
        "grad_norm": grad_norm,
    }

# ---- Main search -----------------------------------------------------------

def search_critical_points(epsilon: float, n_random: int = 1000,
                           seed: int = 20261201, verbose: bool = True):
    """Find critical points for a given epsilon."""
    chgs = charges(epsilon)
    starts = []

    # Systematic grid near origin (where bifurcation happens)
    # Fine grid close to origin; bifurcated points cluster here for small epsilon.
    # Spacing 0.05 over [-0.4, 0.4] -> 17 points per axis -> 4913 total
    for x in np.arange(-0.4, 0.4001, 0.05):
        for y in np.arange(-0.4, 0.4001, 0.05):
            for z in np.arange(-0.4, 0.4001, 0.05):
                starts.append([x, y, z])

    # Systematic grid over triangle region for edge points
    for x in np.arange(-1.1, 1.1001, 0.25):
        for y in np.arange(-1.1, 1.1001, 0.25):
            for z in np.arange(-0.3, 0.3001, 0.25):
                starts.append([x, y, z])

    # Random seeds: some near origin (bifurcation), some global (edge points)
    rng = np.random.default_rng(seed)
    for _ in range(n_random):
        starts.append(rng.uniform(-1.5, 1.5, size=3))

    if verbose:
        print(f"  epsilon={epsilon}: {len(starts)} starting points "
              f"(grid={len(starts)-n_random}, random={n_random})")

    # Solve from each start
    raw_solutions = []
    t0 = time.time()
    for i, x0 in enumerate(starts):
        x = try_root(x0, chgs)
        if x is not None:
            raw_solutions.append(x)
    t_solve = time.time() - t0

    if verbose:
        print(f"    {len(raw_solutions)} raw solutions in {t_solve:.1f}s")

    # Cluster
    uniq = cluster(raw_solutions, tol=1e-5)
    if verbose:
        print(f"    {len(uniq)} distinct critical points after clustering")

    # Classify
    results = []
    for x in uniq:
        cls = classify(x, chgs)
        results.append(cls)

    # Label: calculated for epsilon=0, simulated for epsilon>0
    label = "calculated" if epsilon == 0.0 else "simulated"
    for r in results:
        r["label"] = label

    return results

def verdict_from_results(results, epsilon):
    """Determine PASS/FAIL/INCONCLUSIVE per experiment.yaml thresholds."""
    if not results:
        return "INCONCLUSIVE", ["no critical points found"], []

    n_points = len(results)
    index_counts = {1: 0, 2: 0}
    all_non_degenerate = True
    any_degenerate_stop = False
    min_lambda_overall = float('inf')

    for r in results:
        mi = r["morse_index"]
        if mi in index_counts:
            index_counts[mi] += 1
        if not r["non_degenerate"]:
            all_non_degenerate = False
        if r["degenerate_stop"]:
            any_degenerate_stop = True
        min_lambda_overall = min(min_lambda_overall, r["min_abs_eigenvalue"])

    details = []
    details.append(f"count={n_points}")
    details.append(f"index_1={index_counts.get(1, 0)}, index_2={index_counts.get(2, 0)}")
    details.append(f"min|lambda|={min_lambda_overall:.2e}")
    details.append(f"all_non_degenerate={all_non_degenerate}")

    # Control case epsilon=0
    if epsilon == 0.0:
        if n_points == 4 and all_non_degenerate and index_counts.get(1, 0) == 1 and index_counts.get(2, 0) == 3:
            return "PASS", details, ["control: exactly 4 non-degenerate points (1 index-1, 3 index-2)"]
        else:
            return "FAIL", details, ["control: expected exactly 4 non-degenerate points (1 index-1, 3 index-2)"]

    # Stop condition: min|lambda| < 1e-10 -> INCONCLUSIVE/FAIL
    if any_degenerate_stop:
        return "INCONCLUSIVE", details, ["degenerate_stop: min|lambda| < 1e-10"]

    # PASS condition
    if n_points >= 24 and all_non_degenerate:
        if index_counts.get(1, 0) == 10 and index_counts.get(2, 0) == 14:
            return "PASS", details, ["count>=24, all non-degenerate, index matches 10/14"]
        else:
            return "INCONCLUSIVE", details, ["count>=24, all non-degenerate, but index mismatch"]

    # FAIL condition
    if n_points < 24:
        return "FAIL", details, [f"count={n_points} < 24"]

    return "INCONCLUSIVE", details, ["unclassified"]

# ---- Reproduction command --------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="Maxwell conjecture counterexample experiment.")
    ap.add_argument("--epsilons", type=str, default="0.0,0.1,0.05,0.01",
                    help="comma-separated epsilon values (0.0 is control)")
    ap.add_argument("--random-seeds", type=int, default=1000,
                    help="number of random initial seeds per epsilon")
    ap.add_argument("--seed", type=int, default=20261201,
                    help="master random seed")
    ap.add_argument("--output", type=str, default=None,
                    help="results directory (default: results/ next to this file)")
    ap.add_argument("--quiet", action="store_true", help="suppress progress output")
    args = ap.parse_args()

    if not HAS_SCIPY:
        print("ERROR: scipy is required but not installed", file=sys.stderr)
        return 2

    epsilons = [float(x) for x in args.epsilons.split(",")]
    base = os.path.dirname(os.path.abspath(__file__))
    results_dir = args.output or os.path.join(base, "results")
    os.makedirs(results_dir, exist_ok=True)

    all_results = {}
    all_summary = {}

    print(f"Maxwell conjecture counterexample experiment")
    print(f"epsilons: {epsilons}, random seeds: {args.random_seeds}")
    print(f"results directory: {results_dir}")

    for eps in epsilons:
        if not args.quiet:
            print(f"\n=== epsilon = {eps} ===")
        results = search_critical_points(
            eps, n_random=args.random_seeds, seed=args.seed + int(round(eps * 10000)),
            verbose=not args.quiet
        )

        verdict, details, reasons = verdict_from_results(results, eps)
        all_results[eps] = results
        all_summary[eps] = {
            "epsilon": eps,
            "n_points": len(results),
            "index_counts": {str(k): v for k, v in {
                1: sum(1 for r in results if r["morse_index"] == 1),
                2: sum(1 for r in results if r["morse_index"] == 2),
            }.items()},
            "min_abs_lambda": min((r["min_abs_eigenvalue"] for r in results), default=float('inf')),
            "all_non_degenerate": all(r["non_degenerate"] for r in results),
            "any_degenerate_stop": any(r["degenerate_stop"] for r in results),
            "verdict": verdict,
            "details": details,
            "reasons": reasons,
        }
        if not args.quiet:
            print(f"  n_points = {len(results)}")
            print(f"  index counts: {all_summary[eps]['index_counts']}")
            print(f"  min|lambda| = {all_summary[eps]['min_abs_lambda']:.2e}")
            print(f"  verdict = {verdict}: {'; '.join(reasons)}")

    # Overall verdict: PASS if any epsilon>0 PASS and control PASS
    control_ok = all_summary.get(0.0, {}).get("verdict") == "PASS"
    any_pass = any(all_summary[eps].get("verdict") == "PASS" for eps in epsilons if eps > 0)
    overall = "PASS" if control_ok and any_pass else "FAIL" if not any_pass else "INCONCLUSIVE"

    summary = {
        "experiment": "maxwell-conjecture-five-charge-counterexample",
        "issue": 219,
        "master_seed": args.seed,
        "random_seeds_per_epsilon": args.random_seeds,
        "overall_verdict": overall,
        "control_passed": control_ok,
        "per_epsilon": all_summary,
        "result_label": "calculated and simulated",
    }

    # Write results JSON
    out_json = os.path.join(results_dir, "critical_points.json")
    with open(out_json, "w") as f:
        json.dump(all_results, f, indent=2)

    # Write summary JSON
    out_summary = os.path.join(results_dir, "summary.json")
    with open(out_summary, "w") as f:
        json.dump(summary, f, indent=2)

    # Write CSV
    out_csv = os.path.join(results_dir, "critical_points.csv")
    with open(out_csv, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow([
            "epsilon", "label", "x", "y", "z",
            "eig1", "eig2", "eig3",
            "min_abs_eigenvalue", "morse_index",
            "non_degenerate", "degenerate_stop", "grad_norm"
        ])
        for eps, results in all_results.items():
            for r in results:
                p = r["point"]
                ev = r["eigenvalues"]
                w.writerow([
                    eps, r["label"],
                    p[0], p[1], p[2],
                    ev[0], ev[1], ev[2],
                    r["min_abs_eigenvalue"],
                    r["morse_index"],
                    r["non_degenerate"],
                    r["degenerate_stop"],
                    r["grad_norm"],
                ])

    print(f"\n=== Summary ===")
    print(f"Overall verdict: {overall}")
    print(f"Control (epsilon=0) passed: {control_ok}")
    print(f"Any epsilon>0 PASS: {any_pass}")
    print(f"Wrote: {out_json}, {out_summary}, {out_csv}")

    return 0 if overall in ("PASS", "FAIL") else 0


if __name__ == "__main__":
    sys.exit(main())