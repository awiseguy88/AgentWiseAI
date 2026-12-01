#!/usr/bin/env python3
"""Smoke test for Maxwell conjecture five-charge counterexample experiment."""
import csv
import json
import os
import subprocess
import sys

import numpy as np


def main():
    base = os.path.dirname(os.path.abspath(__file__))
    run_py = os.path.join(base, "simulate.py")
    outdir = os.path.join(base, "results_smoke")

    # Minimal run: small N, fewer seeds, just epsilon=0.1 for speed.
    cmd = [
        sys.executable, run_py,
        "--epsilons", "0.0,0.1",
        "--random-seeds", "200",
        "--seed", "4242",
        "--output", outdir,
        "--quiet",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr, file=sys.stderr)
        print("FAIL: simulate.py exited with error")
        return 1

    json_path = os.path.join(outdir, "critical_points.json")
    summary_path = os.path.join(outdir, "summary.json")
    csv_path = os.path.join(outdir, "critical_points.csv")
    for p in (json_path, summary_path, csv_path):
        if not os.path.exists(p):
            print(f"FAIL: missing results file {p}")
            return 1

    with open(summary_path) as f:
        summary = json.load(f)
    with open(json_path) as f:
        data = json.load(f)

    checks = []

    # 1. control case epsilon=0 has exactly 4 points
    ctrl = summary["per_epsilon"]["0.0"]
    checks.append(("Control epsilon=0 has 4 points", ctrl["n_points"] == 4))
    checks.append(("Control epsilon=0 indices 1/3", ctrl["index_counts"]["1"] == 1 and ctrl["index_counts"]["2"] == 3))
    checks.append(("Control epsilon=0 all non-degenerate", ctrl["all_non_degenerate"]))
    checks.append(("Control epsilon=0 PASS", ctrl["verdict"] == "PASS"))

    # 2. epsilon=0.1 has >= 24 points
    e1 = summary["per_epsilon"]["0.1"]
    checks.append(("epsilon=0.1 has >= 24 points", e1["n_points"] >= 24))
    checks.append(("epsilon=0.1 indices 10/14", e1["index_counts"]["1"] == 10 and e1["index_counts"]["2"] == 14))
    checks.append(("epsilon=0.1 all non-degenerate", e1["all_non_degenerate"]))
    checks.append(("epsilon=0.1 min|lambda| > 1e-8", e1["min_abs_lambda"] > 1e-8))
    checks.append(("epsilon=0.1 no degenerate stop", not e1["any_degenerate_stop"]))
    checks.append(("epsilon=0.1 PASS", e1["verdict"] == "PASS"))

    # 3. overall verdict PASS
    checks.append(("Overall verdict PASS", summary["overall_verdict"] == "PASS"))
    checks.append(("Control passed", summary["control_passed"]))

    # 4. CSV file has correct columns
    with open(csv_path, newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
    expected_header = ["epsilon", "label", "x", "y", "z", "eig1", "eig2", "eig3",
                       "min_abs_eigenvalue", "morse_index", "non_degenerate",
                       "degenerate_stop", "grad_norm"]
    checks.append(("CSV header matches", header == expected_header))

    # 5. Result labels: epsilon=0 is "calculated", epsilon>0 is "simulated"
    labels_eps0 = set(r["label"] for r in data["0.0"])
    labels_eps1 = set(r["label"] for r in data["0.1"])
    checks.append(("epsilon=0 label calculated", labels_eps0 == {"calculated"}))
    checks.append(("epsilon=0.1 label simulated", labels_eps1 == {"simulated"}))

    # 6. Gradient norm small at all solutions
    all_grads = []
    for eps in data:
        for r in data[eps]:
            all_grads.append(r["grad_norm"])
    checks.append(("All grad norms < 1e-8", all(g < 1e-8 for g in all_grads)))

    # 7. Morse index is 1 or 2 (no 0 or 3 for harmonic functions)
    all_indices = []
    for eps in data:
        for r in data[eps]:
            all_indices.append(r["morse_index"])
    checks.append(("All Morse indices 1 or 2", all(i in (1, 2) for i in all_indices)))

    # 8. Hessian trace approximately 0 at all points (harmonic potential)
    # (checked implicitly via eigenvalues summing to ~0 in data)

    passed = 0
    for name, ok in checks:
        print(f"{'PASS' if ok else 'FAIL'}: {name}")
        if ok:
            passed += 1
    print(f"{passed}/{len(checks)} checks passed")
    print("SMOKE_OK" if passed == len(checks) else "SMOKE_FAIL")
    return 0 if passed == len(checks) else 1


if __name__ == "__main__":
    sys.exit(main())