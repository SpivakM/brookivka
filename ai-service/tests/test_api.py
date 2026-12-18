import json

import faiss
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import main
from tests.conftest import EMBED_DIM, FakeDetector, FakeEmbedder, jpeg_bytes, unit


@pytest.fixture
def sync_calls(monkeypatch):
    """Replace the S3 sync with a recorder so no test ever hits the network."""
    calls = []

    def fake_sync(detector, embedder, backend_url=None):
        calls.append(backend_url)
        return {"indexedViews": 0, "errors": []}

    monkeypatch.setattr(main, "build_index_from_backend_s3", fake_sync)
    return calls


@pytest.fixture
def state(monkeypatch, isolated_settings, sync_calls):
    """Loaded models, empty index. Tests tweak the fields they care about."""
    monkeypatch.setattr(main, "detector", FakeDetector())
    monkeypatch.setattr(main, "embedder", FakeEmbedder())
    monkeypatch.setattr(main, "faiss_index", None)
    monkeypatch.setattr(main, "index_metadata", [])
    return main


@pytest.fixture
def client(state):
    # No context manager → the startup hook (which loads real models) does not run.
    return TestClient(main.app)


def install_index(monkeypatch, entries):
    """entries: list of (landmark_id, view_id, vector)."""
    index = faiss.IndexFlatIP(EMBED_DIM)
    index.add(np.vstack([unit(v) for _, _, v in entries]).astype(np.float32))
    monkeypatch.setattr(main, "faiss_index", index)
    monkeypatch.setattr(
        main,
        "index_metadata",
        [{"landmarkId": lid, "viewId": view} for lid, view, _ in entries],
    )


def candidates_json(*items):
    return json.dumps(
        [
            {"landmarkId": lid, "name": f"L{lid}", "distanceMeters": dist, "bearingDegrees": bearing}
            for lid, dist, bearing in items
        ]
    )


def post_match(client, image=None, **form):
    data = {"latitude": "49.8418", "longitude": "24.0316"}
    data.update({k: str(v) for k, v in form.items()})
    files = {"image": ("frame.jpg", image if image is not None else jpeg_bytes(), "image/jpeg")}
    return client.post("/recognition/match", data=data, files=files)


# ----------------------------------------------------------------- health / ready


def test_health_reports_model_version(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "modelVersion": "test-model"}


def test_ready_returns_503_until_models_loaded(client, monkeypatch):
    monkeypatch.setattr(main, "detector", None)
    assert client.get("/ready").status_code == 503


def test_ready_reports_index_state(client, monkeypatch):
    body = client.get("/ready").json()
    assert body["status"] == "ready"
    assert body["indexLoaded"] is False
    assert body["indexedViews"] == 0

    install_index(monkeypatch, [(1, "v1", [1, 0, 0, 0, 0, 0, 0, 0])])
    body = client.get("/ready").json()
    assert body["indexLoaded"] is True
    assert body["indexedViews"] == 1


# ----------------------------------------------------------------- index management


def test_load_faiss_index_without_files_resets_state(state, monkeypatch):
    monkeypatch.setattr(main, "index_metadata", [{"landmarkId": 1}])
    main.load_faiss_index()
    assert main.faiss_index is None
    assert main.index_metadata == []


def test_load_faiss_index_reads_files(state, isolated_settings, tmp_path):
    import os

    os.makedirs(os.path.dirname(isolated_settings.faiss_index_path), exist_ok=True)
    index = faiss.IndexFlatIP(EMBED_DIM)
    index.add(unit([1, 0, 0, 0, 0, 0, 0, 0]).reshape(1, -1))
    faiss.write_index(index, isolated_settings.faiss_index_path)
    with open(isolated_settings.faiss_metadata_path, "w", encoding="utf-8") as f:
        json.dump([{"landmarkId": 5, "viewId": "a"}], f)

    main.load_faiss_index()
    assert main.faiss_index.ntotal == 1
    assert main.index_metadata == [{"landmarkId": 5, "viewId": "a"}]


