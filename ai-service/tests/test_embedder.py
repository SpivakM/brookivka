import numpy as np
import pytest
from PIL import Image

from app import embedder as embedder_module


class _Tensor:
    def __init__(self, data):
        self.data = np.asarray(data, dtype=np.float32)

    def __getitem__(self, key):
        return _Tensor(self.data[key])

    def squeeze(self, axis):
        return _Tensor(self.data.squeeze(axis))

    def cpu(self):
        return self

    def numpy(self):
        return self.data


class _Inputs(dict):
    def to(self, device):
        self["device"] = device
        return self


class FakeProcessor:
    seen_modes = []

    def __call__(self, images, return_tensors):
        FakeProcessor.seen_modes.append(images.mode)
        return _Inputs(pixel_values="x")


class FakeModel:
    cls_vector = [3.0, 4.0, 0.0]

    def to(self, device):
        return self

    def eval(self):
        self.evaluated = True

    def __call__(self, **inputs):
        # batch=1, tokens=2 (CLS first), dim=3
        hidden = np.array([[FakeModel.cls_vector, [9.0, 9.0, 9.0]]])
        return type("Out", (), {"last_hidden_state": _Tensor(hidden)})()


@pytest.fixture
def embedder(monkeypatch):
    monkeypatch.setattr(
        embedder_module, "AutoImageProcessor",
        type("P", (), {"from_pretrained": staticmethod(lambda name: FakeProcessor())}),
    )
    monkeypatch.setattr(
        embedder_module, "AutoModel",
        type("M", (), {"from_pretrained": staticmethod(lambda name: FakeModel())}),
    )
    return embedder_module.DinoEmbedder()


def test_returns_l2_normalised_cls_token(embedder):
    vec = embedder.get_embedding(Image.new("RGB", (8, 8)))
    assert vec.dtype == np.float32
    np.testing.assert_allclose(vec, [0.6, 0.8, 0.0], rtol=1e-6)
    assert np.linalg.norm(vec) == pytest.approx(1.0)


def test_converts_image_to_rgb(embedder):
    embedder.get_embedding(Image.new("L", (8, 8)))
    assert FakeProcessor.seen_modes[-1] == "RGB"


def test_zero_vector_is_not_divided_by_zero(embedder, monkeypatch):
    monkeypatch.setattr(FakeModel, "cls_vector", [0.0, 0.0, 0.0])
    vec = embedder.get_embedding(Image.new("RGB", (8, 8)))
    assert not np.isnan(vec).any()
    np.testing.assert_array_equal(vec, [0.0, 0.0, 0.0])
