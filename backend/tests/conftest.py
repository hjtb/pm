import os
import tempfile
from pathlib import Path

static_dir = Path(tempfile.mkdtemp())
(static_dir / "index.html").write_text("<!DOCTYPE html><title>Kanban Studio</title>")
os.environ["STATIC_DIR"] = str(static_dir)
