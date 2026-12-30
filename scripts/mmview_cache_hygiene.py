#!/usr/bin/env python3
"""Per-dataset embedding cache hygiene & Storage Box archive helpers for MMView runners.

Ensures Hetzner root `/` stays well below disk limits across Core-40 / Full-80 runs:
1. Restore-first: prefers pulling archived decoded shards from ``box:mmview_pilot_archive/caches``
   over internal LAN before falling back to Hugging Face download + decode.
2. Checkpoint-gated eviction: immediately after a dataset's checkpoint CSV is written and
   verified (non-empty, matching dataset rows, 0 NaNs in key columns), optionally ``rsync -a``
   the dataset shard to ``box:`` (verifying 0 diffs via ``rsync -an --itemize-changes``) and
   removes ``<cache_root>/<sub_dir>/<dataset>``.
"""

from __future__ import annotations

import argparse
import csv
import os
import shutil
import subprocess
from pathlib import Path

DEFAULT_CACHE_ROOT = Path("/srv/mmview_pilot/caches")
DEFAULT_ARCHIVE_REMOTE = os.environ.get("MMVIEW_ARCHIVE_REMOTE", "box:mmview_pilot_archive/caches")
EMBEDDING_SUBDIRS_SMALL = (
    "embeddings-e5-small-mmview",
    "embeddings-e5-small-layers",
    "embeddings-dino-small-mmview",
    "embeddings-dino-small-layers",
)
CORE_CKPT_COLUMNS = ("dataset", "fold", "model", "arm", "cal_regime", "wrapper")


def parse_remote_spec(archive_remote: str | None) -> tuple[str, str] | None:
    """Split ``host:remote_dir`` into ``(host, remote_dir)``; return None if disabled."""
    if not archive_remote or ":" not in archive_remote:
        return None
    host, remote_dir = archive_remote.split(":", 1)
    host = host.strip()
    remote_dir = remote_dir.strip().rstrip("/")
    if not host or not remote_dir:
        return None
    return host, remote_dir


def get_required_shards(
    is_img: bool,
    has_text: bool,
    model_size: str = "small",
    size_bucket: str = "10k",
    n_folds: int = 6,
) -> list[tuple[str, list[Path]]]:
    """Return ``(sub_dir, expected_rel_paths)`` required for one dataset."""
    fold_files = [Path(size_bucket) / f"fold_{f}" / "embeddings.npz" for f in range(n_folds)]
    layer_files = [Path("embeddings.npz")]
    if is_img:
        shards = [
            (f"embeddings-dino-{model_size}-mmview", fold_files),
            (f"embeddings-dino-{model_size}-layers", layer_files),
        ]
        if has_text:
            shards.append((f"embeddings-e5-{model_size}-layers", layer_files))
        return shards
    return [
        (f"embeddings-e5-{model_size}-mmview", fold_files),
        (f"embeddings-e5-{model_size}-layers", layer_files),
    ]


def shard_is_complete(
    cache_root: Path,
    sub_dir: str,
    dataset: str,
    rel_paths: list[Path],
) -> bool:
    """Return True iff every expected ``embeddings.npz`` in the shard exists and is non-empty."""
    base = cache_root / sub_dir / dataset
    return all((base / rel).is_file() and (base / rel).stat().st_size > 0 for rel in rel_paths)


def try_restore_shard_from_archive(
    cache_root: Path,
    sub_dir: str,
    dataset: str,
    rel_paths: list[Path],
    archive_remote: str | None = DEFAULT_ARCHIVE_REMOTE,
) -> bool:
    """Attempt to pull an already-decoded dataset shard from ``box:`` before hitting HF."""
    if shard_is_complete(cache_root, sub_dir, dataset, rel_paths):
        return True
    parsed = parse_remote_spec(archive_remote)
    if parsed is None:
        return False
    host, remote_base = parsed
    remote_dir = f"{remote_base}/{sub_dir}/{dataset}"
    probe = subprocess.run(
        ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, "stat", remote_dir],
        capture_output=True,
        text=True,
    )
    if probe.returncode != 0:
        return False

    local_parent = cache_root / sub_dir
    local_parent.mkdir(parents=True, exist_ok=True)
    sync = subprocess.run(
        ["rsync", "-a", f"{host}:{remote_dir}", f"{local_parent}/"],
        capture_output=True,
        text=True,
    )
    if sync.returncode != 0:
        print(
            f"[CACHE] Archive restore failed for {sub_dir}/{dataset}: {sync.stderr.strip()}",
            flush=True,
        )
        return False
    ok = shard_is_complete(cache_root, sub_dir, dataset, rel_paths)
    if ok:
        print(f"[CACHE] Restored {sub_dir}/{dataset} from {host} archive", flush=True)
    return ok


