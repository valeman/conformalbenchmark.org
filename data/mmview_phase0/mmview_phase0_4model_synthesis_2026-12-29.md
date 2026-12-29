# MMView Conformal Track — Phase 0 4-Model Pilot Synthesis (`2026-12-29`)

**Status:** **100% COMPLETE (`1,656` verified runs + `216` shift audits; `0` dropped folds)**  
- **CPU Runner (`CatBoost`, `LightGBM`):** `828` runs + `108` shift audits (`10,656s` wall on Hetzner CPU) — `mmview_phase0_cpu_runs.csv`
- **GPU Runner (`TabICLv2`, `TabPFNv2`):** `828` runs + `108` shift audits (`8,111.8s` wall on Colab Pro+ NVIDIA L4; `~6.66` CU for resumed run; runtime disconnected & deleted, `0` active sessions) — `mmview_phase0_colab_runs.csv`
- **Merged Dataset:** `mmview_phase0_combined_4models_runs.csv` (`1,656` rows), `mmview_phase0_combined_4models_shift.csv` (`216` rows)
- **Datasets (6 Official MulTaBench Splits × 6 Folds = 36 Dataset-Folds, `100.0%` key hit rate, `0%` LoRA test leakage):**
  - Regression: `core-text-reg-babies-prices`, `core-text-reg-book-price`, `core-img-reg-amazon-bestseller`
  - Classification: `core-text-cls-product-sentiment` (4-class), `core-img-cls-hateful-meme` (binary), `core-img-cls-glaucoma-smdg` (3-class)

---

## 1. Regression Summary (Mean Across 3 Datasets × 6 Folds = 18 Folds/Cell)

| Model | Regime | Wrapper | Cov90 | Cov95 | NormWidth90 | NormCRPS | NormWIS | AMCE | WSC90 |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| **CatBoost** | `CrossFit_2Half` | `SplitCP` | 0.9071 | 0.9525 | 2.0614 | 0.3485 | 0.2432 | 0.0143 | 0.7408 |
| **CatBoost** | `MMView4` | `SplitCP` | 0.8830 | 0.9432 | 1.7002 | 0.3156 | 0.2209 | 0.0232 | 0.6528 |
| **CatBoost** | `MMView4` | **`Multiview_Std`** | 0.8763 | 0.9371 | 1.8305 | 0.3131 | 0.2186 | 0.0296 | **0.7146** |
| **CatBoost** | `MMView8` | `SplitCP` | 0.8664 | 0.9294 | 1.5778 | 0.3091 | 0.2178 | 0.0402 | 0.6421 |
| **CatBoost** | `MMView8` | **`Multiview_Std`** | 0.8724 | 0.9340 | 1.7201 | 0.3036 | 0.2112 | 0.0332 | **0.7357** |
| **LightGBM** | `CrossFit_2Half` | `SplitCP` | 0.9105 | 0.9551 | 2.0588 | 0.3425 | 0.2396 | 0.0159 | 0.7514 |
| **LightGBM** | `MMView4` | `SplitCP` | 0.8846 | 0.9425 | 1.6645 | 0.3061 | 0.2154 | 0.0223 | 0.6549 |
| **LightGBM** | `MMView4` | **`Multiview_Std`** | 0.8805 | 0.9397 | 1.7635 | 0.3008 | 0.2096 | 0.0277 | **0.7263** |
| **LightGBM** | `MMView8` | `SplitCP` | 0.8666 | 0.9293 | 1.5435 | 0.3008 | 0.2130 | 0.0375 | 0.6385 |
| **LightGBM** | `MMView8` | **`Multiview_Std`** | 0.8767 | 0.9340 | 1.6603 | 0.2928 | 0.2036 | 0.0316 | **0.7492** |
| **TabICLv2** | `CrossFit_2Half` | `SplitCP` | 0.9107 | 0.9564 | 1.7614 | 0.2901 | 0.2049 | 0.0153 | 0.7570 |
| **TabICLv2** | `MMView4` | `SplitCP` | 0.8863 | 0.9430 | 1.4991 | 0.2729 | 0.1938 | 0.0214 | 0.6781 |
| **TabICLv2** | `MMView4` | **`Multiview_Std`** | 0.8879 | 0.9420 | 1.7620 | **0.2684** | 0.1906 | 0.0202 | **0.7405** |
| **TabICLv2** | `MMView8` | `SplitCP` | 0.8720 | 0.9313 | 1.4388 | 0.2763 | 0.1967 | 0.0343 | 0.6470 |
| **TabICLv2** | `MMView8` | **`Multiview_Std`** | 0.8867 | 0.9438 | 1.7074 | 0.2690 | **0.1899** | 0.0236 | **0.7515** |
| **TabPFNv2** | `CrossFit_2Half` | `SplitCP` | 0.9054 | 0.9542 | 1.8823 | 0.3185 | 0.2235 | 0.0119 | 0.7431 |
| **TabPFNv2** | `MMView4` | `SplitCP` | 0.8830 | 0.9411 | 1.5963 | 0.2976 | 0.2098 | 0.0232 | 0.6497 |
| **TabPFNv2** | `MMView4` | **`Multiview_Std`** | 0.8829 | 0.9399 | 1.8939 | 0.2971 | 0.2103 | 0.0262 | **0.7172** |
| **TabPFNv2** | `MMView8` | `SplitCP` | 0.8652 | 0.9311 | 1.4961 | 0.2968 | 0.2103 | 0.0400 | 0.6222 |
| **TabPFNv2** | `MMView8` | **`Multiview_Std`** | 0.8780 | 0.9365 | 1.7666 | 0.2924 | 0.2057 | 0.0299 | **0.7375** |