def test_reload_endpoint(client):
    resp = client.post("/index/reload")
    assert resp.status_code == 200
    assert resp.json() == {"reloaded": True, "indexedViews": 0}


def test_sync_s3_passes_backend_url(client, sync_calls):
    resp = client.post("/index/sync-s3", params={"backend_url": "http://example:8082"})
    assert resp.status_code == 200
    assert resp.json()["synced"] is True
    assert sync_calls == ["http://example:8082"]


def test_sync_s3_failure_returns_502(client, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("backend down")

    monkeypatch.setattr(main, "build_index_from_backend_s3", boom)
    resp = client.post("/index/sync-s3")
    assert resp.status_code == 502
    assert "backend down" in resp.json()["detail"]


def test_sync_s3_requires_models(client, monkeypatch):
    monkeypatch.setattr(main, "embedder", None)
    assert client.post("/index/sync-s3").status_code == 503


# ----------------------------------------------------------------- /recognition/match: validation


def test_match_requires_models(client, monkeypatch):
    monkeypatch.setattr(main, "detector", None)
    assert post_match(client).status_code == 503


@pytest.mark.parametrize(
    "lat,lng",
    [("91", "24"), ("-91", "24"), ("49", "181"), ("49", "-181")],
)
def test_match_rejects_invalid_coordinates(client, lat, lng):
    resp = post_match(client, latitude=lat, longitude=lng)
    assert resp.status_code == 400
    assert resp.json()["detail"] == "Invalid GPS coordinates"


def test_match_requires_image(client):
    resp = client.post("/recognition/match", data={"latitude": "49", "longitude": "24"})
    assert resp.status_code == 422


def test_match_rejects_empty_image(client):
    resp = post_match(client, image=b"")
    assert resp.status_code == 400
    assert resp.json()["detail"] == "Empty image file"


def test_match_rejects_oversized_image(client, isolated_settings, monkeypatch):
    monkeypatch.setattr(isolated_settings, "max_image_bytes", 100)
    resp = post_match(client, image=jpeg_bytes())
    assert resp.status_code == 413


def test_match_rejects_non_image(client):
    resp = post_match(client, image=b"definitely not a jpeg")
    assert resp.status_code == 400
    assert resp.json()["detail"] == "Unsupported or corrupted image"


@pytest.mark.parametrize(
    "payload",
    ["not json", json.dumps([{"name": "missing id", "distanceMeters": 1}])],
)
def test_match_rejects_bad_candidates_json(client, payload):
    resp = post_match(client, candidatesJson=payload)
    assert resp.status_code == 400
    assert resp.json()["detail"].startswith("Invalid candidatesJson")


def test_large_image_is_downscaled_before_detection(client, state, isolated_settings, monkeypatch):
    monkeypatch.setattr(isolated_settings, "max_image_width", 32)
    monkeypatch.setattr(isolated_settings, "max_image_height", 32)
    seen = {}

    class SizeRecorder(FakeDetector):
        def detect_and_crop(self, image):
            seen["size"] = image.size
            return super().detect_and_crop(image)

    monkeypatch.setattr(main, "detector", SizeRecorder())
    post_match(client, image=jpeg_bytes(200, 100))
    assert max(seen["size"]) <= 32


# ----------------------------------------------------------------- /recognition/match: results


def test_detection_fallback_short_circuits_to_not_found(client, state, monkeypatch):
    monkeypatch.setattr(main, "detector", FakeDetector(fallback=True))
    resp = post_match(client, candidatesJson=candidates_json((1, 50, None)))
    body = resp.json()
    assert resp.status_code == 200
    assert body["status"] == "NOT_FOUND"
    assert body["detectionFallback"] is True
    assert body["bestMatch"] is None
    assert body["candidates"] == []
    assert state.embedder.calls == 0  # embedding skipped when nothing was detected


def test_match_without_candidates_is_not_found(client):
    body = post_match(client).json()
    assert body["status"] == "NOT_FOUND"
    assert body["candidates"] == []


def test_successful_match_returns_contract_fields(client, monkeypatch):
    install_index(
        monkeypatch,
        [
            (1, "ratusha_front", [1, 0, 0, 0, 0, 0, 0, 0]),
            (2, "opera_front", [0, 1, 0, 0, 0, 0, 0, 0]),
        ],
    )
    resp = post_match(client, candidatesJson=candidates_json((1, 40, 10), (2, 60, 200)))
    assert resp.status_code == 200
    body = resp.json()

    assert set(body) == {
        "status", "requestId", "bestMatch", "candidates",
        "detectionFallback", "modelVersion", "processingMs",
    }
    assert body["status"] == "MATCHED"
    assert body["bestMatch"]["landmarkId"] == 1
    assert body["bestMatch"]["matchedViewId"] == "ratusha_front"
    assert body["bestMatch"]["visualScore"] == pytest.approx(1.0)
    assert body["detectionFallback"] is False
    assert body["modelVersion"] == "test-model"
    assert isinstance(body["processingMs"], int)
    assert len(body["requestId"]) == 36
    assert [c["landmarkId"] for c in body["candidates"]] == [1, 2]


def test_visual_hits_outside_geo_candidates_are_ignored(client, monkeypatch):
    # The best visual hit (landmark 99) is not nearby, so it must not appear.
    install_index(
        monkeypatch,
        [
            (99, "far_away", [1, 0, 0, 0, 0, 0, 0, 0]),
            (1, "nearby", [0.6, 0.8, 0, 0, 0, 0, 0, 0]),
        ],
    )
    body = post_match(client, candidatesJson=candidates_json((1, 40, None))).json()
    ids = [c["landmarkId"] for c in body["candidates"]]
    assert ids == [1]
    assert body["candidates"][0]["visualScore"] == pytest.approx(0.6, abs=1e-3)


def test_best_view_per_landmark_is_used(client, monkeypatch):
    install_index(
        monkeypatch,
        [
            (1, "side", [0.5, 0.866, 0, 0, 0, 0, 0, 0]),
            (1, "front", [1, 0, 0, 0, 0, 0, 0, 0]),
        ],
    )
    body = post_match(client, candidatesJson=candidates_json((1, 40, None))).json()
    assert body["candidates"][0]["matchedViewId"] == "front"


def test_metadata_shorter_than_index_is_tolerated(client, monkeypatch):
    install_index(monkeypatch, [(1, "a", [1, 0, 0, 0, 0, 0, 0, 0]), (2, "b", [0, 1, 0, 0, 0, 0, 0, 0])])
    monkeypatch.setattr(main, "index_metadata", main.index_metadata[:1])
    resp = post_match(client, candidatesJson=candidates_json((1, 40, None), (2, 40, None)))
    assert resp.status_code == 200


def test_heading_fields_are_forwarded_to_reranker(client, monkeypatch):
    install_index(monkeypatch, [(1, "a", [1, 0, 0, 0, 0, 0, 0, 0])])
    body = post_match(
        client,
        candidatesJson=candidates_json((1, 40, 90)),
        headingDegrees=90,
        headingAccuracy=5,
        gpsAccuracyMeters=10,
    ).json()
    assert body["bestMatch"]["headingScore"] == pytest.approx(1.0)


def test_empty_index_triggers_lazy_sync_once_per_request(client, sync_calls):
    post_match(client, candidatesJson=candidates_json((1, 40, None)))
    assert sync_calls == [None]


def test_lazy_sync_failure_does_not_break_request(client, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("no backend")

    monkeypatch.setattr(main, "build_index_from_backend_s3", boom)
    resp = post_match(client, candidatesJson=candidates_json((1, 40, None)))
    assert resp.status_code == 200
    assert resp.json()["status"] == "NOT_FOUND"


def test_no_lazy_sync_when_index_present(client, monkeypatch, sync_calls):
    install_index(monkeypatch, [(1, "a", [1, 0, 0, 0, 0, 0, 0, 0])])
    post_match(client, candidatesJson=candidates_json((1, 40, None)))
    assert sync_calls == []
