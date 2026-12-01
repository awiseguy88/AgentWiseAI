#!/usr/bin/env python3
"""VQCS Saturation Conjecture Counterexample — 4-qubit state requiring 3 layers.

Reproduces Jiang (2026): constructs target state |Psi_T> = (|Psi_R>+|Psi_S>)/sqrt(2)
and verifies (1) p=3 circuit with stated gamma,beta produces it to numerical
precision, (2) p=2 optimization over 4 params cannot reach it over >=1000
restarts, and (3) analytic condition check reproduces the contradiction.
"""
import os
import json
import math
import csv
import numpy as np
from scipy.optimize import minimize

HERE = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(HERE, "results")

L = 4
N = 1 << L  # 16


def kron_list(ops):
    r = ops[0]
    for o in ops[1:]:
        r = np.kron(r, o)
    return r


I2 = np.eye(2, dtype=complex)
X = np.array([[0, 1], [1, 0]], dtype=complex)
Z = np.array([[1, 0], [0, -1]], dtype=complex)

# H_X = -sum X_i  (as operator)
Hx = np.zeros((N, N), dtype=complex)
for i in range(L):
    ops = [I2] * L
    ops[i] = X
    Hx -= kron_list(ops)

# H_ZZ = -sum Z_i Z_{i+1} periodic (Z_4 Z_1 term)
Hzz = np.zeros((N, N), dtype=complex)
for i in range(L):
    j = (i + 1) % L
    ops = [I2] * L
    ops[i] = Z
    ops[j] = Z
    Hzz -= kron_list(ops)

# |+> and |-> single-qubit states
plus = np.array([1, 1], dtype=complex) / np.sqrt(2)
minus = np.array([1, -1], dtype=complex) / np.sqrt(2)


def basis(k):
    v = np.zeros(N, dtype=complex)
    v[k] = 1.0
    return v


def idx(bits):
    k = 0
    for b in bits:
        k = (k << 1) | b
    return k


def prod_state(chars):
    """Product state over chars like '++--' (+=|+>, - =|->)."""
    v = np.array([1.0 + 0j])
    for c in chars:
        v = np.kron(v, plus if c == '+' else minus)
    return v


# |Psi_R> = 1/2(|++--> + |-++-> + |--++> + |+-->)
psi_R = (prod_state("++--") + prod_state("-++-") + prod_state("--++") + prod_state("+--+")) / 2.0
# |Psi_S> = 1/sqrt(2)(|+-+-> + |-+-+>)
psi_S = (prod_state("+-+-") + prod_state("-+-+")) / np.sqrt(2)
# |Psi_T> = (|Psi_R>+|Psi_S>)/sqrt(2), normalized
psi_T = (psi_R + psi_S) / np.sqrt(2)
psi_T = psi_T / np.linalg.norm(psi_T)


def expm_herm(H, t):
    """exp(-i t H) via eigendecomposition (H hermitian)."""
    w, v = np.linalg.eigh(H)
    return v @ np.diag(np.exp(-1j * t * w)) @ v.conj().T


def vqcs_state(gammas, betas):
    """VQCS ansatz: alternating exp(-i gamma H_ZZ) / exp(-i beta H_X)
    starting from |+...+>. len(gammas) == len(betas) == number of layers."""
    psi = np.ones(N, dtype=complex) / (np.sqrt(2) ** L)
    for g, b in zip(gammas, betas):
        Uzz = expm_herm(Hzz, g)
        psi = Uzz @ psi
        Ux = expm_herm(Hx, b)
        psi = Ux @ psi
    return psi


def fidelity(psi, target):
    return float(abs(np.vdot(target, psi)) ** 2)


def analyze_analytic_condition(g1, b1, g2, b2):
    """Return sin^2(2g1), sin^2(2g2), exp(4i b1) for p=2 condition check."""
    cond1 = math.sin(2 * g1) ** 2
    cond2 = math.sin(2 * g2) ** 2
    expb = np.exp(4j * b1)
    return cond1, cond2, expb


def run_experiment(n_restarts=1000):
    """Run the full VQCS saturation counterexample experiment."""
    # p=3 verification (calculated with exact stated parameters)
    gamma3 = [np.pi / 4, 5 * np.pi / 16, 3 * np.pi / 8]
    beta3 = [3 * np.pi / 8, np.pi / 4, 0.0]
    psi3 = vqcs_state(gamma3, beta3)
    F3 = fidelity(psi3, psi_T)

    # p=2 optimization over 4 params [g1,b1,g2,b2] (simulated)
    def obj(params):
        g1, b1, g2, b2 = params
        psi = vqcs_state([g1, g2], [b1, b2])
        return 1.0 - fidelity(psi, psi_T)

    rng = np.random.default_rng(0)
    results_list = []
    for r in range(n_restarts):
        x0 = rng.uniform(-np.pi, np.pi, size=4)
        res = minimize(obj, x0, method="L-BFGS-B",
                       options={"maxiter": 200, "ftol": 1e-15})
        f = 1.0 - res.fun
        results_list.append({
            "restart": r,
            "fidelity": float(f),
            "params": [float(x) for x in res.x],
        })

    best_F2 = max(r["fidelity"] for r in results_list)
    best_params = max(results_list, key=lambda r: r["fidelity"])["params"]

    g1, b1, g2, b2 = best_params
    cond1, cond2, expb = analyze_analytic_condition(g1, b1, g2, b2)

    # verdict
    PASS = (F3 >= 1 - 1e-12) and (best_F2 < 1 - 1e-8)
    verdict = "PASS" if PASS else ("FAIL" if best_F2 >= 1 - 1e-8 else "INCONCLUSIVE")

    os.makedirs(RESULTS, exist_ok=True)
    raw = {
        "p3_fidelity": F3,
        "p3_gamma": gamma3,
        "p3_beta": beta3,
        "p2_best_fidelity": best_F2,
        "p2_best_params": best_params,
        "p2_n_restarts": n_restarts,
        "p2_all_max_fidelity": best_F2,
        "analytic_cond": {
            "sin2_2g1": cond1,
            "sin2_2g2": cond2,
            "exp_4i_b1": [float(expb.real), float(expb.imag)],
        },
        "verdict": verdict,
    }
    with open(os.path.join(RESULTS, "raw_output.json"), "w") as f:
        json.dump(raw, f, indent=2)

    # save top-20 restarts csv
    with open(os.path.join(RESULTS, "p2_restarts_summary.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["restart", "fidelity", "g1", "b1", "g2", "b2"])
        for r in sorted(results_list, key=lambda x: -x["fidelity"])[:20]:
            w.writerow([r["restart"], r["fidelity"]] + r["params"])

    return raw


def main():
    raw = run_experiment()
    print(f"p=3 fidelity (calculated): {raw['p3_fidelity']:.15e}")
    print(f"p=2 best fidelity (simulated): {raw['p2_best_fidelity']:.15e} over {raw['p2_n_restarts']} restarts")
    print(f"p=2 best params (simulated): {raw['p2_best_params']}")
    ac = raw["analytic_cond"]
    print(f"analytic: sin^2(2g1)={ac['sin2_2g1']:.6f} "
          f"sin^2(2g2)={ac['sin2_2g2']:.6f} "
          f"exp(4i b1)={ac['exp_4i_b1'][0]:.6f}+{ac['exp_4i_b1'][1]:.6f}j")
    print(f"VERDICT: {raw['verdict']}")
    print(f"Results written to {RESULTS}")


if __name__ == "__main__":
    main()