## 2. Classification Summary (Best Regimes, Mean Across 3 Datasets × 6 Folds)

| Model | Regime | Wrapper | Cov90 | AvgSetSize | Accuracy | LogLoss | Brier |
|---|---|---|---:|---:|---:|---:|---:|
| **CatBoost** | `MMView4` | `Multiview_APS` | 0.8951 | 1.2739 | 0.8318 | 0.4050 | 0.2414 |
| **CatBoost** | `MMView4` | `Multiview_LAC` | 0.8915 | 1.1527 | 0.8318 | 0.4050 | 0.2414 |
| **LightGBM** | `MMView4` | `Multiview_APS` | 0.8939 | 1.2224 | 0.8297 | 0.5659 | 0.2537 |
| **LightGBM** | `MMView4` | **`Multiview_APS_VennAbers`** | 0.8939 | 1.2224 | 0.8300 | **0.4103** | **0.2443** |
| **TabICLv2** | `MMView4` | **`Multiview_APS`** | **0.8967** | 1.2580 | **0.8392** | **0.3868** | **0.2306** |
| **TabICLv2** | `MMView4` | **`Multiview_LAC`** | 0.8918 | **1.1295** | **0.8392** | **0.3868** | **0.2306** |
| **TabPFNv2** | `MMView4` | `Multiview_APS` | 0.8957 | 1.2750 | 0.8337 | 0.3984 | 0.2382 |
| **TabPFNv2** | `MMView4` | `Multiview_LAC` | 0.8924 | 1.1462 | 0.8337 | 0.3984 | 0.2382 |

## 3. Four Headline Scientific Takeaways (Ready for Core 40 Scaling)
1. **Universal `Multiview_Std` Victory Across All 4 Model Families:** On `MMView8`, `pyconformal`'s `Multiview_Std` improves conditional worst-slab coverage (`WSC90`) by **`+9.36` to `+11.53` pp** across every single model (`CatBoost +9.36pp`, `LightGBM +11.07pp`, `TabICLv2 +10.45pp`, `TabPFNv2 +11.53pp`) while **simultaneously** cutting `AMCE` (`-15.7%` to `-31.2%`) and improving proper scoring rules (`norm_CRPS` & `norm_WIS`) on **4/4 models**.
2. **Hidden Label-Conditional LoRA Shift Invisible to Standard $P(X)$ Shift Tests:** Across all `216` two-sample $E$-space audits (`frozen_view0`, `mmview4_mean`, `tuned_view0`), classifier shift AUC sits at **`0.5014–0.5050` (`0/216` flagged)**, yet naive `SplitCP` on `MMView8` undercovers universally (`86.52%–87.20%` vs `90%`; `AMCE` `2.2×–3.4×` worse than `CrossFit_2Half`).
3. **`TabICLv2` Leads Overall on Both Regression & Classification:** `TabICLv2 + MMView4/MMView8 + Multiview_Std` achieves the best `norm_CRPS` (`0.2684`), best `norm_WIS` (`0.1899`), and best classification accuracy (`83.92%`), Log Loss (`0.3868`), Brier (`0.2306`), and set size (`1.1295` with `LAC`).
4. **Empirical Validation of MCB–DSC Selective Recalibration (`P09`):** `Multiview_APS_VennAbers` slashes overconfident `LightGBM` Log Loss by **`-27.5%`** (`0.5659 -> 0.4103` on `MMView4`), whereas already well-calibrated foundation models (`TabICLv2`, `TabPFNv2`) keep lower Log Loss without isotonic distortion (`0.3868` vs `0.3915`).
