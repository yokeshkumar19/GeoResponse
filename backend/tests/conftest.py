from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings, get_settings
from app.main import create_application


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    """Provide an isolated FastAPI TestClient backed by a temporary upload directory."""
    test_settings = Settings(
        upload_dir=tmp_path / "uploads",
        annotated_dir=tmp_path / "uploads" / "annotated",
        change_detection_dir=tmp_path / "uploads" / "change_detection",
        environment="test",
    )
    app = create_application()
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as test_client:
        yield test_client
