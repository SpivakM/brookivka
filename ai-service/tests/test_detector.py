import io

import numpy as np
import pytest
from PIL import Image

from app import detector as detector_module


class _T:
    """Minimal stand-in for a torch tensor: supports .cpu().numpy() and indexing."""

    def __init__(self, data):
        self._data = np.asarray(data, dtype=np.float32)

    def cpu(self):
        return self

    def numpy(self):
        return self._data

    def __getitem__(self, i):
        return _T(self._data[i])

    def __len__(self):
        return len(self._data)


class _Boxes:
    def __init__(self, xyxy, conf):
        self.xyxy = _T(xyxy)
        self.conf = _T(conf)

    def __len__(self):
        return len(self.conf)


class _Result:
    def __init__(self, boxes):
        self.boxes = boxes


class FakeYOLO:
    def __init__(self, xyxy=(), conf=()):
        self._boxes = _Boxes(list(xyxy), list(conf))
        self.predict_kwargs = None

    def predict(self, **kwargs):
        self.predict_kwargs = kwargs
        return [_Result(self._boxes)]


@pytest.fixture
def make_detector(monkeypatch, isolated_settings):
    monkeypatch.setattr(isolated_settings, "detection_confidence_threshold", 0.25)

    def factory(xyxy=(), conf=()):
        model = FakeYOLO(xyxy, conf)
        monkeypatch.setattr(detector_module, "YOLO", lambda path: model)
        return detector_module.ObjectDetector()

    return factory


def img(w=100, h=100, mode="RGB"):
    return Image.new(mode, (w, h))


def test_no_boxes_returns_original_with_fallback(make_detector):
    original = img()
    cropped, fallback, conf = make_detector().detect_and_crop(original)
    assert fallback is True
    assert conf == 0.0
    assert cropped.size == original.size


def test_crops_best_box_with_ten_percent_padding(make_detector):
    det = make_detector(xyxy=[[20, 20, 70, 80]], conf=[0.9])
    cropped, fallback, conf = det.detect_and_crop(img())
    assert fallback is False
    assert conf == pytest.approx(0.9)
    # box 50x60 → pad 5x6 → (15, 14, 75, 86)
    assert cropped.size == (60, 72)


def test_padding_is_clamped_to_image_bounds(make_detector):
    det = make_detector(xyxy=[[0, 0, 100, 100]], conf=[0.8])
    cropped, fallback, _ = det.detect_and_crop(img())
    assert fallback is False
    assert cropped.size == (100, 100)


def test_tiny_boxes_are_ignored(make_detector):
    # 10x10 on 100x100 = 1% of the frame (< 2%)
    det = make_detector(xyxy=[[0, 0, 10, 10]], conf=[0.99])
    _, fallback, conf = det.detect_and_crop(img())
    assert fallback is True
    assert conf == 0.0


def test_low_confidence_boxes_are_ignored(make_detector):
    det = make_detector(xyxy=[[10, 10, 90, 90]], conf=[0.1])
    _, fallback, _ = det.detect_and_crop(img())
    assert fallback is True


def test_prefers_large_box_over_slightly_more_confident_small_one(make_detector):
    det = make_detector(
        xyxy=[[0, 0, 20, 20], [10, 10, 90, 90]],  # 4% vs 64% of the frame
        conf=[0.95, 0.85],
    )
    _, _, conf = det.detect_and_crop(img())
    assert conf == pytest.approx(0.85)


def test_accepts_raw_bytes_and_non_rgb_images(make_detector):
    det = make_detector(xyxy=[[20, 20, 70, 80]], conf=[0.9])

    buf = io.BytesIO()
    img(mode="L").save(buf, format="PNG")
    cropped, fallback, _ = det.detect_and_crop(buf.getvalue())
    assert fallback is False and cropped.mode == "RGB"

    cropped, fallback, _ = det.detect_and_crop(img(mode="RGBA"))
    assert fallback is False and cropped.mode == "RGB"


def test_passes_confidence_threshold_to_model(make_detector):
    det = make_detector()
    det.detect_and_crop(img())
    assert det.model.predict_kwargs["conf"] == 0.25
    assert det.model.predict_kwargs["source"].shape == (100, 100, 3)