def cleanup_compressed_shards(cache_root: Path, dataset: str | None = None) -> int:
    """Delete ``.mmz.zst`` files once sibling ``embeddings.npz`` is verified, plus HF ``.cache``."""
    removed = 0
    roots = list_dataset_cache_dirs(cache_root, dataset) if dataset else [cache_root]
    for root in roots:
        for zf in root.rglob("*.mmz.zst"):
            npz_sibling = zf.with_name("embeddings.npz")
            if npz_sibling.is_file() and npz_sibling.stat().st_size > 0:
                zf.unlink(missing_ok=True)
                removed += 1
    hf_meta = cache_root / ".cache"
    if hf_meta.exists():
        shutil.rmtree(hf_meta, ignore_errors=True)
    return removed


def verify_checkpoint_csv(
    ckpt_path: Path,
    dataset: str,
    min_rows: int = 1,
    required_cols: tuple[str, ...] = CORE_CKPT_COLUMNS,
) -> tuple[bool, str]:
    """Strictly verify a dataset checkpoint CSV before allowing cache eviction."""
    if not ckpt_path.is_file():
        return False, "checkpoint file missing"
    if ckpt_path.stat().st_size <= 100:
        return False, f"checkpoint file too small ({ckpt_path.stat().st_size} bytes)"
    try:
        with ckpt_path.open("r", newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            fieldnames = reader.fieldnames or []
            missing_cols = [c for c in required_cols if c not in fieldnames]
            if missing_cols:
                return False, f"missing required columns: {missing_cols}"
            row_count = 0
            for row in reader:
                row_count += 1
                if row.get("dataset") != dataset:
                    return False, "dataset column mismatch"
                for col in required_cols:
                    val = (row.get(col) or "").strip()
                    if val == "" or val.lower() in {"nan", "none", "null"}:
                        return False, f"NaN/empty found in required column {col}"
    except Exception as exc:
        return False, f"failed to read CSV: {exc}"
    if row_count < min_rows:
        return False, f"row count {row_count} < {min_rows}"
    return True, f"verified {row_count} rows"


def list_dataset_cache_dirs(cache_root: Path, dataset: str) -> list[Path]:
    """Find every ``<cache_root>/embeddings-*/<dataset>`` directory that exists."""
    dirs: list[Path] = []
    if not cache_root.exists():
        return dirs
    for sub in sorted(cache_root.glob("embeddings-*")):
        cand = sub / dataset
        if cand.is_dir():
            dirs.append(cand)
    return dirs


def dir_size_bytes(path: Path) -> int:
    """Return total byte size of all files under ``path``."""
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


def archive_and_prune_dataset_cache(
    dataset: str,
    cache_root: Path = DEFAULT_CACHE_ROOT,
    archive_remote: str | None = DEFAULT_ARCHIVE_REMOTE,
    archive_before_prune: bool = True,
    dry_run: bool = False,
) -> dict[str, object]:
    """Archive (with 0-diff verification) and remove all local embedding shards for ``dataset``."""
    shard_dirs = list_dataset_cache_dirs(cache_root, dataset)
    parsed = parse_remote_spec(archive_remote) if archive_before_prune else None
    pruned: list[str] = []
    archived: list[str] = []
    reclaimed_bytes = 0

    for local_shard in shard_dirs:
        sub_dir = local_shard.parent.name
        size_b = dir_size_bytes(local_shard)

        if parsed is not None:
            host, remote_base = parsed
            remote_parent = f"{remote_base}/{sub_dir}"
            if dry_run:
                archived.append(f"{sub_dir}/{dataset} (dry-run)")
            else:
                subprocess.run(
                    ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, "mkdir", "-p", remote_parent],
                    check=True,
                )
                subprocess.run(
                    ["rsync", "-a", str(local_shard), f"{host}:{remote_parent}/"],
                    check=True,
                )
                diff = subprocess.run(
                    ["rsync", "-an", "--itemize-changes", str(local_shard), f"{host}:{remote_parent}/"],
                    check=True,
                    capture_output=True,
                    text=True,
                )
                diff_lines = [ln for ln in diff.stdout.splitlines() if ln.strip()]
                if diff_lines:
                    raise RuntimeError(
                        f"Refusing to prune {local_shard}: archive verification had {len(diff_lines)} diff(s)"
                    )
                archived.append(f"{sub_dir}/{dataset}")

        if not dry_run:
            shutil.rmtree(local_shard)
        pruned.append(f"{sub_dir}/{dataset}")
        reclaimed_bytes += size_b

    hf_meta = cache_root / ".cache"
    if not dry_run and hf_meta.exists():
        shutil.rmtree(hf_meta, ignore_errors=True)

    return {
        "dataset": dataset,
        "archived_dirs": archived,
        "pruned_dirs": pruned,
        "reclaimed_bytes": reclaimed_bytes,
        "reclaimed_mb": round(reclaimed_bytes / (1024 * 1024), 2),
    }


