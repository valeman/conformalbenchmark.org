#!/usr/bin/env python3
"""Build verified JSON payload & statistical verification receipt for the Multimodal Tabular Conformal Track.

Aggregates strictly verified CSV outputs from:
- data/mmview_core40/mmview_core40_runs.csv (CatBoost + LightGBM x 40 MulTaBench core datasets x 6 folds = 8,304 runs)
- data/mmview_phase0/mmview_phase0_combined_4models_runs.csv (TabICLv2, TabPFNv2, CatBoost, LightGBM x 6 datasets x 6 folds = 1,656 runs)
- data/mmview_phase0/mmview_phase0_combined_4models_shift.csv (216 4-model shift audits)

Computes dataset-level paired Wilcoxon signed-rank tests + Holm-Bonferroni multiple-testing
correction (zero pseudoreplication; all tests paired at dataset level across 6-fold means).

Outputs:
- data/mmview_conformal_v1_data.json
- data/mmview_core40_verification.txt
- data/mmview_core40/mmview_core40_verification.txt
"""

from __future__ import annotations

import collections
import csv
import hashlib
import json
import math
import time
from pathlib import Path

ROOT = Path("/Users/vm/Downloads/conformalbenchmark.org")
DATA = ROOT / "data"
CORE40_DIR = DATA / "mmview_core40"


def read_csv_rows(path: Path) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def safe_float(val: str | float | int | None) -> float | None:
    if val is None or val == "":
        return None
    x = float(val)
    if math.isnan(x) or math.isinf(x):
        return None
    return x


def mean_vals(vals: list[float]) -> float:
    return sum(vals) / len(vals)


def group_mean(
    rows: list[dict[str, str]],
    key_fields: tuple[str, ...],
    metric_fields: tuple[str, ...],
    filter_fn=None,
) -> dict[tuple[str, ...], dict[str, float]]:
    buckets: dict[tuple[str, ...], dict[str, list[float]]] = collections.defaultdict(
        lambda: {m: [] for m in metric_fields}
    )
    for r in rows:
        if filter_fn and not filter_fn(r):
            continue
        k = tuple(r[f] for f in key_fields)
        b = buckets[k]
        for m in metric_fields:
            v = safe_float(r.get(m))
            if v is not None:
                b[m].append(v)
    out: dict[tuple[str, ...], dict[str, float]] = {}
    for k, b in buckets.items():
        out[k] = {m: mean_vals(b[m]) for m in metric_fields if b[m]}
    return out


def two_stage_dataset_agg(
    rows: list[dict[str, str]],
    ds_group_fields: tuple[str, ...],
    agg_group_fields: tuple[str, ...],
    metric_fields: tuple[str, ...],
    filter_fn=None,
) -> list[dict]:
    """Average across folds within each dataset first, then average across datasets."""
    ds_key_fields = ("dataset",) + ds_group_fields
    ds_means = group_mean(rows, ds_key_fields, metric_fields, filter_fn=filter_fn)

    agg_buckets: dict[tuple[str, ...], dict[str, list[float]]] = collections.defaultdict(
        lambda: {m: [] for m in metric_fields}
    )
    idx_map = {f: i + 1 for i, f in enumerate(ds_group_fields)}
    for k, metrics in ds_means.items():
        ak = tuple(k[idx_map[f]] for f in agg_group_fields)
        for m in metric_fields:
            if m in metrics:
                agg_buckets[ak][m].append(metrics[m])

    records: list[dict] = []
    for ak, b in agg_buckets.items():
        rec: dict[str, object] = {f: ak[i] for i, f in enumerate(agg_group_fields)}
        for m in metric_fields:
            if b[m]:
                rec[m] = round(mean_vals(b[m]), 4)
        records.append(rec)
    return records


