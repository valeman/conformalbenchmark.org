#!/usr/bin/env python3
"""Resumable Phase-1 Core-40 MulTaBench Multimodal Conformal Runner (Hetzner CPU).

Checkpoints every completed dataset atomically to /srv/mmview_core40/checkpoints/<dataset>.csv,
downloads & decodes embeddings on demand (removing raw .mmz.zst after SHA-256 verification),
and evaluates CatBoost + LightGBM across MMView0 / MMView4 / MMView8 under both
cal_in_train and cal_unseen regimes using pyconformal.multiview (including both marginal
embedding shift and score-memorization shift diagnostics).
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

sys.path.insert(0, "/srv/pyconformal_test/src")
sys.path.insert(0, "/srv/mmview_pilot")

import numpy as np
import pandas as pd
from huggingface_hub import hf_hub_download, snapshot_download

import run_hetzner_mmview_pilot as pilot

BASE_DIR = Path("/srv/mmview_core40")
CKPT_DIR = BASE_DIR / "checkpoints"
OUT_DIR = BASE_DIR / "results"
CACHE_ROOT = Path("/srv/mmview_pilot/caches")
DATA_ROOT = Path("/srv/mmview_pilot/datasets")


def discover_core40() -> list[tuple[str, bool]]:
    """Return all official core-* datasets present on mrsergazinov/multabench-mmview-embeddings."""
    ds_list: list[tuple[str, bool]] = []
    seen = set()
    for sub, is_img in [
        ("embeddings-e5-small-mmview", False),
        ("embeddings-dino-small-mmview", True),
    ]:
        url = f"https://huggingface.co/api/datasets/mrsergazinov/multabench-mmview-embeddings/tree/main/{sub}"
        items = json.loads(urllib.request.urlopen(url, timeout=30).read().decode("utf-8"))
        for it in sorted(items, key=lambda x: x["path"]):
            name = it["path"].split("/")[-1]
            if name.startswith("core-") and name not in seen:
                seen.add(name)
                ds_list.append((name, is_img))
    return sorted(ds_list)


def stage_dataset(ds: str, is_img: bool) -> bool:
    """Download & decode embeddings + parquet/metadata if not already staged."""
    out_dir = DATA_ROOT / ds
    out_dir.mkdir(parents=True, exist_ok=True)
    for fn in ("data.parquet", "metadata.json"):
        if not (out_dir / fn).exists():
            hf_hub_download(f"multabench/{ds}", filename=fn, repo_type="dataset", local_dir=str(out_dir))

    meta = json.load(open(out_dir / "metadata.json"))
    df = pd.read_parquet(out_dir / "data.parquet")
    _, _, text_cols, _, _ = pilot.detect_columns(df, meta["target"], meta.get("image_col"))

    tuned_sub = "embeddings-dino-small-mmview" if is_img else "embeddings-e5-small-mmview"
    # Check if fold_5 npz already decoded
    need_dl = not (CACHE_ROOT / tuned_sub / ds / "10k" / "fold_5" / "embeddings.npz").exists()
    if need_dl:
        patterns = ["mmview_codec.py", f"{tuned_sub}/{ds}/10k/fold_*/*"]
        if is_img:
            patterns.append(f"embeddings-dino-small-layers/{ds}/*")
        if text_cols:
            patterns.append(f"embeddings-e5-small-layers/{ds}/*")
        snapshot_download(
            "mrsergazinov/multabench-mmview-embeddings",
            repo_type="dataset",
            allow_patterns=patterns,
            local_dir=str(CACHE_ROOT),
        )
        subprocess.run(
            ["/srv/pyconformal_test/venv/bin/python3", str(CACHE_ROOT / "mmview_codec.py"), str(CACHE_ROOT)],
            check=True,
        )
        # Reclaim compressed .mmz.zst space once .npz is verified
        for zf in CACHE_ROOT.rglob("*.mmz.zst"):
            npz_sibling = zf.with_name("embeddings.npz")
            if npz_sibling.exists():
                zf.unlink(missing_ok=True)
    return True


def run_one_safe(ds: str, is_img: bool) -> Path | None:
    ckpt = CKPT_DIR / f"{ds}.csv"
    if ckpt.exists() and ckpt.stat().st_size > 100:
        print(f"[SKIP] {ds} already checkpointed ({ckpt.stat().st_size} bytes)", flush=True)
        return ckpt
    t0 = time.perf_counter()
    print(f"[START] {ds} (is_img={is_img})", flush=True)
    try:
        stage_dataset(ds, is_img)
        # Use 8 threads per model sequentially so 16-vCPU Hetzner stays cool & fast without OOM
        pilot.THREADS_PER_MODEL = 8
        recs = pilot.run_dataset(ds, is_img)
        df = pd.DataFrame(recs)
        tmp = CKPT_DIR / f".{ds}.csv.tmp"
        df.to_csv(tmp, index=False)
        tmp.replace(ckpt)
        print(f"[CKPT] {ds}: {len(df)} rows in {time.perf_counter()-t0:.1f}s", flush=True)
        return ckpt
    except Exception as e:
        print(f"[ERROR] {ds}: {type(e).__name__}: {e}", flush=True)
        return None


def aggregate_all() -> None:
    frames = []
    for p in sorted(CKPT_DIR.glob("*.csv")):
        if p.stat().st_size > 100:
            frames.append(pd.read_csv(p))
    if not frames:
        return
    full = pd.concat(frames, ignore_index=True)
    out_csv = OUT_DIR / "mmview_core40_runs.csv"
    full.to_csv(out_csv, index=False)
    meta = {
        "updated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "n_datasets_done": int(full["dataset"].nunique()),
        "datasets_done": sorted(full["dataset"].unique().tolist()),
        "total_rows": int(len(full)),
    }
    (OUT_DIR / "mmview_core40_progress.json").write_text(json.dumps(meta, indent=2))
    print(f"[AGG] {meta['n_datasets_done']} datasets / {meta['total_rows']} rows -> {out_csv}", flush=True)


def main() -> None:
    CKPT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Seed checkpoints from completed Phase-0 pilot CSV if present!
    pilot_csv = Path("/srv/mmview_pilot/results/mmview_pilot_v1_runs.csv")
    if pilot_csv.exists():
        df_p = pd.read_csv(pilot_csv)
        for ds, grp in df_p.groupby("dataset"):
            ckpt = CKPT_DIR / f"{ds}.csv"
            if not ckpt.exists():
                grp.to_csv(ckpt, index=False)
                print(f"[SEEDED] {ds} ({len(grp)} rows) from pilot", flush=True)

    core40 = discover_core40()
    print(f"Discovered {len(core40)} core MulTaBench datasets.", flush=True)
    aggregate_all()

    for ds, is_img in core40:
        run_one_safe(ds, is_img)
        aggregate_all()

    print("CORE-40 RUNNER FINISHED.", flush=True)


if __name__ == "__main__":
    main()
