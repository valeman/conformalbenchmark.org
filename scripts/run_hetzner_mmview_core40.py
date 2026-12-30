#!/usr/bin/env python3
"""Resumable Phase-1 Core-40 MulTaBench Multimodal Conformal Runner (Hetzner CPU).

Checkpoints every completed dataset atomically to /srv/mmview_core40/checkpoints/<dataset>.csv,
prefers restoring already-archived shards from ``box:mmview_pilot_archive/caches`` before
falling back to Hugging Face download + decode, verifies each checkpoint CSV, and immediately
archives & prunes that dataset's local embedding shard so root `/` stays under ~5 GB cache load.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, "/srv/pyconformal_test/src")
sys.path.insert(0, "/srv/mmview_pilot")

import pandas as pd
from huggingface_hub import hf_hub_download, snapshot_download

import mmview_cache_hygiene as hygiene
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


def stage_dataset(
    ds: str,
    is_img: bool,
    archive_remote: str | None = hygiene.DEFAULT_ARCHIVE_REMOTE,
) -> bool:
    """Stage dataset metadata/parquet and decoded embeddings (archive-first, HF fallback)."""
    out_dir = DATA_ROOT / ds
    out_dir.mkdir(parents=True, exist_ok=True)
    for fn in ("data.parquet", "metadata.json"):
        if not (out_dir / fn).exists():
            hf_hub_download(f"multabench/{ds}", filename=fn, repo_type="dataset", local_dir=str(out_dir))

    with open(out_dir / "metadata.json") as f:
        meta = json.load(f)
    df = pd.read_parquet(out_dir / "data.parquet")
    _, _, text_cols, _, _ = pilot.detect_columns(df, meta["target"], meta.get("image_col"))

    required_shards = hygiene.get_required_shards(
        is_img=is_img,
        has_text=bool(text_cols),
        model_size="small",
        size_bucket="10k",
    )

    missing_subdirs: list[str] = []
    for sub_dir, rel_paths in required_shards:
        if hygiene.shard_is_complete(CACHE_ROOT, sub_dir, ds, rel_paths):
            continue
        if hygiene.try_restore_shard_from_archive(
            CACHE_ROOT, sub_dir, ds, rel_paths, archive_remote=archive_remote
        ):
            continue
        missing_subdirs.append(sub_dir)

    if missing_subdirs:
        patterns = ["mmview_codec.py"]
        for sub_dir in missing_subdirs:
            if sub_dir.endswith("-mmview"):
                patterns.append(f"{sub_dir}/{ds}/10k/fold_*/*")
            else:
                patterns.append(f"{sub_dir}/{ds}/*")
        snapshot_download(
            "mrsergazinov/multabench-mmview-embeddings",
            repo_type="dataset",
            allow_patterns=patterns,
            local_dir=str(CACHE_ROOT),
        )
        for sub_dir in missing_subdirs:
            shard_dir = CACHE_ROOT / sub_dir / ds
            if shard_dir.exists() and list(shard_dir.rglob("*.mmz.zst")):
                subprocess.run(
                    [
                        "/srv/pyconformal_test/venv/bin/python3",
                        str(CACHE_ROOT / "mmview_codec.py"),
                        str(shard_dir),
                    ],
                    check=True,
                )
        hygiene.cleanup_compressed_shards(CACHE_ROOT, ds)
    return True


def run_one_safe(
    ds: str,
    is_img: bool,
    archive_remote: str | None = hygiene.DEFAULT_ARCHIVE_REMOTE,
    archive_before_prune: bool = True,
) -> Path | None:
    ckpt = CKPT_DIR / f"{ds}.csv"
    ok, _ = hygiene.verify_checkpoint_csv(ckpt, ds, min_rows=1)
    if ok:
        print(f"[SKIP] {ds} already checkpointed ({ckpt.stat().st_size} bytes)", flush=True)
        if hygiene.list_dataset_cache_dirs(CACHE_ROOT, ds):
            prune_res = hygiene.archive_and_prune_dataset_cache(
                dataset=ds,
                cache_root=CACHE_ROOT,
                archive_remote=archive_remote,
                archive_before_prune=archive_before_prune,
            )
            print(f"[PRUNE-STALE] {ds}: {prune_res}", flush=True)
        return ckpt

    t0 = time.perf_counter()
    print(f"[START] {ds} (is_img={is_img})", flush=True)
    try:
        stage_dataset(ds, is_img, archive_remote=archive_remote)
        # Use 8 threads per model sequentially so 16-vCPU Hetzner stays cool & fast without OOM
        pilot.THREADS_PER_MODEL = 8
        recs = pilot.run_dataset(ds, is_img)
        df = pd.DataFrame(recs)
        tmp = CKPT_DIR / f".{ds}.csv.tmp"
        df.to_csv(tmp, index=False)
        tmp.replace(ckpt)

        verified, msg = hygiene.verify_checkpoint_csv(ckpt, ds, min_rows=len(df))
        if not verified:
            raise RuntimeError(f"Post-write checkpoint verification failed for {ds}: {msg}")
        print(f"[CKPT] {ds}: {len(df)} rows in {time.perf_counter()-t0:.1f}s ({msg})", flush=True)

        prune_res = hygiene.archive_and_prune_dataset_cache(
            dataset=ds,
            cache_root=CACHE_ROOT,
            archive_remote=archive_remote,
            archive_before_prune=archive_before_prune,
        )
        du = hygiene.disk_usage_summary(CACHE_ROOT)
        print(f"[PRUNE] {ds}: reclaimed {prune_res['reclaimed_mb']} MB | disk={du}", flush=True)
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
    tmp_csv = OUT_DIR / ".mmview_core40_runs.csv.tmp"
    full.to_csv(tmp_csv, index=False)
    tmp_csv.replace(out_csv)

    meta = {
        "updated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "n_datasets_done": int(full["dataset"].nunique()),
        "datasets_done": sorted(full["dataset"].unique().tolist()),
        "total_rows": int(len(full)),
    }
    prog_path = OUT_DIR / "mmview_core40_progress.json"
    tmp_prog = OUT_DIR / ".mmview_core40_progress.json.tmp"
    tmp_prog.write_text(json.dumps(meta, indent=2))
    tmp_prog.replace(prog_path)
    print(f"[AGG] {meta['n_datasets_done']} datasets / {meta['total_rows']} rows -> {out_csv}", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--datasets", type=str, default="", help="Optional comma-separated dataset subset")
    ap.add_argument("--archive-remote", type=str, default=hygiene.DEFAULT_ARCHIVE_REMOTE)
    ap.add_argument("--no-archive", action="store_true", help="Prune local shards without rsyncing to archive")
    args = ap.parse_args()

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

    # Startup hygiene sweep: prune any previously verified caches left on disk
    sweep = hygiene.prune_verified_caches(
        cache_root=CACHE_ROOT,
        ckpt_dir=CKPT_DIR,
        archive_remote=args.archive_remote,
        archive_before_prune=not args.no_archive,
    )
    if sweep["evicted_count"]:
        print(f"[STARTUP-PRUNE] {sweep}", flush=True)

    core40 = discover_core40()
    if args.datasets:
        wanted = {s.strip() for s in args.datasets.split(",") if s.strip()}
        core40 = [(ds, is_img) for ds, is_img in core40 if ds in wanted]
    print(f"Discovered {len(core40)} core MulTaBench datasets.", flush=True)
    aggregate_all()

    for ds, is_img in core40:
        run_one_safe(
            ds,
            is_img,
            archive_remote=args.archive_remote,
            archive_before_prune=not args.no_archive,
        )
        aggregate_all()

    print("CORE-40 RUNNER FINISHED.", flush=True)


if __name__ == "__main__":
    main()
