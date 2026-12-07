import os
import sys
import tempfile
from pathlib import Path

# DB sementara: tes tidak menyentuh database asli.
_tmp = tempfile.mkdtemp(prefix="vc_test_")
os.environ["VISIONCOLOR_DB"] = str(Path(_tmp) / "test.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
