#!/usr/bin/env python3
"""Phase-0 6-Dataset Multimodal Tabular Conformal Pilot (MulTaBench + pyconformal.multiview).

Runs strictly on Hetzner CPU using precomputed frozen + 6-fold LoRA embeddings
from ``mrsergazinov/multabench-mmview-embeddings`` and official MulTaBench
``get_split`` 6-fold splits (zero test-label leakage).

Evaluates three research questions across 6 diverse core datasets (3 regression +
3 classification, mixing text E5-small and image DINOv3-small modalities) for
both CatBoost and LightGBM 8-view ensembles (MMView0, MMView4, MMView8):

- RQ1 (Exchangeability & Encoder-Memorization Shift): Compares calibration on
  ``cal_in_train`` (rows seen during LoRA fine-tuning, exposing the train/test
  representation seam) vs ``cal_unseen`` (strictly disjoint from LoRA training),
  and correlates empirical coverage shortfall against ``embedding_shift_diagnostic``.
- RQ2 (Free Epistemic Difficulty Scaler): Under valid exchangeable calibration,
  compares ``MultiviewConformalRegressor`` (``sigma_mode="none"`` vs ``"std"`` vs
  ``"tuned_frozen_gap"``) and ``MultiviewConformalClassifier``
  (``difficulty_weighting="none"`` vs ``"jsd"`` vs ``"tuned_frozen_jsd"`` +
  ``calibrate_proba="venn_abers"``).
- RQ3 (Fair GBDT Multiview Benchmark): Compares ``CatBoost`` and ``LightGBM``
  across ``K=0, 4, 8`` views on point error, proper scores (CRPS/WIS/MCB/DSC/AMCE,
  LogLoss/Brier/AUC), conformal coverage & sharpness, and wall-clock runtime.
"""

from __future__ import annotations

import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

sys.path.insert(0, "/srv/pyconformal_test/src")

import numpy as np
import pandas as pd
from pandas.api.types import is_bool_dtype, is_datetime64_any_dtype, is_numeric_dtype
from sklearn.decomposition import TruncatedSVD
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.model_selection import RepeatedKFold, RepeatedStratifiedKFold, train_test_split
from sklearn.preprocessing import LabelEncoder
from catboost import CatBoostClassifier, CatBoostRegressor
import lightgbm as lgb

from pyconformal.multiview import (
    MultiviewConformalClassifier,
    MultiviewConformalRegressor,
    embedding_shift_diagnostic,
)
from pyconformal.scores import APS
from pyconformal.scoring import crps_empirical

CACHE_ROOT = Path("/srv/mmview_pilot/caches")
DATA_ROOT = Path("/srv/mmview_pilot/datasets")
OUT_ROOT = Path("/srv/mmview_pilot/results")

MISSING_VALUE = "Unknown Value"
FOLDS = 3
REPEATS = 2
SEED = 42
MAX_TRAIN_ROWS = 10_000
MAX_TEST_ROWS = 5_000
PCA_DIM = 32
N_VIEWS = 8
THREADS_PER_MODEL = 4

PILOT_DATASETS = [
    ("core-text-reg-babies-prices", False),
    ("core-text-reg-book-price", False),
    ("core-img-reg-letterboxd-movies", True),
    ("core-text-cls-fake-job-posting", False),
    ("core-text-cls-data-scientist-salary", False),
    ("core-img-cls-petfinder", True),
]


def get_official_split(y: np.ndarray, is_cls: bool, split: int) -> tuple[np.ndarray, np.ndarray]:
    """Exact reproduction of MulTaBench multabench/benchmark/splits.py (10k size)."""
    y = np.asarray(y)
    _, counts = np.unique(y, return_counts=True)
    if is_cls and counts.min() >= FOLDS:
        cv = RepeatedStratifiedKFold(n_splits=FOLDS, n_repeats=REPEATS, random_state=SEED)
    else:
        cv = RepeatedKFold(n_splits=FOLDS, n_repeats=REPEATS, random_state=SEED)
    train, test = list(cv.split(np.zeros(len(y)), y))[split]

    def cap(idx, limit, seed):
        if len(idx) <= limit:
            return idx
        strat = None
        if is_cls:
            _, c = np.unique(y[idx], return_counts=True)
            if c.min() >= 2:
                strat = y[idx]
        kept, _ = train_test_split(idx, train_size=limit, random_state=seed, stratify=strat)
        return kept

    train = cap(train, MAX_TRAIN_ROWS, SEED + split)
    test = cap(test, MAX_TEST_ROWS, SEED + split)
    return np.sort(train), np.sort(test)


