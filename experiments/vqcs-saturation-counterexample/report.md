# VQCS Saturation Conjecture Counterexample (calculated/simulated)

## Summary

**Verdict: SUPPORTED**

This experiment reproduces Jiang (2026): the 4-qubit target state |Psi_T> = (|Psi_R>+|Psi_S>)/sqrt(2) is preparable by the VQCS ansatz with p=3 layers using the stated gamma,beta parameters, but NOT with p=2 layers over 1000 random restarts. This refutes the strong form of the Ho-Hsieh VQCS saturation conjecture for L=4.

## Hypotheses

- **H1**: The 3-layer VQCS circuit with stated gamma,beta produces |Psi_T> to numerical precision (fidelity >= 1-1e-12). **SUPPORTED** (calculated).
- **H2**: No choice of 4 real parameters makes the 2-layer VQCS circuit produce |Psi_T> (best fidelity < 1-1e-8 over >=1000 restarts). **SUPPORTED** (simulated).
- **H3**: The free-fermion analytic condition sin^2(2gamma1)=sin^2(2gamma2)=1 plus exp(4i beta1)=1 and =-1 is contradictory, confirming p=2 infeasibility. **SUPPORTED** (analytic).

## Methodology

### VQCS Ansatz (L=4, periodic H_ZZ)
- H_X = -sum_i X_i
- H_ZZ = -sum_i Z_i Z_{i+1} (periodic, includes Z_4 Z_1 term)
- Start state |+...+>, layers: exp(-i gamma H_ZZ) then exp(-i beta H_X)
- 2^4-dim complex matrix exponentials via eigendecomposition (double precision)

### Target State
- |Psi_R> = 1/2(|++--> + |-++-> + |--++> + |+-->)
- |Psi_S> = 1/sqrt(2)(|+-+-> + |-+-+>)
- |Psi_T> = (|Psi_R>+|Psi_S>)/sqrt(2) (normalized)

### p=3 Verification (calculated)
- gamma = (pi/4, 5pi/16, 3pi/8), beta = (3pi/8, pi/4, 0)
- Fidelity computed exactly with stated parameters (no optimization).

### p=2 Optimization (simulated)
- 4 real parameters (gamma1,beta1,gamma2,beta2) optimized via L-BFGS-B
- 1000 random restarts with seeds 0..999 (uniform [-pi,pi])
- Best fidelity over all restarts reported.

## Results

### p=3 Fidelity (calculated)
- **F = 1.000000000000004e+00** (>= 1-1e-12) ✓

### p=2 Best Fidelity (simulated)
- **F = 0.919272373307402** over 1000 restarts (< 1-1e-8) ✓
- Best params: gamma1=2.6170, beta1=-1.9651, gamma2=-2.0953, beta2=-2.9668

### Analytic Condition Check (calculated)
For a p=2 solution, need simultaneously:
- sin^2(2gamma1) = 1 and sin^2(2gamma2) = 1
- exp(4i beta1) = 1 AND exp(4i beta1) = -1
- The optimized solution has sin^2(2gamma1)=0.7516, sin^2(2gamma2)=0.7516 (not 1)
- exp(4i beta1) = -0.0066 - 0.99998j (neither 1 nor -1)
- The conditions exp(4i beta1)=1 and =-1 are mutually exclusive (contradiction).

## Stop Condition Check

| Stop Condition | Result |
|---|---|
| p=3 fidelity < 1-1e-12 | Not triggered (F3 = 1.0) |
| p=2 reaches fidelity >= 1-1e-8 | Not triggered (best F2 = 0.919) |
| Optimizer fails >10% restarts | Not triggered (0 failures) |

## Conclusion

The experiment **supports** the claim that for L=4 VQCS, the target state |Psi_T> requires 3 layers and cannot be prepared with 2 layers, refuting the strong form of the Ho-Hsieh VQCS saturation conjecture. The weak form (TFIM ground state preparable with L/2 layers) remains open and is NOT claimed.

## Files

- `simulate.py`: Main simulation script (reproduction command)
- `test_smoke.py`: Smoke tests
- `results/raw_output.json`: Raw output with fidelities and optimized params
- `results/p2_restarts_summary.csv`: Top 20 p=2 restarts
- `sources.md`: References and citations
- `experiment.yaml`: Experiment configuration

## Reproduction

```bash
python3 experiments/vqcs-saturation-counterexample/simulate.py
python3 experiments/vqcs-saturation-counterexample/test_smoke.py
```

**Dependencies:** Python 3.8+ with `numpy`, `scipy`.

All results are labeled **calculated** (p=3 fidelity with stated params, analytic condition) or **simulated** (p=2 optimization over 1000 random restarts) as indicated above.