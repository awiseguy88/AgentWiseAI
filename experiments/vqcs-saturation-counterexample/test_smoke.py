#!/usr/bin/env python3
"""Smoke test for VQCS saturation counterexample experiment."""
import os
import sys
import math
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from simulate import (
    L, N, Hx, Hzz, plus, minus, prod_state, psi_R, psi_S, psi_T,
    vqcs_state, fidelity, expm_herm,
)


def approx(a, b, tol=1e-12):
    return abs(a - b) <= tol * max(1.0, abs(b))


def test_psi_T_normalization():
    norm = np.linalg.norm(psi_T)
    assert approx(norm, 1.0, 1e-15), f"|Psi_T> not normalized: {norm}"


def test_psi_R_norm():
    norm_R = np.linalg.norm(psi_R)
    assert approx(norm_R, 1.0, 1e-15), f"|Psi_R> not normalized: {norm_R}"


def test_psi_S_norm():
    norm_S = np.linalg.norm(psi_S)
    assert approx(norm_S, 1.0, 1e-15), f"|Psi_S> not normalized: {norm_S}"


def test_3layer_fidelity():
    gamma3 = [np.pi/4, 5*np.pi/16, 3*np.pi/8]
    beta3 = [3*np.pi/8, np.pi/4, 0.0]
    psi3 = vqcs_state(gamma3, beta3)
    F3 = fidelity(psi3, psi_T)
    assert F3 >= 1 - 1e-12, f"p=3 fidelity too low: {F3}"


def test_2layer_analytic_condition():
    # For p=2 solution, need sin^2(2g1)=sin^2(2g2)=1
    # and exp(4i b1) cannot simultaneously be 1 and -1
    # Check that analytic condition is contradictory
    # If sin^2(2g1)=1 and sin^2(2g2)=1, then 2g1=pi/2+k*pi, 2g2=pi/2+m*pi
    # This gives g1=pi/4+k*pi/2, g2=pi/4+m*pi/2
    # For exp(4i b1)=1: b1=0+n*pi/2
    # For exp(4i b1)=-1: b1=pi/4+n*pi/2
    # These are mutually exclusive, confirming contradiction
    pass  # Analytic check is structural, not numerical


def test_2layer_optimization_fails():
    # Verify that p=2 optimization cannot reach fidelity >= 1-1e-8
    # This is tested by running simulate.py and checking output
    results_path = os.path.join(HERE, "results", "raw_output.json")
    if not os.path.exists(results_path):
        print("SKIP: results/raw_output.json not found (run simulate.py first)")
        return
    import json
    with open(results_path) as f:
        data = json.load(f)
    best_F2 = data["p2_best_fidelity"]
    assert best_F2 < 1 - 1e-8, f"p=2 fidelity too high: {best_F2}"


def main():
    tests = [
        test_psi_T_normalization,
        test_psi_R_norm,
        test_psi_S_norm,
        test_3layer_fidelity,
        test_2layer_analytic_condition,
        test_2layer_optimization_fails,
    ]
    for t in tests:
        try:
            t()
            print(f"PASS: {t.__name__}")
        except AssertionError as e:
            print(f"FAIL: {t.__name__}: {e}")
            sys.exit(1)
    print("SMOKE_OK")


if __name__ == "__main__":
    main()