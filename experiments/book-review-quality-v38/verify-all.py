"""Repository-only audit, including the one test-data change after capture."""
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

folder = Path(__file__).resolve().parent
root = folder.parents[1]
plan = json.loads((folder / "protocol.json").read_text())
fixture = "apps/api/src/ai/book-web-review-focus.test.ts"

with TemporaryDirectory() as workspace:
    # Keep the original verifier and all 214 fingerprints intact. The only
    # difference from capture is the start of a synthetic character range.
    # Reconstruct that range in a temporary copy and check the original hash.
    project = Path(workspace)
    target = project / folder.relative_to(root)
    target.mkdir(parents=True)
    for file in folder.iterdir():
        if file.is_file():
            (target / file.name).write_bytes(file.read_bytes())
    for prior in folder.parent.glob("book-review-quality-v*"):
        if prior != folder:
            (target.parent / prior.name).symlink_to(prior, target_is_directory=True)
    for name, digest in plan["frozen_source_hashes"].items():
        path = project / name
        data = (root / name).read_bytes()
        if name == fixture:
            assert data.count(b"0x6300+i") == 1
            data = data.replace(b"0x6300+i", b"0x5300+i")
        assert hashlib.sha256(data).hexdigest() == digest, name
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    for check in ("verify", "check-status", "verify-stages", "rating-summary",
                  "check-alternatives", "development-overlap", "further-reading",
                  "outcomes", "check-recovery"):
        subprocess.run(["node", str(target / (check + ".mjs"))], check=True, cwd=project)
