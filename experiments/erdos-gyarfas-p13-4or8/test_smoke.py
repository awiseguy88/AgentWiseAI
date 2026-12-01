#!/usr/bin/env python3
"""Smoke test for Erdos-Gyarfas P_13-free (4-or-8) counterexample search experiment."""
import json
import os
import subprocess
import sys


def main():
    base = os.path.dirname(os.path.abspath(__file__))

    # Use a tiny time budget so the smoke test runs fast (a few seconds).
    env = os.environ.copy()
    env["EG_TIME_BUDGET_SECONDS"] = "3"  # 3 seconds per search = ~6s total
    env["EG_MAX_N"] = "7"  # small n for fast enumeration

    proc = subprocess.run(
        [sys.executable, os.path.join(base, "run.py")],
        env=env,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print("STDOUT:\n", proc.stdout)
        print("STDERR:\n", proc.stderr, file=sys.stderr)
        print("FAIL: run.py exited with error")
        return 1

    # Required result files
    summary_path = os.path.join(base, "results", "summary.json")
    log_p12 = os.path.join(base, "results", "search_p12.log")
    log_p13 = os.path.join(base, "results", "search_p13.log")
    tool_versions = os.path.join(base, "results", "tool_versions.txt")
    seeds = os.path.join(base, "results", "seeds.txt")

    required = [
        ("summary.json", summary_path),
        ("search_p12.log", log_p12),
        ("search_p13.log", log_p13),
        ("tool_versions.txt", tool_versions),
        ("seeds.txt", seeds),
    ]

    for name, path in required:
        if not os.path.exists(path):
            print(f"FAIL: missing required file {name}")
            return 1

    with open(summary_path) as f:
        summary = json.load(f)

    checks = []

    # 1. Result label is "calculated"
    checks.append(("Result label is 'calculated'", summary.get("result_label") == "calculated"))

    # 2. Verdict is one of the expected values
    verdict = summary.get("verdict")
    checks.append(("Verdict in expected set", verdict in ("supported", "falsified", "inconclusive")))

    # 3. Baseline P_12 exists and has counterexamples field
    base12 = summary.get("baseline_P12", {})
    checks.append(("Baseline P_12 has counterexamples field", "counterexamples" in base12))
    checks.append(("Baseline P_12 counterexamples >= 0", base12.get("counterexamples", -1) >= 0))

    # 4. Primary P_13 exists and has counterexamples field
    prim13 = summary.get("primary_P13", {})
    checks.append(("Primary P_13 has counterexamples field", "counterexamples" in prim13))
    checks.append(("Primary P_13 counterexamples >= 0", prim13.get("counterexamples", -1) >= 0))

    # 5. Tool versions recorded
    tools = summary.get("tool_versions", {})
    checks.append(("Python version recorded", "python" in tools))
    checks.append(("NetworkX version recorded", "networkx" in tools))

    # 6. Seed recorded as deterministic
    checks.append(("Seed indicates deterministic", "deterministic" in summary.get("seed", "").lower()))

    # 7. Log files have content
    for name, path in [("search_p12.log", log_p12), ("search_p13.log", log_p13)]:
        with open(path) as f:
            lines = f.read().strip().splitlines()
        checks.append((f"{name} has content", len(lines) > 0))

    # 8. If a witness was found, witness_p13.json exists and is valid
    witness_path = os.path.join(base, "results", "witness_p13.json")
    primary_ce = prim13.get("counterexamples", 0)
    if primary_ce >= 1:
        checks.append(("witness_p13.json exists", os.path.exists(witness_path)))
        if os.path.exists(witness_path):
            with open(witness_path) as f:
                w = json.load(f)
            checks.append(("witness has n", "n" in w))
            checks.append(("witness has edges", "edges" in w))
            checks.append(("witness has cycle_lengths", "cycle_lengths" in w))

    passed = 0
    for name, ok in checks:
        print(f"{'PASS' if ok else 'FAIL'}: {name}")
        if ok:
            passed += 1

    print(f"\n{passed}/{len(checks)} checks passed")
    return 0 if passed == len(checks) else 1


if __name__ == "__main__":
    sys.exit(main())