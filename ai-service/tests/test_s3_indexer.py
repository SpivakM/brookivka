import json

import faiss
import pytest
from PIL import Image

from app import s3_indexer
from app.config import Settings
from tests.conftest import EMBED_DIM, FakeDetector, FakeEmbedder


@pytest.fixture
def backend(monkeypatch, isolated_settings):
    """Fake backend + CDN. Set ``state['landmarks']`` and ``state['broken']`` per test."""
    state = {"landmarks": [], "broken": set(), "fetched": [], "downloaded": []}

    def fake_fetch(url, timeout=15):
        state["fetched"].append(url)
        return state["landmarks"]

    def fake_download(url, timeout=15):
        state["downloaded"].append(url)
        if url in state["broken"]:
            raise OSError("404 from CDN")
        return Image.new("RGB", (40, 30))

    monkeypatch.setattr(s3_indexer, "_fetch_json", fake_fetch)
    monkeypatch.setattr(s3_indexer, "_download_image_to_ram", fake_download)
    return state


def build(backend_url="http://backend:8082/"):
    return s3_indexer.build_index_from_backend_s3(FakeDetector(), FakeEmbedder(), backend_url=backend_url)


def read_outputs(settings):
    index = faiss.read_index(settings.faiss_index_path)
    with open(settings.faiss_metadata_path, encoding="utf-8") as f:
        return index, json.load(f)


def test_queries_nearby_endpoint_with_trailing_slash_stripped(backend):
    summary = build("http://backend:8082/")
    assert backend["fetched"] == [
        "http://backend:8082/api/landmarks/nearby?lat=49.8415&lng=24.0310&radius=50000"
    ]
    assert summary["sourceBackend"] == "http://backend:8082"


def test_indexes_every_photo_and_writes_files(backend, isolated_settings):
    backend["landmarks"] = [
        {"id": 1, "photoUrls": ["https://cdn/1/a.jpg", "https://cdn/1/b.jpg"], "photoUrl": "https://cdn/1/a.jpg"},
        {"id": 2, "photoUrl": "https://cdn/2/a.jpg"},
    ]
    summary = build()

    assert summary["indexedViews"] == 3
    assert summary["totalFetchedFromBackend"] == 2
    assert summary["errors"] == []
    # photoUrl duplicated inside photoUrls is downloaded once
    assert backend["downloaded"].count("https://cdn/1/a.jpg") == 1

    index, metadata = read_outputs(isolated_settings)
    assert index.ntotal == 3
    assert index.d == EMBED_DIM
    assert metadata[0] == {
        "landmarkId": 1,
        "viewId": "s3_view_1",
        "sourceUrl": "https://cdn/1/a.jpg",
        "detectionFallback": False,
    }
    assert [m["landmarkId"] for m in metadata] == [1, 1, 2]


def test_skips_landmarks_without_id_or_photos(backend, isolated_settings):
    backend["landmarks"] = [
        {"id": None, "photoUrl": "https://cdn/x.jpg"},
        {"id": 3, "photoUrls": [], "photoUrl": ""},
        {"id": 4, "photoUrls": ["  ", 42, None]},
    ]
    summary = build()
    assert summary["indexedViews"] == 0
    assert backend["downloaded"] == []
    index, metadata = read_outputs(isolated_settings)
    assert index.ntotal == 0
    assert metadata == []


def test_broken_photos_are_reported_but_do_not_stop_indexing(backend, isolated_settings):
    backend["landmarks"] = [{"id": 1, "photoUrls": ["https://cdn/ok.jpg", "https://cdn/broken.jpg"]}]
    backend["broken"] = {"https://cdn/broken.jpg"}
    summary = build()
    assert summary["indexedViews"] == 1
    assert summary["errors"] == [
        {"landmarkId": 1, "url": "https://cdn/broken.jpg", "error": "404 from CDN"}
    ]


def test_uses_settings_backend_url_by_default(backend, isolated_settings, monkeypatch):
    monkeypatch.setattr(isolated_settings, "backend_base_url", "http://configured:9000/")
    s3_indexer.build_index_from_backend_s3(FakeDetector(), FakeEmbedder())
    assert backend["fetched"][0].startswith("http://configured:9000/api/")


def test_effective_backend_url_strips_trailing_slash():
    assert Settings(backend_base_url="http://x:1///").effective_backend_url == "http://x:1"