def prune_verified_caches(
    cache_root: Path,
    ckpt_dir: Path,
    archive_remote: str | None = DEFAULT_ARCHIVE_REMOTE,
    archive_before_prune: bool = True,
    dry_run: bool = False,
) -> dict[str, object]:
    """Sweep ``cache_root`` and evict any dataset whose checkpoint CSV verifies cleanly."""
    datasets_seen: set[str] = set()
    if cache_root.exists():
        for sub in cache_root.glob("embeddings-*"):
            if sub.is_dir():
                for child in sub.iterdir():
                    if child.is_dir():
                        datasets_seen.add(child.name)

    evicted: list[dict[str, object]] = []
    skipped: list[str] = []
    total_bytes = 0
    for ds in sorted(datasets_seen):
        ok, _ = verify_checkpoint_csv(ckpt_dir / f"{ds}.csv", ds)
        if not ok:
            skipped.append(ds)
            continue
        res = archive_and_prune_dataset_cache(
            dataset=ds,
            cache_root=cache_root,
            archive_remote=archive_remote,
            archive_before_prune=archive_before_prune,
            dry_run=dry_run,
        )
        evicted.append(res)
        total_bytes += int(res["reclaimed_bytes"])
    return {
        "evicted_count": len(evicted),
        "skipped_unverified": skipped,
        "reclaimed_mb": round(total_bytes / (1024 * 1024), 2),
        "details": evicted,
    }


def disk_usage_summary(cache_root: Path = DEFAULT_CACHE_ROOT) -> dict[str, float]:
    """Return cache footprint and root filesystem headroom in GiB/MiB."""
    target = cache_root if cache_root.exists() else cache_root.parent
    du = shutil.disk_usage(target)
    cache_bytes = 0
    if cache_root.exists():
        for sub in cache_root.glob("embeddings-*"):
            if sub.is_dir():
                cache_bytes += dir_size_bytes(sub)
    return {
        "cache_mb": round(cache_bytes / (1024 * 1024), 2),
        "free_gb": round(du.free / (1024 ** 3), 2),
        "used_pct": round(100.0 * du.used / max(du.total, 1), 1),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cache-root", type=Path, default=DEFAULT_CACHE_ROOT)
    ap.add_argument("--ckpt-dir", type=Path, default=Path("/srv/mmview_core40/checkpoints"))
    ap.add_argument("--archive-remote", type=str, default=DEFAULT_ARCHIVE_REMOTE)
    ap.add_argument("--dataset", type=str, default="", help="Evict cache for one verified dataset")
    ap.add_argument("--prune-verified", action="store_true", help="Evict all verified checkpointed caches")
    ap.add_argument("--no-archive", action="store_true", help="Skip rsync archive before pruning")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--status", action="store_true", help="Print disk and cache usage summary")
    args = ap.parse_args()

    if args.status or (not args.dataset and not args.prune_verified):
        print(disk_usage_summary(args.cache_root), flush=True)
    if args.dataset:
        ok, msg = verify_checkpoint_csv(args.ckpt_dir / f"{args.dataset}.csv", args.dataset)
        if not ok:
            raise SystemExit(f"Checkpoint verification failed for {args.dataset}: {msg}")
        res = archive_and_prune_dataset_cache(
            dataset=args.dataset,
            cache_root=args.cache_root,
            archive_remote=args.archive_remote,
            archive_before_prune=not args.no_archive,
            dry_run=args.dry_run,
        )
        print(res, flush=True)
    if args.prune_verified:
        res = prune_verified_caches(
            cache_root=args.cache_root,
            ckpt_dir=args.ckpt_dir,
            archive_remote=args.archive_remote,
            archive_before_prune=not args.no_archive,
            dry_run=args.dry_run,
        )
        print(res, flush=True)


if __name__ == "__main__":
    main()
