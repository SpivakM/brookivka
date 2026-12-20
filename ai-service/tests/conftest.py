"""Shared fixtures for the AI service tests.

The real detector (YOLO / ultralytics) and embedder (DINOv2 / torch + transformers)
are heavy and need model weights. Unit tests must not download or load them, so:

* if those packages are not installed, light stub modules are registered in
  ``sys.modules`` so ``app.detector`` / ``app.embedder`` can still be imported;
* the FastAPI tests swap the global detector/embedder for small fakes.
"""
import io
import sys
import types
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _stub_module(name: str, **attrs) -> None:
    try:
        __import__(name)
    except Exception:
        module = types.ModuleType(name)
        for key, value in attrs.items():
            setattr(module, key, value)
        sys.modules[name] = module


class _StubYOLO:  # pragma: no cover - replaced in tests
    def __init__(self, *args, **kwargs):
        raise RuntimeError("ultralytics is not installed; tests must patch YOLO")


def _no_grad():
    def decorator(fn):
        return fn

    return decorator


_stub_module("ultralytics", YOLO=_StubYOLO)
_stub_module(
    "torch",
    no_grad=_no_grad,
    cuda=types.SimpleNamespace(is_available=lambda: False),
)
_stub_module("transformers", AutoImageProcessor=object, AutoModel=object)


# --------------------------------------------------------------------------- helpers

EMBED_DIM = 8


def unit(vec) -> np.ndarray:
    v = np.asarray(vec, dtype=np.float32)
    return v / np.linalg.norm(v)


def jpeg_bytes(width: int = 64, height: int = 48, color=(120, 90, 60)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="JPEG")
    return buf.getvalue()


class FakeDetector:
    """Returns the image unchanged; ``fallback`` controls whether a building was 'found'."""

    def __init__(self, fallback: bool = False, confidence: float = 0.9):
        self.fallback = fallback
        self.confidence = confidence
        self.calls = 0

    def detect_and_crop(self, image):
        self.calls += 1
        return image, self.fallback, 0.0 if self.fallback else self.confidence


class FakeEmbedder:
    """Always returns the configured vector (L2-normalised)."""

    def __init__(self, vector=None):
        self.vector = unit(vector if vector is not None else [1, 0, 0, 0, 0, 0, 0, 0])
        self.calls = 0

    def get_embedding(self, image):
        self.calls += 1
        return self.vector.copy()


@pytest.fixture
def isolated_settings(tmp_path, monkeypatch):
    """Point index files at a temp dir and pin the scoring weights the tests assume."""
    from app.config import settings

    monkeypatch.setattr(settings, "faiss_index_path", str(tmp_path / "index" / "landmarks.faiss"))
    monkeypatch.setattr(settings, "faiss_metadata_path", str(tmp_path / "index" / "metadata.json"))
    monkeypatch.setattr(settings, "embedding_dimension", EMBED_DIM)
    monkeypatch.setattr(settings, "visual_weight", 0.80)
    monkeypatch.setattr(settings, "geo_weight", 0.15)
    monkeypatch.setattr(settings, "heading_weight", 0.05)
    monkeypatch.setattr(settings, "match_threshold", 0.62)
    monkeypatch.setattr(settings, "match_margin_threshold", 0.07)
    monkeypatch.setattr(settings, "geo_search_radius_meters", 1000.0)
    monkeypatch.setattr(settings, "max_image_bytes", 8 * 1024 * 1024)
    monkeypatch.setattr(settings, "max_image_width", 1920)
    monkeypatch.setattr(settings, "max_image_height", 1920)
    monkeypatch.setattr(settings, "model_version", "test-model")
    return settings
