# Sources

## Primary
- **Jiang, E. (2026)** — *A counterexample to the Ho-Hsieh VQCS saturation conjecture*.
  - arXiv: 2611.31308 [quant-ph]
  - DOI: 10.48550/arXiv:2611.31308
  - URL: https://arxiv.org/abs/2611.31308 (HTML: https://arxiv.org/html/2611.31308v1)
  - Relevance: Defines 4-qubit states |Psi_R>, |Psi_S>, target |Psi_T>, proves |Psi_T> not preparable with p=2 VQCS layers (free-fermion pseudospin reduction yields contradictory conditions sin^2(2gamma1)=sin^2(2gamma2)=1 plus exp(4i beta1)=1 and =-1), while 3 layers suffice with gamma=(pi/4, 5pi/16, 3pi/8), beta=(3pi/8, pi/4, 0).

## Supporting
- **Ho, W. W. & Hsieh, T. H. (2019)** — *Efficient variational simulation of non-trivial quantum states*, SciPost Physics 6(3), 029.
  - Relevance: Introduces VQCS ansatz: alternating layers of exp(-i gamma H_ZZ) and exp(-i beta H_X) on |+...+> with H_X = -sum X_i, H_ZZ = -sum Z_i Z_{i+1} (periodic), for preparing TFIM ground states. Conjectures (strong form) that for even L, any state preparable by VQCS with p>=1 layers can also be prepared with L/2 layers.

All numerical results in this experiment are labeled **simulated** (numerical optimization) or **calculated** (closed-form fidelity with stated parameters) as indicated in outputs.