def load_embedding_lookup(npz_path: Path) -> tuple[dict[str, int], np.ndarray]:
    d = np.load(npz_path)
    utf8 = d["inputs_utf8"].tobytes()
    off = d["inputs_offsets"]
    lookup = {
        utf8[off[i] : off[i + 1]].decode("utf-8"): i for i in range(len(off) - 1)
    }
    return lookup, d["embeddings"]


def detect_columns(df: pd.DataFrame, target_col: str, image_col: str | None):
    feat_cols = [c for c in df.columns if c != target_col]
    num_cols, cat_cols, text_cols, date_cols, img_cols = [], [], [], [], []
    for c in feat_cols:
        if image_col is not None and c == image_col:
            img_cols.append(c)
        elif is_datetime64_any_dtype(df[c]):
            date_cols.append(c)
        elif isinstance(df[c].dtype, pd.CategoricalDtype):
            cat_cols.append(c)
        elif is_numeric_dtype(df[c]) or is_bool_dtype(df[c]):
            num_cols.append(c)
        else:
            text_cols.append(c)
    return num_cols, cat_cols, text_cols, date_cols, img_cols


def build_base_tabular(df: pd.DataFrame, num_cols, cat_cols, date_cols, fit_idx: np.ndarray) -> np.ndarray:
    """Build leakage-free numeric + frequency/ordinal-encoded tabular matrix."""
    blocks = []
    for c in num_cols:
        vals = df[c].astype(float).to_numpy(copy=True)
        med = float(np.nanmedian(vals[fit_idx])) if np.any(np.isfinite(vals[fit_idx])) else 0.0
        vals = np.where(np.isfinite(vals), vals, med)
        blocks.append(vals[:, None])
    for c in date_cols:
        vals = pd.to_datetime(df[c], errors="coerce").astype("int64").to_numpy(dtype=float) / 1e9
        med = float(np.nanmedian(vals[fit_idx])) if np.any(np.isfinite(vals[fit_idx])) else 0.0
        vals = np.where(np.isfinite(vals), vals, med)
        blocks.append(vals[:, None])
    for c in cat_cols:
        s = df[c].astype(object).fillna(MISSING_VALUE).astype(str)
        cats = pd.Index(s.iloc[fit_idx].unique())
        codes = cats.get_indexer(s.to_numpy()).astype(float)
        blocks.append(codes[:, None])
    if not blocks:
        return np.zeros((len(df), 0), dtype=np.float32)
    return np.hstack(blocks).astype(np.float32)


def lookup_column_embeddings(
    series: pd.Series,
    col_name: str,
    is_text: bool,
    lookup: dict[str, int],
    emb_arr: np.ndarray,
    view_idx: int,
) -> tuple[np.ndarray, float]:
    """Retrieve (N, D) float32 embeddings for a single column and view."""
    n = len(series)
    dim = emb_arr.shape[2]
    v = view_idx % emb_arr.shape[1]
    vals = series.astype(object).fillna(MISSING_VALUE).astype(str).tolist()
    idxs = np.empty(n, dtype=np.int64)
    missing = 0
    if is_text:
        prefix = f"passage: {col_name}: "
        for i, val in enumerate(vals):
            key = prefix + val
            j = lookup.get(key, -1)
            if j < 0:
                j = lookup.get(val, -1)
            if j < 0:
                missing += 1
                idxs[i] = 0
            else:
                idxs[i] = j
    else:
        for i, val in enumerate(vals):
            j = lookup.get(val, -1)
            if j < 0:
                missing += 1
                idxs[i] = 0
            else:
                idxs[i] = j
    out = emb_arr[idxs, v, :].astype(np.float32, copy=False)
    if missing > 0:
        bad = np.array([
            (lookup.get((f"passage: {col_name}: " + val) if is_text else val, -1) < 0)
            for val in vals
        ])
        out = out.copy()
        out[bad] = 0.0
    return out, missing / max(n, 1)


