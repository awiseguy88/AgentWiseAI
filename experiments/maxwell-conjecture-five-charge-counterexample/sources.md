# Sources — Maxwell Conjecture Counterexample: Five-Point-Charge Configuration with 24 Non-Degenerate Critical Points

## Primary Source

- **P. Arathoon, G. Ball & M. D. Kvalheim, "The Maxwell Conjecture is False", arXiv:2607.27197v1 [physics.class-ph], 2026.** https://arxiv.org/abs/2607.27197 (HTML https://arxiv.org/html/2607.27197v1). DOI 10.48550/arXiv.2607.27197.
  Constructs an explicit counterexample to Maxwell's conjecture for n = 5 point charges: the electrostatic potential of the five-charge configuration (three unit charges at the vertices of an equilateral triangle plus two small axial charges of strength q_ε = (3/4)ε³ − (5/32)ε⁵ at z = ±ε) has at least 24 non-degenerate critical points for all sufficiently small ε > 0, exceeding Maxwell's bound (5−1)² = 16. The triangular 3-charge configuration V_△ has exactly 4 critical points (1 central, 3 edge); adding the axial charges makes the central equilibrium bifurcate into 21 critical points of the limiting polynomial Φ₀, while the 3 edge equilibria persist. Remark 2 reports the Morse-index split among the ≥ 24 points: 10 of index 1 and 14 of index 2.

## Concept / Model

Maxwell's conjecture (1873): the electrostatic potential of n point charges has at most (n−1)² non-degenerate critical points. Trivially achieved for n = 2; unknown even for n = 3 (except for equal charges).

This experiment reproduces the n = 5 counterexample numerically:

Electrostatic potential (dimensionless, triangle side length = 1):

    V_ε(x) = Σ_{i=1}^{5} q_i / |x − a_i|

Charges and positions:
- a₁ = (1, 0, 0),              q₁ = 1
- a₂ = (−1/2,  √3/2, 0),       q₂ = 1
- a₃ = (−1/2, −√3/2, 0),       q₃ = 1
- a₄ = (0, 0,  ε),             q₄ = q_ε = (3/4) ε³ − (5/32) ε⁵
- a₅ = (0, 0, −ε),             q₅ = q_ε

For ε = 0 this reduces to the triangular 3-charge configuration V_△
with exactly 4 critical points (1 central index-1, 3 edge index-2).

For small ε > 0 the central point bifurcates into 21 critical points while
the 3 edge equilibria persist, giving ≥ 24 non-degenerate critical points:
10 of Morse index 1 and 14 of Morse index 2 (Arathoon, Ball & Kvalheim 2026,
Remark 2). Maxwell's bound for n = 5 is (5−1)² = 16, so ≥ 24 is a counterexample.

## Evidence Gap

- No code or data released with the paper (arXiv "Code, Data and Media" lists no links).
- No independent computational reproduction of the critical-point count, non-degeneracy, or Morse-index split for small ε.

## Constants and Conventions

- Triangle side length = 1 (unit charges = 1).
- Charges a₁, a₂, a₃ at unit distance from origin in the xy-plane.
- q_ε = (3/4) ε³ − (5/32) ε⁵.
- Coordinates, charge and potential are dimensionless.
- Control case ε = 0: q_ε = 0, triangular 3-charge configuration V_△.

## Notes

- All computations are performed in software only (Python + NumPy + SciPy); no physical measurement.
- Results are labeled **calculated** (control case, deterministic root-finding) and **simulated** (ε > 0, numerical search over random seeds).