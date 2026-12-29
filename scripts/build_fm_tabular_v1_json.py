#!/usr/bin/env python3
"""Aggregate Hetzner Classical + Colab Pro+ Tabular FM benchmarks into data/fm_tabular_v1_data.json.

Strict statistical discipline:
- All p-values and CIs are computed at the DATASET level across the 20 verified OpenML datasets
  (paired Wilcoxon signed-rank test with Holm-Bonferroni correction; zero fold-level pseudoreplication).
- Computes exact 2D Pareto frontier non-dominated masks for (AMCE, score) and (1-WSC90, score)
  across CRPS, Energy beta=0.5, WIS, Log Score, and CDE.
- Preserves exact MCB / DSC / Uncertainty decomposition and all 3 stress regimes
  (stress_bimodal_r_dep_x, stress_heteroscedastic_t3, stress_localized_skew_var).
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from scipy.stats import wilcoxon

ROOT = Path("/Users/vm/Downloads/conformalbenchmark.org")
DATA_DIR = ROOT / "data"

METHOD_META: dict[str, dict[str, str]] = {
    # Tabular Foundation Models (Colab Pro+ GPU)
    "TabPFNv2.5_ZeroShot": {"family": "tfm_raw", "label": "TabPFN v2.5 (Zero-Shot)", "paradigm": "Tabular FM (Raw)", "compute": "GPU Zero-Shot"},
    "TabPFNv2.5_CQR": {"family": "tfm_cp", "label": "TabPFN v2.5 + pyconformal CQR", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    "TabPFNv2.5_DCP": {"family": "tfm_cp", "label": "TabPFN v2.5 + pyconformal DCP", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    "TabPFNv2.5_FT_CRPS": {"family": "tfm_ft", "label": "TabPFN v2.5 (FT: CRPS Head)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabPFNv2.5_FT_Energy05": {"family": "tfm_ft", "label": "TabPFN v2.5 (FT: Energy β=0.5)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabPFNv2.5_FT_LogScore": {"family": "tfm_ft", "label": "TabPFN v2.5 (FT: Log Score)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabPFNv2_ZeroShot": {"family": "tfm_raw", "label": "TabPFN v2 (Zero-Shot)", "paradigm": "Tabular FM (Raw)", "compute": "GPU Zero-Shot"},
    "TabPFNv2_CQR": {"family": "tfm_cp", "label": "TabPFN v2 + pyconformal CQR", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    "TabPFNv2_DCP": {"family": "tfm_cp", "label": "TabPFN v2 + pyconformal DCP", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    "TabPFNv2_FT_CRPS": {"family": "tfm_ft", "label": "TabPFN v2 (FT: CRPS Head)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabPFNv2_FT_Energy05": {"family": "tfm_ft", "label": "TabPFN v2 (FT: Energy β=0.5)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabPFNv2_FT_LogScore": {"family": "tfm_ft", "label": "TabPFN v2 (FT: Log Score)", "paradigm": "Tabular FM (Proper-Score FT)", "compute": "GPU Fine-Tuned"},
    "TabICLv2_ZeroShot": {"family": "tfm_raw", "label": "TabICL v2 (Zero-Shot)", "paradigm": "Tabular FM (Raw)", "compute": "GPU Zero-Shot"},
    "TabICLv2_CQR": {"family": "tfm_cp", "label": "TabICL v2 + pyconformal CQR", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    "TabICLv2_DCP": {"family": "tfm_cp", "label": "TabICL v2 + pyconformal DCP", "paradigm": "Tabular FM + Conformal", "compute": "GPU + 0-Train CP"},
    # Classical & External Conformal Baselines (Hetzner CPU)
    "CatBoost_MQ_Raw": {"family": "gbdt_raw", "label": "CatBoost Multi-Quantile (Raw)", "paradigm": "Classical GBDT (Raw)", "compute": "CPU Tuned"},
    "CatBoost_MQ_CQR": {"family": "gbdt_cp", "label": "CatBoost MQ + pyconformal CQR", "paradigm": "Classical GBDT + Conformal", "compute": "CPU + 0-Train CP"},
    "LightGBM_MQ_Raw": {"family": "gbdt_raw", "label": "LightGBM Multi-Quantile (Raw)", "paradigm": "Classical GBDT (Raw)", "compute": "CPU Tuned"},
    "LightGBM_MQ_CQR": {"family": "gbdt_cp", "label": "LightGBM MQ + pyconformal CQR", "paradigm": "Classical GBDT + Conformal", "compute": "CPU + 0-Train CP"},
    "QuantileForest_Raw": {"family": "rf_raw", "label": "Quantile Forest (Raw)", "paradigm": "Classical Tree (Raw)", "compute": "CPU Tuned"},
    "QuantileForest_CQR": {"family": "rf_cp", "label": "Quantile Forest + pyconformal CQR", "paradigm": "Classical Tree + Conformal", "compute": "CPU + 0-Train CP"},
    "CatBoost_crepes_DiffCPS": {"family": "crepes", "label": "CatBoost + crepes Diff-CPS", "paradigm": "External Residual CPS", "compute": "CPU + crepes"},
    "CatBoost_crepes_MondrianCPS": {"family": "crepes", "label": "CatBoost + crepes Mondrian-CPS", "paradigm": "External Residual CPS", "compute": "CPU + crepes"},
}

SCORE_METRICS = ("crps", "energy_05", "energy_15", "wis", "log_score", "cde")


def pareto_nondominated(xs: list[float], ys: list[float]) -> list[bool]:
    """Return True for points not strictly dominated on (min x, min y)."""
    n = len(xs)
    nd = [True] * n
    for i in range(n):
        for j in range(n):
            if i == j:
                continue
            if xs[j] <= xs[i] and ys[j] <= ys[i] and (xs[j] < xs[i] or ys[j] < ys[i]):
                nd[i] = False
                break
    return nd


def holm_adjust(pvals: list[float]) -> list[float]:
    m = len(pvals)
    order = np.argsort(pvals)
    adj = np.empty(m, dtype=np.float64)
    running = 0.0
    for rank, idx in enumerate(order):
        val = min(1.0, float(pvals[idx]) * (m - rank))
        running = max(running, val)
        adj[idx] = running
    return [round(float(x), 6) for x in adj]


def merge_sources(hetzner_path: Path, colab_path: Path | None) -> tuple[list[dict], dict[str, Any]]:
    h_raw = json.loads(hetzner_path.read_text())
    merged: dict[str, dict] = {}
    for ds in h_raw["datasets"]:
        merged[ds["key"]] = {
            "key": ds["key"],
            "openml_id": ds["openml_id"],
            "name": ds["name"],
            "kind": ds["kind"],
            "n_rows": ds["n_rows"],
            "n_features": ds["n_features"],
            "sha256": ds["sha256"],
            "methods": dict(ds["methods"]),
        }
    provenance: dict[str, Any] = {
        "hetzner_datasets": len(h_raw["datasets"]),
        "hetzner_elapsed_sec": h_raw.get("elapsed_sec"),
        "colab_included": False,
        "colab_gpu": None,
        "tabpfn_version": None,
    }
    if colab_path and colab_path.exists():
        c_raw = json.loads(colab_path.read_text())
        provenance["colab_included"] = True
        provenance["colab_gpu"] = c_raw.get("gpu")
        provenance["tabpfn_version"] = c_raw.get("tabpfn_version")
        provenance["tabpfn_pkg"] = c_raw.get("tabpfn_pkg")
        provenance["tabicl_pkg"] = c_raw.get("tabicl_pkg")
        provenance["colab_elapsed_sec"] = c_raw.get("elapsed_sec")
        for ds in c_raw["datasets"]:
            k = ds["key"]
            assert k in merged, f"Colab dataset {k} missing from Hetzner manifest!"
            assert ds["sha256"] == merged[k]["sha256"], f"SHA mismatch between Hetzner and Colab on {k}!"
            merged[k]["methods"].update(ds["methods"])
    return list(merged.values()), provenance


def build_payload(hetzner_path: Path, colab_path: Path | None, manifest_path: Path) -> dict[str, Any]:
    manifest = json.loads(manifest_path.read_text())
    datasets, prov = merge_sources(hetzner_path, colab_path)
    real_ds = [d for d in datasets if d["kind"] != "stress"]
    stress_ds = [d for d in datasets if d["kind"] == "stress"]
    assert len(real_ds) == 20, f"Expected 20 real datasets, got {len(real_ds)}"
    assert all(d["openml_id"] != 44963 for d in real_ds), "Forbidden OpenML 44963 present!"

    # Common methods across all 20 real datasets
    all_methods = list(real_ds[0]["methods"].keys())
    methods = [m for m in all_methods if all(m in d["methods"] for d in real_ds)]

    # Aggregate leaderboard rows across the 20 real OpenML datasets
    rows = []
    # Reference baseline for dataset-level Wilcoxon + Holm tests: CatBoost_MQ_Raw
    ref_method = "CatBoost_MQ_Raw"
    ref_crps = np.array([d["methods"][ref_method]["crps"] for d in real_ds], dtype=np.float64)
    ref_amce = np.array([d["methods"][ref_method]["amce"] for d in real_ds], dtype=np.float64)

    p_crps_raw, p_amce_raw = [], []
    for m in methods:
        meta = METHOD_META.get(m, {"family": "other", "label": m, "paradigm": "Other", "compute": "Unknown"})
        vals = lambda k: np.array([d["methods"][m][k] for d in real_ds], dtype=np.float64)
        crps_a = vals("crps")
        amce_a = vals("amce")
        if m == ref_method:
            p_c, p_a = 1.0, 1.0
        else:
            try:
                p_c = float(wilcoxon(crps_a, ref_crps).pvalue)
            except ValueError:
                p_c = 1.0
            try:
                p_a = float(wilcoxon(amce_a, ref_amce).pvalue)
            except ValueError:
                p_a = 1.0
        p_crps_raw.append(p_c)
        p_amce_raw.append(p_a)

        # Subset breakdowns: small (n<=1000) vs medium (n>1000)
        small_d = [d for d in real_ds if int(d["n_rows"]) <= 1000]
        med_d = [d for d in real_ds if int(d["n_rows"]) > 1000]
        row = {
            "method": m,
            "label": meta["label"],
            "family": meta["family"],
            "paradigm": meta["paradigm"],
            "compute": meta["compute"],
            "crps": round(float(np.mean(crps_a)), 5),
            "crps_sd": round(float(np.std(crps_a, ddof=1)), 5),
            "energy_05": round(float(np.mean(vals("energy_05"))), 5),
            "energy_15": round(float(np.mean(vals("energy_15"))), 5),
            "wis": round(float(np.mean(vals("wis"))), 5),
            "log_score": round(float(np.mean(vals("log_score"))), 5),
            "cde": round(float(np.mean(vals("cde"))), 5),
            "mcb": round(float(np.mean(vals("mcb"))), 5),
            "dsc": round(float(np.mean(vals("dsc"))), 5),
            "uncertainty": round(float(np.mean(vals("uncertainty"))), 5),
            "amce": round(float(np.mean(amce_a)), 5),
            "amce_sd": round(float(np.std(amce_a, ddof=1)), 5),
            "wsc90": round(float(np.mean(vals("wsc90"))), 5),
            "cov90": round(float(np.mean(vals("cov90"))), 5),
            "cov95": round(float(np.mean(vals("cov95"))), 5),
            "width90": round(float(np.mean(vals("width90"))), 5),
            "pit_ks": round(float(np.mean(vals("pit_ks"))), 5),
            "pit_w1": round(float(np.mean(vals("pit_w1"))), 5),
            "wall_sec": round(float(np.mean(vals("wall_sec"))), 2),
            "small_crps": round(float(np.mean([d["methods"][m]["crps"] for d in small_d])), 5),
            "small_amce": round(float(np.mean([d["methods"][m]["amce"] for d in small_d])), 5),
            "medium_crps": round(float(np.mean([d["methods"][m]["crps"] for d in med_d])), 5),
            "medium_amce": round(float(np.mean([d["methods"][m]["amce"] for d in med_d])), 5),
            "wins_vs_ref_crps": int(np.sum(crps_a < ref_crps)),
            "wins_vs_ref_amce": int(np.sum(amce_a < ref_amce)),
            "pareto": {},
        }
        rows.append(row)

    p_crps_holm = holm_adjust(p_crps_raw)
    p_amce_holm = holm_adjust(p_amce_raw)
    for idx, row in enumerate(rows):
        row["p_crps_holm_vs_cbraw"] = p_crps_holm[idx]
        row["p_amce_holm_vs_cbraw"] = p_amce_holm[idx]

    # Exact 2D Pareto Frontier masks for every (x_axis, y_score) pair
    amce_vec = [r["amce"] for r in rows]
    wsc_err_vec = [max(0.0, 0.90 - r["wsc90"]) for r in rows]
    for metric in SCORE_METRICS:
        y_vec = [r[metric] for r in rows]
        nd_amce = pareto_nondominated(amce_vec, y_vec)
        nd_wsc = pareto_nondominated(wsc_err_vec, y_vec)
        for idx, row in enumerate(rows):
            row["pareto"][f"amce__{metric}"] = bool(nd_amce[idx])
            row["pareto"][f"wsc90__{metric}"] = bool(nd_wsc[idx])

    # Sort leaderboard by CRPS ascending
    rows.sort(key=lambda r: r["crps"])

    # Build stress-suite payload
    stress_out = {}
    for s in stress_ds:
        s_rows = []
        for m in methods:
            if m not in s["methods"]:
                continue
            meta = METHOD_META.get(m, {"family": "other", "label": m, "paradigm": "Other", "compute": "Unknown"})
            rec = dict(s["methods"][m])
            rec.update({"method": m, "label": meta["label"], "family": meta["family"], "paradigm": meta["paradigm"]})
            s_rows.append(rec)
        s_rows.sort(key=lambda r: r["crps"])
        stress_out[s["key"]] = {
            "key": s["key"],
            "name": s["name"],
            "n_rows": s["n_rows"],
            "n_features": s["n_features"],
            "sha256": s["sha256"],
            "rows": s_rows,
        }

    # Compact per-dataset matrix for interactive drilldown
    per_dataset = []
    for d in real_ds:
        per_dataset.append({
            "key": d["key"],
            "openml_id": d["openml_id"],
            "name": d["name"],
            "kind": d["kind"],
            "n_rows": d["n_rows"],
            "n_features": d["n_features"],
            "sha256": d["sha256"][:16],
            "methods": {
                m: {
                    "crps": d["methods"][m]["crps"],
                    "energy_05": d["methods"][m]["energy_05"],
                    "wis": d["methods"][m]["wis"],
                    "log_score": d["methods"][m]["log_score"],
                    "amce": d["methods"][m]["amce"],
                    "wsc90": d["methods"][m]["wsc90"],
                    "mcb": d["methods"][m]["mcb"],
                    "dsc": d["methods"][m]["dsc"],
                }
                for m in methods
            },
        })

    manifest_sha = hashlib.sha256(manifest_path.read_bytes()).hexdigest()[:16]
    return {
        "schema_version": "fm_tabular_v1.0",
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "manifest": {
            "n_real_datasets": len(real_ds),
            "n_small_datasets": sum(1 for d in real_ds if int(d["n_rows"]) <= 1000),
            "n_medium_datasets": sum(1 for d in real_ds if int(d["n_rows"]) > 1000),
            "n_stress_regimes": len(stress_ds),
            "excluded_corrupted_openml_ids": manifest.get("excluded_openml_ids", [44963]),
            "manifest_sha256": manifest_sha,
            "cv_protocol": "5-fold CV x 3 seeds (15 folds/dataset), fold-level AMCE over {20,40,60,80,90,95}%",
            "inference_protocol": "Dataset-level paired Wilcoxon signed-rank + Holm-Bonferroni across n=20 OpenML datasets (zero fold pseudoreplication)",
            "scoring_engine": "pyconformal.scoring (NumPy-only core)",
            "provenance": prov,
        },
        "leaderboard": rows,
        "stress_regimes": stress_out,
        "per_dataset": per_dataset,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--hetzner", type=Path, default=DATA_DIR / "hetzner_classical_summary.json")
    ap.add_argument("--colab", type=Path, default=DATA_DIR / "colab_tfm_summary.json")
    ap.add_argument("--manifest", type=Path, default=DATA_DIR / "fm_tabular_manifest.json")
    ap.add_argument("--out", type=Path, default=DATA_DIR / "fm_tabular_v1_data.json")
    args = ap.parse_args()
    colab_p = args.colab if args.colab.exists() else None
    payload = build_payload(args.hetzner, colab_p, args.manifest)
    args.out.write_text(json.dumps(payload, indent=2))
    print(f"WROTE {args.out} ({args.out.stat().st_size:,} bytes) | methods={len(payload['leaderboard'])} | colab={payload['manifest']['provenance']['colab_included']}")
    for r in payload["leaderboard"]:
        pf = "PARETO" if r["pareto"]["amce__crps"] else "      "
        print(f"  {r['method']:28s} CRPS={r['crps']:.4f} AMCE={r['amce']:.4f} WIS={r['wis']:.4f} NLL={r['log_score']:.4f} MCB={r['mcb']:.4f} DSC={r['dsc']:.4f} [{pf}]")


if __name__ == "__main__":
    main()