def fit_gbdt_view(
    model_name: str,
    is_cls: bool,
    n_classes: int,
    X_fit: np.ndarray,
    y_fit: np.ndarray,
    X_eval_list: list[np.ndarray],
    seed: int,
) -> tuple[list[np.ndarray], float]:
    t0 = time.perf_counter()
    if model_name == "catboost":
        if is_cls:
            loss = "Logloss" if n_classes == 2 else "MultiClass"
            model = CatBoostClassifier(
                iterations=300,
                depth=6,
                learning_rate=0.06,
                loss_function=loss,
                random_seed=seed,
                thread_count=THREADS_PER_MODEL,
                verbose=False,
                allow_writing_files=False,
            )
            model.fit(X_fit, y_fit)
            preds = [model.predict_proba(Xe) for Xe in X_eval_list]
        else:
            model = CatBoostRegressor(
                iterations=300,
                depth=6,
                learning_rate=0.06,
                loss_function="RMSE",
                random_seed=seed,
                thread_count=THREADS_PER_MODEL,
                verbose=False,
                allow_writing_files=False,
            )
            model.fit(X_fit, y_fit)
            preds = [model.predict(Xe).astype(float) for Xe in X_eval_list]
    elif model_name == "lightgbm":
        if is_cls:
            obj = "binary" if n_classes == 2 else "multiclass"
            kw = {"num_class": n_classes} if n_classes > 2 else {}
            model = lgb.LGBMClassifier(
                n_estimators=300,
                learning_rate=0.05,
                num_leaves=31,
                subsample_for_bin=50000,
                objective=obj,
                random_state=seed,
                n_jobs=THREADS_PER_MODEL,
                verbose=-1,
                **kw,
            )
            model.fit(X_fit, y_fit)
            preds = [model.predict_proba(Xe) for Xe in X_eval_list]
        else:
            model = lgb.LGBMRegressor(
                n_estimators=300,
                learning_rate=0.05,
                num_leaves=31,
                random_state=seed,
                n_jobs=THREADS_PER_MODEL,
                verbose=-1,
            )
            model.fit(X_fit, y_fit)
            preds = [model.predict(Xe).astype(float) for Xe in X_eval_list]
    else:
        raise ValueError(model_name)
    dt = time.perf_counter() - t0
    return preds, dt


def compute_reg_metrics(cp: MultiviewConformalRegressor, V_eval: np.ndarray, y_true: np.ndarray, mask: np.ndarray | None, y_std: float):
    y_t = np.asarray(y_true, dtype=float)
    ev = cp.evaluate(V_eval, y_t, alpha=0.10, tuned_mask=mask)
    lo95, hi95 = cp.predict_interval(V_eval, alpha=0.05, tuned_mask=mask)
    cov95 = float(np.mean((y_t >= lo95) & (y_t <= hi95)))
    s = max(y_std, 1e-8)
    return {
        "rmse": float(ev["rmse"]),
        "nrmse": float(ev["rmse"]) / s,
        "cov90": float(ev["coverage"]),
        "cov95": cov95,
        "shortfall90": max(0.0, 0.90 - float(ev["coverage"])),
        "width90": float(ev["mean_width"]),
        "norm_width90": float(ev["mean_width"]) / s,
        "wsc90": float(ev["wsc"]),
        "crps": float(ev["crps"]),
        "ncrps": float(ev["crps"]) / s,
        "wis": float(ev["wis"]),
        "nwis": float(ev["wis"]) / s,
        "mcb": float(ev["mcb"]) / s,
        "dsc": float(ev["dsc"]) / s,
        "amce": float(ev["amce"]),
    }