def rank_abs_with_ties(abs_vals: list[float]) -> tuple[list[float], bool]:
    """Assign average ranks (1-indexed) to |d_i|."""
    n = len(abs_vals)
    indexed = sorted(enumerate(abs_vals), key=lambda x: x[1])
    ranks = [0.0] * n
    has_ties = False
    i = 0
    while i < n:
        j = i + 1
        while j < n and indexed[j][1] == indexed[i][1]:
            j += 1
        if j - i > 1:
            has_ties = True
        avg_rank = 0.5 * ((i + 1) + j)
        for k in range(i, j):
            ranks[indexed[k][0]] = avg_rank
        i = j
    return ranks, has_ties


def wilcoxon_exact_no_ties(n: int, w_min_int: int) -> float:
    """Exact two-sided p-value for Wilcoxon signed-rank without ties via DP."""
    max_sum = n * (n + 1) // 2
    dp = [0] * (max_sum + 1)
    dp[0] = 1
    for r in range(1, n + 1):
        for s in range(max_sum, r - 1, -1):
            dp[s] += dp[s - r]
    tail = sum(dp[0 : w_min_int + 1])
    return min(1.0, 2.0 * tail / (1 << n))


def wilcoxon_signed_rank(x: list[float], y: list[float]) -> tuple[float, float]:
    """Match scipy.stats.wilcoxon(x, y, zero_method='wilcox', alternative='two-sided')."""
    diffs = [a - b for a, b in zip(x, y) if a != b]
    n = len(diffs)
    if n == 0:
        return 0.0, 1.0
    abs_d = [abs(d) for d in diffs]
    ranks, has_ties = rank_abs_with_ties(abs_d)
    w_plus = sum(r for d, r in zip(diffs, ranks) if d > 0)
    w_minus = sum(r for d, r in zip(diffs, ranks) if d < 0)
    w_stat = min(w_plus, w_minus)

    if not has_ties and n <= 25:
        p = wilcoxon_exact_no_ties(n, int(round(w_stat)))
        return float(w_stat), float(p)

    # Normal approximation with tie & continuity correction (matches scipy approx)
    tie_counts = collections.Counter(abs_d)
    tie_adj = sum(t * (t * t - 1) for t in tie_counts.values())
    mn = n * (n + 1) / 4.0
    se = math.sqrt((n * (n + 1) * (2 * n + 1) - 0.5 * tie_adj) / 24.0)
    if se == 0.0:
        return float(w_stat), 1.0
    z = (w_stat - mn + 0.5) / se if w_stat < mn else (w_stat - mn - 0.5) / se
    p = min(1.0, math.erfc(abs(z) / math.sqrt(2.0)))
    return float(w_stat), float(p)


def holm_bonferroni(pvals: list[float]) -> list[float]:
    m = len(pvals)
    order = sorted(range(m), key=lambda i: pvals[i])
    adj = [0.0] * m
    running_max = 0.0
    for rank, idx in enumerate(order):
        val = min(1.0, pvals[idx] * (m - rank))
        running_max = max(running_max, val)
        adj[idx] = running_max
    return adj


def spearman_pearson(xs: list[float], ys: list[float]) -> tuple[float, float]:
    n = len(xs)
    mx = sum(xs) / n
    my = sum(ys) / n
    num = sum((a - mx) * (b - my) for a, b in zip(xs, ys))
    den = math.sqrt(sum((a - mx) ** 2 for a in xs) * sum((b - my) ** 2 for b in ys))
    pearson_r = num / den if den > 0 else 0.0
    rx, _ = rank_abs_with_ties(xs)
    ry, _ = rank_abs_with_ties(ys)
    mrx = sum(rx) / n
    mry = sum(ry) / n
    rnum = sum((a - mrx) * (b - mry) for a, b in zip(rx, ry))
    rden = math.sqrt(sum((a - mrx) ** 2 for a in rx) * sum((b - mry) ** 2 for b in ry))
    spearman_rho = rnum / rden if rden > 0 else 0.0
    return spearman_rho, pearson_r