def compute_cls_metrics(y_true: np.ndarray, probs: np.ndarray, sets90: np.ndarray, sets95: np.ndarray, n_classes: int):
    y_t = np.asarray(y_true, dtype=int)
    p = np.clip(np.asarray(probs, dtype=float), 1e-7, 1.0 - 1e-7)
    p = p / np.sum(p, axis=1, keepdims=True)
    cov90 = float(np.mean(sets90[np.arange(len(y_t)), y_t]))
    cov95 = float(np.mean(sets95[np.arange(len(y_t)), y_t]))
    size90 = float(np.mean(np.sum(sets90, axis=1)))
    size95 = float(np.mean(np.sum(sets95, axis=1)))
    ll = float(log_loss(y_t, p, labels=list(range(n_classes))))
    one_hot = np.zeros_like(p)
    one_hot[np.arange(len(y_t)), y_t] = 1.0
    brier = float(np.mean(np.sum((p - one_hot) ** 2, axis=1)))
    try:
        if n_classes == 2:
            auc = float(roc_auc_score(y_t, p[:, 1]))
        else:
            auc = float(roc_auc_score(y_t, p, multi_class="ovr", average="macro"))
    except Exception:
        auc = float("nan")
    return {
        "log_loss": ll,
        "brier": brier,
        "roc_auc": auc,
        "cov90": cov90,
        "cov95": cov95,
        "shortfall90": max(0.0, 0.90 - cov90),
        "avg_set_size90": size90,
        "avg_set_size95": size95,
    }


def run_dataset(dataset: str, is_img: bool) -> list[dict]:
    t_ds = time.perf_counter()
    ds_dir = DATA_ROOT / dataset
    meta = json.load(open(ds_dir / "metadata.json"))
    df = pd.read_parquet(ds_dir / "data.parquet")
    target_col = meta["target"]
    image_col = meta.get("image_col")
    is_cls = meta["task_type"] == "cls"

    if is_cls:
        le = LabelEncoder()
        y_all = le.fit_transform(df[target_col].astype(str).to_numpy())
        n_classes = len(le.classes_)
    else:
        y_all = df[target_col].astype(float).to_numpy()
        valid = np.isfinite(y_all)
        if not np.all(valid):
            df = df.loc[valid].reset_index(drop=True)
            y_all = y_all[valid]
        n_classes = 0

    num_cols, cat_cols, text_cols, date_cols, img_cols = detect_columns(df, target_col, image_col)
    # Load frozen embedding lookups once per dataset (only when modality columns exist!)
    e5_path = CACHE_ROOT / "embeddings-e5-small-layers" / dataset / "embeddings.npz"
    if text_cols and e5_path.exists():
        e5_frozen_lkp, e5_frozen_emb = load_embedding_lookup(e5_path)
    else:
        e5_frozen_lkp, e5_frozen_emb = None, None
        if not is_img and not e5_path.exists():
            raise FileNotFoundError(str(e5_path))
        if is_img and not e5_path.exists():
            text_cols = []
    if is_img:
        dino_frozen_lkp, dino_frozen_emb = load_embedding_lookup(
            CACHE_ROOT / "embeddings-dino-small-layers" / dataset / "embeddings.npz"
        )
    else:
        dino_frozen_lkp, dino_frozen_emb = None, None

    records = []

    for fold in range(FOLDS * REPEATS):
        train_idx, test_idx = get_official_split(y_all, is_cls, fold)
        # Split train_idx -> 75% proper-train (fit_idx) + 25% in-train calibration (cal_in_idx)
        strat_tr = y_all[train_idx] if is_cls else None
        fit_idx, cal_in_idx = train_test_split(
            train_idx, test_size=0.25, random_state=1000 + fold, stratify=strat_tr
        )
        # Split test_idx -> 50% exchangeable unseen calibration (cal_unseen_idx) + 50% final test (eval_idx)
        strat_te = y_all[test_idx] if is_cls else None
        cal_unseen_idx, eval_idx = train_test_split(
            test_idx, test_size=0.50, random_state=2000 + fold, stratify=strat_te
        )
        y_std = float(np.std(y_all[fit_idx])) if not is_cls else 1.0

        # Load fold-specific tuned LoRA embeddings (STRICTLY matching official fold!)
        if is_img:
            tuned_path = CACHE_ROOT / "embeddings-dino-small-mmview" / dataset / "10k" / f"fold_{fold}" / "embeddings.npz"
        else:
            tuned_path = CACHE_ROOT / "embeddings-e5-small-mmview" / dataset / "10k" / f"fold_{fold}" / "embeddings.npz"
        tuned_lkp, tuned_emb = load_embedding_lookup(tuned_path)

        X_tab_all = build_base_tabular(df, num_cols, cat_cols, date_cols, fit_idx)

        def build_view_features(kind: str, v: int) -> tuple[np.ndarray, np.ndarray, float]:
            """Build PCA-reduced features for view v of kind ('frozen' or 'tuned').

            Returns (X_full, raw_primary_emb, max_missing_rate).
            """
            parts = [X_tab_all] if X_tab_all.shape[1] > 0 else []
            raw_primary = []
            max_miss = 0.0

            # Text columns
            for tc in text_cols:
                if (not is_img) and (kind == "tuned"):
                    emb, miss = lookup_column_embeddings(df[tc], tc, True, tuned_lkp, tuned_emb, v)
                else:
                    # Frozen e5-small layer
                    layer_v = 0 if (is_img and kind == "tuned") else v
                    emb, miss = lookup_column_embeddings(df[tc], tc, True, e5_frozen_lkp, e5_frozen_emb, layer_v)
                max_miss = max(max_miss, miss)
                if not is_img:
                    raw_primary.append(emb)
                n_comp = min(PCA_DIM, emb.shape[1], max(2, len(fit_idx) - 2))
                svd = TruncatedSVD(n_components=n_comp, random_state=42 + v)
                svd.fit(emb[fit_idx])
                parts.append(svd.transform(emb).astype(np.float32))

            # Image columns
            for ic in img_cols:
                if kind == "tuned":
                    emb, miss = lookup_column_embeddings(df[ic], ic, False, tuned_lkp, tuned_emb, v)
                else:
                    emb, miss = lookup_column_embeddings(df[ic], ic, False, dino_frozen_lkp, dino_frozen_emb, v)
                max_miss = max(max_miss, miss)
                raw_primary.append(emb)
                n_comp = min(PCA_DIM, emb.shape[1], max(2, len(fit_idx) - 2))
                svd = TruncatedSVD(n_components=n_comp, random_state=42 + v)
                svd.fit(emb[fit_idx])
                parts.append(svd.transform(emb).astype(np.float32))

            X_full = np.hstack(parts).astype(np.float32)
            # Concatenate up to 2 primary modality embeddings for shift diagnostic
            emb_cat = np.hstack(raw_primary[:2]).astype(np.float32)
            return X_full, emb_cat, max_miss

        # Build all 8 frozen views and all 8 tuned views once per fold!
        views_X = {"frozen": [], "tuned": []}
        views_emb = {"frozen": [], "tuned": []}
        max_miss_fold = 0.0
        for kind in ("frozen", "tuned"):
            for v in range(N_VIEWS):
                Xf, eraw, miss = build_view_features(kind, v)
                views_X[kind].append(Xf)
                views_emb[kind].append(eraw)
                max_miss_fold = max(max_miss_fold, miss)

        # Compute embedding_shift_diagnostic for RQ1:
        # 1) Frozen view 0: cal_in vs eval (should be ~0.50 null!)
        # 2) Tuned view 0: cal_in (seen by LoRA!) vs eval (unseen by LoRA!) -> real memorization shift!
        # 3) Tuned view 0: cal_unseen vs eval (both unseen by LoRA!) -> should be ~0.50 null!
        # 4) Mixed MMView4 mean embedding (avg of 4 tuned + 4 frozen) for cal_in vs eval!
        rng_sub = np.random.default_rng(3000 + fold)
        sub_cal_in = cal_in_idx if len(cal_in_idx) <= 600 else rng_sub.choice(cal_in_idx, 600, replace=False)
        sub_cal_un = cal_unseen_idx if len(cal_unseen_idx) <= 600 else rng_sub.choice(cal_unseen_idx, 600, replace=False)
        sub_eval = eval_idx if len(eval_idx) <= 600 else rng_sub.choice(eval_idx, 600, replace=False)

        emb_f0 = views_emb["frozen"][0]
        emb_t0 = views_emb["tuned"][0]
        emb_mix4 = 0.5 * (
            np.mean([views_emb["tuned"][v] for v in range(4)], axis=0)
            + np.mean([views_emb["frozen"][v] for v in range(4)], axis=0)
        )

        shift_k0_in = embedding_shift_diagnostic(emb_f0[sub_cal_in], emb_f0[sub_eval], n_permutations=100, random_state=fold)
        shift_k8_in = embedding_shift_diagnostic(emb_t0[sub_cal_in], emb_t0[sub_eval], n_permutations=100, random_state=fold)
        shift_k4_in = embedding_shift_diagnostic(emb_mix4[sub_cal_in], emb_mix4[sub_eval], n_permutations=100, random_state=fold)
        shift_k8_un = embedding_shift_diagnostic(emb_t0[sub_cal_un], emb_t0[sub_eval], n_permutations=100, random_state=fold)

        shift_map = {
            (0, "cal_in_train"): (shift_k0_in["auc"], shift_k0_in["p_value"]),
            (4, "cal_in_train"): (shift_k4_in["auc"], shift_k4_in["p_value"]),
            (8, "cal_in_train"): (shift_k8_in["auc"], shift_k8_in["p_value"]),
            (0, "cal_unseen"): (shift_k0_in["auc"], shift_k0_in["p_value"]),
            (4, "cal_unseen"): (shift_k8_un["auc"], shift_k8_un["p_value"]),
            (8, "cal_unseen"): (shift_k8_un["auc"], shift_k8_un["p_value"]),
        }

        X_wsc_eval = views_X["frozen"][0][eval_idx, : min(16, views_X["frozen"][0].shape[1])]

        for model_name in ("catboost", "lightgbm"):
            # Train 8 frozen-view models and 8 tuned-view models (16 total -> covers K=0, 4, 8 exactly!)
            preds_cal_in = {"frozen": [], "tuned": []}
            preds_cal_un = {"frozen": [], "tuned": []}
            preds_eval = {"frozen": [], "tuned": []}
            fit_times = {"frozen": 0.0, "tuned": 0.0}

            for kind in ("frozen", "tuned"):
                for v in range(N_VIEWS):
                    Xf = views_X[kind][v]
                    ps, dt = fit_gbdt_view(
                        model_name,
                        is_cls,
                        n_classes,
                        Xf[fit_idx],
                        y_all[fit_idx],
                        [Xf[cal_in_idx], Xf[cal_unseen_idx], Xf[eval_idx]],
                        seed=100 * fold + 10 * (1 if kind == "tuned" else 0) + v,
                    )
                    preds_cal_in[kind].append(ps[0])
                    preds_cal_un[kind].append(ps[1])
                    preds_eval[kind].append(ps[2])
                    fit_times[kind] += dt

            # Assemble K=0 (MMView0), K=4 (MMView4), K=8 (MMView8) view stacks
            for K in (0, 4, 8):
                arm_name = f"MMView{K}"
                arm_time = (K / 8.0) * fit_times["tuned"] + ((8 - K) / 8.0) * fit_times["frozen"]

                def stack_views(store):
                    arrs = store["tuned"][:K] + store["frozen"][: (N_VIEWS - K)]
                    return np.stack(arrs, axis=1)  # (n, 8) reg or (n, 8, C) cls

                V_cal_in = stack_views(preds_cal_in)
                V_cal_un = stack_views(preds_cal_un)
                V_eval = stack_views(preds_eval)

                for cal_regime, V_cal, y_cal_arr in (
                    ("cal_in_train", V_cal_in, y_all[cal_in_idx]),
                    ("cal_unseen", V_cal_un, y_all[cal_unseen_idx]),
                ):
                    sh_auc, sh_p = shift_map[(K, cal_regime)]
                    tuned_mask = np.array([True] * K + [False] * (N_VIEWS - K), dtype=bool)
                    if not is_cls:
                        modes = ["none", "std", "tuned_frozen_gap"] if K == 4 else ["none", "std"]
                        for sm in modes:
                            use_mask = tuned_mask if sm == "tuned_frozen_gap" else None
                            cp = MultiviewConformalRegressor(
                                alpha=0.10,
                                sigma_mode=sm,
                            )
                            cp.fit(V_cal, y_cal_arr, tuned_mask=use_mask)
                            m = compute_reg_metrics(cp, V_eval, y_all[eval_idx], use_mask, y_std)
                            crps_raw = float(np.mean(crps_empirical(V_eval, y_all[eval_idx]))) / max(y_std, 1e-8)
                            records.append({
                                "dataset": dataset,
                                "task": "reg",
                                "modality": "img+text" if is_img else "text",
                                "fold": fold,
                                "model": model_name,
                                "arm": arm_name,
                                "K": K,
                                "cal_regime": cal_regime,
                                "wrapper": f"MVR_{sm}",
                                "n_fit": len(fit_idx),
                                "n_cal": len(y_cal_arr),
                                "n_eval": len(eval_idx),
                                "max_emb_missing": round(max_miss_fold, 6),
                                "shift_auc": round(sh_auc, 5),
                                "shift_p": round(sh_p, 5),
                                "train_sec": round(arm_time, 3),
                                "ncrps_8view": round(crps_raw, 5),
                                **{k: round(v, 5) for k, v in m.items()},
                            })
                    else:
                        modes = (
                            [("none", "none"), ("jsd", "none"), ("tuned_frozen_jsd", "none"), ("tuned_frozen_jsd", "venn_abers")]
                            if K == 4
                            else [("none", "none"), ("jsd", "none"), ("none", "venn_abers")]
                        )
                        for dw, cal_p in modes:
                            use_mask = tuned_mask if dw == "tuned_frozen_jsd" else None
                            cp = MultiviewConformalClassifier(
                                score=APS(randomized=False),
                                alpha=0.10,
                                pooling="geometric",
                                difficulty_weighting=dw,
                                calibrate_proba=cal_p,
                                random_state=42 + fold,
                            )
                            cp.fit(V_cal, y_cal_arr, tuned_mask=use_mask)
                            sets90 = cp.predict_set(V_eval, alpha=0.10, tuned_mask=use_mask)
                            sets95 = cp.predict_set(V_eval, alpha=0.05, tuned_mask=use_mask)
                            probs = cp.predict_proba(V_eval, tuned_mask=use_mask)
                            m = compute_cls_metrics(y_all[eval_idx], probs, sets90, sets95, n_classes)
                            records.append({
                                "dataset": dataset,
                                "task": "cls",
                                "modality": "img+text" if is_img else "text",
                                "fold": fold,
                                "model": model_name,
                                "arm": arm_name,
                                "K": K,
                                "cal_regime": cal_regime,
                                "wrapper": f"MVC_{dw}_{cal_p}",
                                "n_fit": len(fit_idx),
                                "n_cal": len(y_cal_arr),
                                "n_eval": len(eval_idx),
                                "max_emb_missing": round(max_miss_fold, 6),
                                "shift_auc": round(sh_auc, 5),
                                "shift_p": round(sh_p, 5),
                                "train_sec": round(arm_time, 3),
                                **{k: round(v, 5) for k, v in m.items()},
                            })

    dt_ds = time.perf_counter() - t_ds
    print(f"[DONE] {dataset} ({len(records)} rows) in {dt_ds:.1f}s (max_emb_missing={max_miss_fold:.4f})", flush=True)
    return records