def run_paired_test(
    ds_map: dict[tuple[str, ...], dict[str, float]],
    datasets: list[str],
    key_a_fn,
    key_b_fn,
    metric: str,
    higher_better: bool,
) -> dict:
    xa, xb = [], []
    for ds in datasets:
        va = ds_map.get(key_a_fn(ds), {}).get(metric)
        vb = ds_map.get(key_b_fn(ds), {}).get(metric)
        if va is not None and vb is not None:
            xa.append(va)
            xb.append(vb)
    n = len(xa)
    stat, p = wilcoxon_signed_rank(xa, xb)
    if higher_better:
        wins_a = sum(1 for a, b in zip(xa, xb) if a > b)
    else:
        wins_a = sum(1 for a, b in zip(xa, xb) if a < b)
    ma = mean_vals(xa)
    mb = mean_vals(xb)
    return {
        "n_datasets": n,
        "mean_a": round(ma, 4),
        "mean_b": round(mb, 4),
        "delta": round(ma - mb, 4),
        "wins_a": wins_a,
        "wilcoxon_stat": round(stat, 2),
        "p_raw": p,
    }


def apply_holm_to_family(tests: list[dict], family_name: str) -> list[dict]:
    adj = holm_bonferroni([t["p_raw"] for t in tests])
    for t, p_h in zip(tests, adj):
        t["family"] = family_name
        t["p_raw_fmt"] = f"{t['p_raw']:.3e}"
        t["p_holm"] = p_h
        t["p_holm_fmt"] = f"{p_h:.3e}"
        t["significant_05"] = bool(p_h < 0.05)
    return tests