def main():
    t0 = time.perf_counter()
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    all_records = []
    # Run up to 3 datasets concurrently (3 * 4 threads = 12 vCPU on 16-vCPU Hetzner)
    with ProcessPoolExecutor(max_workers=3) as ex:
        futs = {ex.submit(run_dataset, ds, is_img): ds for ds, is_img in PILOT_DATASETS}
        for fut in as_completed(futs):
            ds = futs[fut]
            recs = fut.result()
            all_records.extend(recs)

    df_out = pd.DataFrame(all_records)
    csv_path = OUT_ROOT / "mmview_pilot_v1_runs.csv"
    df_out.to_csv(csv_path, index=False)

    # Build clean dataset-level aggregated summary (zero pseudoreplication!)
    summary = {
        "generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total_runtime_sec": round(time.perf_counter() - t0, 2),
        "n_datasets": len(PILOT_DATASETS),
        "n_folds": FOLDS * REPEATS,
        "total_rows": len(df_out),
        "max_emb_missing_overall": float(df_out["max_emb_missing"].max()),
        "rq1_shift_vs_coverage": {},
        "rq2_scaler_comparison_unseen": {},
        "rq3_gbdt_arm_comparison": {},
    }

    # RQ1: cal_in_train vs cal_unseen across K=0,4,8 (averaged first per dataset, then across datasets)
    reg_df = df_out[(df_out["task"] == "reg") & (df_out["wrapper"] == "MVR_none")]
    cls_df = df_out[(df_out["task"] == "cls") & (df_out["wrapper"] == "MVC_none_none")]
    for task_label, sub in (("reg", reg_df), ("cls", cls_df)):
        ds_agg = (
            sub.groupby(["dataset", "model", "arm", "K", "cal_regime"], as_index=False)[
                ["cov90", "cov95", "shortfall90", "shift_auc", "shift_p"]
            ]
            .mean()
        )
        overall = (
            ds_agg.groupby(["model", "arm", "K", "cal_regime"], as_index=False)[
                ["cov90", "cov95", "shortfall90", "shift_auc", "shift_p"]
            ]
            .mean()
        )
        summary["rq1_shift_vs_coverage"][task_label] = overall.to_dict(orient="records")

    # RQ2: Unseen exchangeable calibration, K=4 scaler comparison
    reg_k4 = df_out[(df_out["task"] == "reg") & (df_out["K"] == 4) & (df_out["cal_regime"] == "cal_unseen")]
    reg_k4_ds = reg_k4.groupby(["dataset", "model", "wrapper"], as_index=False)[
        ["cov90", "wsc90", "norm_width90", "nwis", "nrmse"]
    ].mean()
    summary["rq2_scaler_comparison_unseen"]["reg"] = (
        reg_k4_ds.groupby(["model", "wrapper"], as_index=False)[
            ["cov90", "wsc90", "norm_width90", "nwis", "nrmse"]
        ]
        .mean()
        .to_dict(orient="records")
    )
    cls_k4 = df_out[(df_out["task"] == "cls") & (df_out["K"] == 4) & (df_out["cal_regime"] == "cal_unseen")]
    cls_k4_ds = cls_k4.groupby(["dataset", "model", "wrapper"], as_index=False)[
        ["cov90", "avg_set_size90", "log_loss", "brier", "roc_auc"]
    ].mean()
    summary["rq2_scaler_comparison_unseen"]["cls"] = (
        cls_k4_ds.groupby(["model", "wrapper"], as_index=False)[
            ["cov90", "avg_set_size90", "log_loss", "brier", "roc_auc"]
        ]
        .mean()
        .to_dict(orient="records")
    )

    # RQ3: Fair CatBoost vs LightGBM across MMView0, MMView4, MMView8 (cal_unseen)
    reg_u = df_out[(df_out["task"] == "reg") & (df_out["cal_regime"] == "cal_unseen") & (df_out["wrapper"].isin(["MVR_none", "MVR_std", "MVR_tuned_frozen_gap"]))]
    summary["rq3_gbdt_arm_comparison"]["reg"] = (
        reg_u.groupby(["dataset", "model", "arm", "wrapper"], as_index=False)[
            ["nrmse", "nwis", "ncrps_8view", "cov90", "wsc90", "norm_width90", "train_sec"]
        ]
        .mean()
        .groupby(["model", "arm", "wrapper"], as_index=False)[
            ["nrmse", "nwis", "ncrps_8view", "cov90", "wsc90", "norm_width90", "train_sec"]
        ]
        .mean()
        .to_dict(orient="records")
    )
    cls_u = df_out[(df_out["task"] == "cls") & (df_out["cal_regime"] == "cal_unseen")]
    summary["rq3_gbdt_arm_comparison"]["cls"] = (
        cls_u.groupby(["dataset", "model", "arm", "wrapper"], as_index=False)[
            ["log_loss", "brier", "roc_auc", "cov90", "avg_set_size90", "train_sec"]
        ]
        .mean()
        .groupby(["model", "arm", "wrapper"], as_index=False)[
            ["log_loss", "brier", "roc_auc", "cov90", "avg_set_size90", "train_sec"]
        ]
        .mean()
        .to_dict(orient="records")
    )

    json_path = OUT_ROOT / "mmview_pilot_v1_summary.json"
    with open(json_path, "w") as f:
        json.dump(summary, f, indent=2)

    print(f"\nALL DONE in {summary['total_runtime_sec']}s -> {csv_path} & {json_path}")


if __name__ == "__main__":
    main()