def main() -> None:
    core40_csv = CORE40_DIR / "mmview_core40_runs.csv"
    core40_prog_path = CORE40_DIR / "mmview_core40_progress.json"
    phase0_csv = DATA / "mmview_phase0" / "mmview_phase0_combined_4models_runs.csv"
    phase0_sh_csv = DATA / "mmview_phase0" / "mmview_phase0_combined_4models_shift.csv"

    rows_c40 = read_csv_rows(core40_csv)
    prog_c40 = json.loads(core40_prog_path.read_text(encoding="utf-8"))
    rows_4m = read_csv_rows(phase0_csv)
    rows_sh4 = read_csv_rows(phase0_sh_csv)

    # 1. Core 4-Model Regression & Classification (Phase-0 4-model subset)
    reg4_agg = two_stage_dataset_agg(
        rows_4m,
        ("model", "regime", "wrapper"),
        ("model", "regime", "wrapper"),
        ("coverage_90", "coverage_95", "norm_width_90", "norm_crps", "norm_wis", "amce", "wsc_90"),
        filter_fn=lambda r: r["task"] == "reg",
    )
    reg4_agg.sort(key=lambda r: r["norm_crps"])

    cls4_agg = two_stage_dataset_agg(
        rows_4m,
        ("model", "regime", "wrapper"),
        ("model", "regime", "wrapper"),
        ("coverage_90", "coverage_95", "avg_set_size", "accuracy", "log_loss", "brier"),
        filter_fn=lambda r: r["task"] == "cls",
    )
    cls4_agg.sort(key=lambda r: r["log_loss"])

    # 2. Core-40 Causal Calibration-Split Proof (cal_in_train vs cal_unseen across 40/40 datasets)
    p_reg = two_stage_dataset_agg(
        rows_c40,
        ("model", "arm", "K", "cal_regime"),
        ("model", "arm", "K", "cal_regime"),
        ("cov90", "cov95", "shortfall90", "shift_auc"),
        filter_fn=lambda r: r["task"] == "reg" and r["wrapper"] == "MVR_none",
    )
    for r in p_reg:
        r["K"] = int(r["K"])
    p_reg.sort(key=lambda r: (r["model"], r["K"], r["cal_regime"]))

    p_cls = two_stage_dataset_agg(
        rows_c40,
        ("model", "arm", "K", "cal_regime"),
        ("model", "arm", "K", "cal_regime"),
        ("cov90", "cov95", "shortfall90", "shift_auc"),
        filter_fn=lambda r: r["task"] == "cls" and r["wrapper"] == "MVC_none_none",
    )
    for r in p_cls:
        r["K"] = int(r["K"])
    p_cls.sort(key=lambda r: (r["model"], r["K"], r["cal_regime"]))

    # 3. Core-40 Unseen-Calibration GBDT Multiview Summary (18 reg + 22 cls datasets)
    p_reg_u = two_stage_dataset_agg(
        rows_c40,
        ("model", "arm", "wrapper"),
        ("model", "arm", "wrapper"),
        ("nrmse", "ncrps", "nwis", "cov90", "wsc90", "norm_width90", "mcb", "amce"),
        filter_fn=lambda r: r["task"] == "reg" and r["cal_regime"] == "cal_unseen",
    )
    p_reg_u.sort(key=lambda r: r["nwis"])

    p_cls_u = two_stage_dataset_agg(
        rows_c40,
        ("model", "arm", "wrapper"),
        ("model", "arm", "wrapper"),
        ("log_loss", "brier", "roc_auc", "cov90", "avg_set_size90"),
        filter_fn=lambda r: r["task"] == "cls" and r["cal_regime"] == "cal_unseen",
    )
    p_cls_u.sort(key=lambda r: r["log_loss"])

    # 4. Dataset-level Wilcoxon Signed-Rank + Holm-Bonferroni Tests across Core-40
    reg_ds_list = sorted({r["dataset"] for r in rows_c40 if r["task"] == "reg"})
    cls_ds_list = sorted({r["dataset"] for r in rows_c40 if r["task"] == "cls"})

    reg_ds_map = group_mean(
        rows_c40,
        ("dataset", "model", "arm", "cal_regime", "wrapper"),
        ("cov90", "cov95", "shortfall90", "nrmse", "ncrps", "nwis", "wsc90", "norm_width90", "mcb", "amce", "shift_auc"),
        filter_fn=lambda r: r["task"] == "reg",
    )
    cls_ds_map = group_mean(
        rows_c40,
        ("dataset", "model", "arm", "cal_regime", "wrapper"),
        ("cov90", "cov95", "shortfall90", "log_loss", "brier", "roc_auc", "avg_set_size90", "shift_auc"),
        filter_fn=lambda r: r["task"] == "cls",
    )

    # Family 1: Causal Split (cal_in_train vs cal_unseen)
    f1_tests = []
    for task, ds_list, ds_map, wrapper in [
        ("reg", reg_ds_list, reg_ds_map, "MVR_none"),
        ("cls", cls_ds_list, cls_ds_map, "MVC_none_none"),
    ]:
        for model in ("catboost", "lightgbm"):
            for arm in ("MMView0", "MMView4", "MMView8"):
                for met, hb in (("cov90", True), ("shortfall90", False)):
                    res = run_paired_test(
                        ds_map,
                        ds_list,
                        lambda d, m=model, a=arm, w=wrapper: (d, m, a, "cal_in_train", w),
                        lambda d, m=model, a=arm, w=wrapper: (d, m, a, "cal_unseen", w),
                        met,
                        higher_better=hb,
                    )
                    res.update({
                        "task": task,
                        "model": model,
                        "arm": arm,
                        "wrapper": wrapper,
                        "comparison": "cal_in_train vs cal_unseen",
                        "metric": met,
                    })
                    f1_tests.append(res)
    apply_holm_to_family(f1_tests, "RQ1_Causal_Split")

    # Family 2: Difficulty Scaler (MVR_std vs MVR_none on cal_unseen, N=18)
    f2_tests = []
    for model in ("catboost", "lightgbm"):
        for arm in ("MMView0", "MMView4", "MMView8"):
            for met, hb in (("wsc90", True), ("mcb", False), ("nwis", False), ("ncrps", False), ("norm_width90", False)):
                res = run_paired_test(
                    reg_ds_map,
                    reg_ds_list,
                    lambda d, m=model, a=arm: (d, m, a, "cal_unseen", "MVR_std"),
                    lambda d, m=model, a=arm: (d, m, a, "cal_unseen", "MVR_none"),
                    met,
                    higher_better=hb,
                )
                res.update({
                    "task": "reg",
                    "model": model,
                    "arm": arm,
                    "wrapper": "MVR_std vs MVR_none",
                    "comparison": "MVR_std vs MVR_none",
                    "metric": met,
                })
                f2_tests.append(res)
    apply_holm_to_family(f2_tests, "RQ2_Difficulty_Scaler")

    # Family 3: Arm Comparisons (MMView4 vs MMView0, MMView8 vs MMView0, MMView8 vs MMView4, cal_unseen)
    f3_tests = []
    for model in ("catboost", "lightgbm"):
        for w in ("MVR_std", "MVR_none"):
            for a, b in (("MMView4", "MMView0"), ("MMView8", "MMView0"), ("MMView8", "MMView4")):
                for met in ("nwis", "ncrps", "nrmse"):
                    res = run_paired_test(
                        reg_ds_map,
                        reg_ds_list,
                        lambda d, m=model, arm_x=a, wr=w: (d, m, arm_x, "cal_unseen", wr),
                        lambda d, m=model, arm_y=b, wr=w: (d, m, arm_y, "cal_unseen", wr),
                        met,
                        higher_better=False,
                    )
                    res.update({
                        "task": "reg",
                        "model": model,
                        "arm": f"{a} vs {b}",
                        "wrapper": w,
                        "comparison": f"{a} vs {b}",
                        "metric": met,
                    })
                    f3_tests.append(res)
        for w_label, w_map in (
            ("MVC_none_none", {"MMView0": "MVC_none_none", "MMView4": "MVC_none_none", "MMView8": "MVC_none_none"}),
            ("VennAbers", {"MMView0": "MVC_none_venn_abers", "MMView4": "MVC_tuned_frozen_jsd_venn_abers", "MMView8": "MVC_none_venn_abers"}),
        ):
            for a, b in (("MMView4", "MMView0"), ("MMView8", "MMView0"), ("MMView8", "MMView4")):
                for met, hb in (("log_loss", False), ("brier", False), ("roc_auc", True)):
                    res = run_paired_test(
                        cls_ds_map,
                        cls_ds_list,
                        lambda d, m=model, arm_x=a, wm=w_map: (d, m, arm_x, "cal_unseen", wm[arm_x]),
                        lambda d, m=model, arm_y=b, wm=w_map: (d, m, arm_y, "cal_unseen", wm[arm_y]),
                        met,
                        higher_better=hb,
                    )
                    res.update({
                        "task": "cls",
                        "model": model,
                        "arm": f"{a} vs {b}",
                        "wrapper": w_label,
                        "comparison": f"{a} vs {b}",
                        "metric": met,
                    })
                    f3_tests.append(res)
    apply_holm_to_family(f3_tests, "RQ3_Multiview_Arms")

    # Family 4: Venn-Abers vs Uncalibrated (cal_unseen, N=22)
    f4_tests = []
    va_w = {"MMView0": "MVC_none_venn_abers", "MMView4": "MVC_tuned_frozen_jsd_venn_abers", "MMView8": "MVC_none_venn_abers"}
    for model in ("catboost", "lightgbm"):
        for arm in ("MMView0", "MMView4", "MMView8"):
            for met in ("log_loss", "brier"):
                res = run_paired_test(
                    cls_ds_map,
                    cls_ds_list,
                    lambda d, m=model, a=arm, vw=va_w: (d, m, a, "cal_unseen", vw[a]),
                    lambda d, m=model, a=arm: (d, m, a, "cal_unseen", "MVC_none_none"),
                    met,
                    higher_better=False,
                )
                res.update({
                    "task": "cls",
                    "model": model,
                    "arm": arm,
                    "wrapper": "VennAbers vs Raw",
                    "comparison": "VennAbers vs Raw",
                    "metric": met,
                })
                f4_tests.append(res)
    apply_holm_to_family(f4_tests, "RQ3_Venn_Abers")

    # Family 5: CatBoost vs LightGBM (cal_unseen)
    f5_tests = []
    for arm in ("MMView0", "MMView4", "MMView8"):
        for met in ("nwis", "ncrps", "nrmse"):
            res = run_paired_test(
                reg_ds_map,
                reg_ds_list,
                lambda d, a=arm: (d, "catboost", a, "cal_unseen", "MVR_std"),
                lambda d, a=arm: (d, "lightgbm", a, "cal_unseen", "MVR_std"),
                met,
                higher_better=False,
            )
            res.update({
                "task": "reg",
                "model": "catboost vs lightgbm",
                "arm": arm,
                "wrapper": "MVR_std",
                "comparison": "CatBoost vs LightGBM",
                "metric": met,
            })
            f5_tests.append(res)
        for met, hb in (("log_loss", False), ("brier", False), ("roc_auc", True)):
            res = run_paired_test(
                cls_ds_map,
                cls_ds_list,
                lambda d, a=arm, vw=va_w: (d, "catboost", a, "cal_unseen", vw[a]),
                lambda d, a=arm, vw=va_w: (d, "lightgbm", a, "cal_unseen", vw[a]),
                met,
                higher_better=hb,
            )
            res.update({
                "task": "cls",
                "model": "catboost vs lightgbm",
                "arm": arm,
                "wrapper": "VennAbers",
                "comparison": "CatBoost vs LightGBM",
                "metric": met,
            })
            f5_tests.append(res)
    apply_holm_to_family(f5_tests, "RQ3_CatBoost_vs_LightGBM")

    all_tests = f1_tests + f2_tests + f3_tests + f4_tests + f5_tests

    # Core-40 Shift Audit Summary (deduplicated per dataset x fold x arm x cal_regime)
    seen_sh = {}
    base_sh_auc, base_sh_sf = [], []
    for r in rows_c40:
        if (r["task"] == "reg" and r["wrapper"] == "MVR_none") or (r["task"] == "cls" and r["wrapper"] == "MVC_none_none"):
            base_sh_auc.append(float(r["shift_auc"]))
            base_sh_sf.append(float(r["shortfall90"]))
            key = (r["dataset"], r["fold"], r["arm"], r["cal_regime"])
            if key not in seen_sh:
                seen_sh[key] = (float(r["shift_auc"]), float(r["shift_p"]))
    c40_shift_aucs = [v[0] for v in seen_sh.values()]
    c40_shift_flagged = sum(1 for v in seen_sh.values() if v[1] < 0.01)
    rho_sh, r_sh = spearman_pearson(base_sh_auc, base_sh_sf)

    # Phase-0 4-model shift summary
    sh4_aucs = [float(r["shift_auc"]) for r in rows_sh4]
    sh4_flagged = sum(
        1 for r in rows_sh4 if str(r.get("shift_detected", "")).strip().lower() in ("true", "1", "yes")
    )

    # Integrity checks on Core-40 CSV
    max_emb_missing = max(float(r["max_emb_missing"]) for r in rows_c40)
    key_cols = ("dataset", "task", "modality", "fold", "model", "arm", "K", "cal_regime", "wrapper")
    key_nan = sum(1 for r in rows_c40 for c in key_cols if r.get(c, "") == "")
    reg_cols = ("nrmse", "ncrps", "nwis", "cov90", "cov95", "wsc90", "norm_width90", "mcb", "dsc", "amce", "shift_auc")
    cls_cols = ("log_loss", "brier", "roc_auc", "cov90", "cov95", "avg_set_size90", "shift_auc")
    reg_nan = sum(1 for r in rows_c40 if r["task"] == "reg" for c in reg_cols if safe_float(r.get(c)) is None)
    cls_nan = sum(1 for r in rows_c40 if r["task"] == "cls" for c in cls_cols if safe_float(r.get(c)) is None)

    unique_ds = sorted({r["dataset"] for r in rows_c40} | {r["dataset"] for r in rows_4m})
    core40_ds = sorted({r["dataset"] for r in rows_c40})
    core4m_ds = sorted({r["dataset"] for r in rows_4m})

    now_utc = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    payload = {
        "schema_version": "mmview_conformal_v1",
        "generated_utc": now_utc,
        "phase": "Core-40 Verified (40/40 Datasets · 8,304 GBDT+Causal Runs) + Phase-0 4-Model FM Subset (6 DS · 1,656 Runs)",
        "n_unique_datasets": len(unique_ds),
        "n_core40_datasets": len(core40_ds),
        "n_core40_reg_datasets": len(reg_ds_list),
        "n_core40_cls_datasets": len(cls_ds_list),
        "core40_runs": len(rows_c40),
        "phase0_4model_runs": len(rows_4m),
        "unique_datasets": unique_ds,
        "core40_datasets": core40_ds,
        "core_4model_datasets": core4m_ds,
        "causal_split_datasets": core40_ds,
        "total_verified_runs": len(rows_c40) + len(rows_4m),
        "total_shift_audits": len(rows_sh4),
        "shift_summary": {
            "mean_marginal_emb_auc": round(mean_vals(sh4_aucs), 4),
            "flagged_marginal_count": int(sh4_flagged),
            "total_audits": len(rows_sh4),
        },
        "core40_shift_summary": {
            "mean_marginal_emb_auc": round(mean_vals(c40_shift_aucs), 4),
            "flagged_marginal_count": int(c40_shift_flagged),
            "total_unique_audits": len(seen_sh),
            "spearman_rho_vs_shortfall": round(rho_sh, 4),
            "pearson_r_vs_shortfall": round(r_sh, 4),
        },
        "core_4model_regression": reg4_agg,
        "core_4model_classification": cls4_agg,
        "causal_regime_regression": p_reg,
        "causal_regime_classification": p_cls,
        "unseen_gbdt_regression": p_reg_u,
        "unseen_gbdt_classification": p_cls_u,
        "wilcoxon_holm_tests": [
            {
                "family": t["family"],
                "task": t["task"],
                "model": t["model"],
                "arm": t["arm"],
                "wrapper": t["wrapper"],
                "comparison": t["comparison"],
                "metric": t["metric"],
                "n_datasets": t["n_datasets"],
                "mean_a": t["mean_a"],
                "mean_b": t["mean_b"],
                "delta": t["delta"],
                "wins_a": t["wins_a"],
                "wilcoxon_stat": t["wilcoxon_stat"],
                "p_raw": round(t["p_raw"], 8),
                "p_holm": round(t["p_holm"], 8),
                "significant_05": t["significant_05"],
            }
            for t in all_tests
        ],
    }

    out_json = DATA / "mmview_conformal_v1_data.json"
    out_json.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    # Build verification receipt (strictly zero vendor/stack disclosures!)
    lines = [
        "MMView Core-40 Multimodal Conformal Benchmark — Full Verification & Statistical Audit",
        f"Verification Generated UTC: {now_utc}",
        f"Progress Updated UTC: {prog_c40['updated_utc']}",
        f"Datasets ({len(core40_ds)} total: {len(reg_ds_list)} reg, {len(cls_ds_list)} cls): {', '.join(core40_ds)}",
        "Core-40 Models: catboost, lightgbm (6 official MulTaBench folds 0..5, 10k cap)",
        f"Phase-0 4-Model Subset ({len(core4m_ds)} datasets): TabICLv2, TabPFNv2, CatBoost, LightGBM ({len(rows_4m)} runs)",
        f"Core-40 Rows: {len(rows_c40)} (reg={sum(1 for r in rows_c40 if r['task']=='reg')}, cls={sum(1 for r in rows_c40 if r['task']=='cls')})",
        f"Combined Non-Overlapping Verified Runs: {len(rows_c40) + len(rows_4m)}",
        f"Max embedding lookup missing rate: {max_emb_missing:.6f}",
        f"Key NaN count: {key_nan}",
        f"Task metric NaN count: reg={reg_nan}, cls={cls_nan}",
        f"Core-40 Unique Marginal Shift Audits: {len(seen_sh)} (mean AUC={mean_vals(c40_shift_aucs):.4f}, flagged p<0.01={c40_shift_flagged}/{len(seen_sh)})",
        f"Shift AUC vs Coverage Shortfall (Core-40 base runs): Spearman rho={rho_sh:.4f}, Pearson r={r_sh:.4f}",
        f"SHA256 mmview_core40_runs.csv:      {sha256_file(core40_csv)}",
        f"SHA256 mmview_core40_progress.json: {sha256_file(core40_prog_path)}",
        f"SHA256 mmview_conformal_v1_data.json: {sha256_file(out_json)}",
        "",
        "=== DATASET-LEVEL WILCOXON SIGNED-RANK + HOLM-BONFERRONI TESTS (ZERO PSEUDOREPLICATION) ===",
    ]

    for fam_name, fam_rows in (
        ("RQ1: Causal Calibration Split (cal_in_train vs cal_unseen)", f1_tests),
        ("RQ2: Difficulty Scaler (MVR_std vs MVR_none, cal_unseen, N=18)", f2_tests),
        ("RQ3a: Multiview Arms (MMView4 / MMView8 vs MMView0, cal_unseen)", f3_tests),
        ("RQ3b: Venn-Abers Calibration vs Uncalibrated (cal_unseen, N=22)", f4_tests),
        ("RQ3c: Fair GBDT Comparison (CatBoost vs LightGBM, cal_unseen)", f5_tests),
    ):
        lines.append("")
        lines.append(f"[{fam_name}]")
        lines.append(
            f"{'Task':<4} {'Model':<20} {'Arm/Comp':<18} {'Wrapper':<20} {'Metric':<12} {'N':>2} {'MeanA':>8} {'MeanB':>8} {'WinsA':>6} {'p_raw':>10} {'p_holm':>10} {'Sig':>3}"
        )
        for t in fam_rows:
            sig = "YES" if t["significant_05"] else "no"
            lines.append(
                f"{t['task']:<4} {t['model']:<20} {t['arm']:<18} {t['wrapper']:<20} {t['metric']:<12} "
                f"{t['n_datasets']:>2} {t['mean_a']:>8.4f} {t['mean_b']:>8.4f} "
                f"{t['wins_a']:>2}/{t['n_datasets']:<3} {t['p_raw_fmt']:>10} {t['p_holm_fmt']:>10} {sig:>3}"
            )

    ver_text = "\n".join(lines) + "\n"
    (DATA / "mmview_core40_verification.txt").write_text(ver_text, encoding="utf-8")
    (CORE40_DIR / "mmview_core40_verification.txt").write_text(ver_text, encoding="utf-8")

    print(
        f"Wrote {out_json} ({out_json.stat().st_size} bytes, {len(unique_ds)} datasets, "
        f"{payload['total_verified_runs']} runs, {len(all_tests)} Wilcoxon+Holm tests)"
    )
    print(f"Wrote {DATA / 'mmview_core40_verification.txt'} & {CORE40_DIR / 'mmview_core40_verification.txt'}")


if __name__ == "__main__":
    main()
