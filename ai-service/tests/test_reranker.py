import math

import pytest

from app.reranker import GeoCandidate, compute_heading_score, rerank_candidates


def cand(lid, distance=100.0, bearing=None, radius=150.0, name=None, object_type="BUILDING"):
    return GeoCandidate(
        landmarkId=lid,
        name=name or f"Landmark {lid}",
        objectType=object_type,
        distanceMeters=distance,
        bearingDegrees=bearing,
        visibilityRadiusMeters=radius,
    )


def run(cands, visual, gps=None, heading=None, heading_acc=None, fallback=False):
    return rerank_candidates(
        geo_candidates=cands,
        visual_matches_by_landmark=visual,
        gps_accuracy_meters=gps,
        heading_degrees=heading,
        heading_accuracy=heading_acc,
        detection_fallback=fallback,
    )


# ----------------------------------------------------------------- heading score


class TestHeadingScore:
    def test_none_when_heading_missing(self):
        assert compute_heading_score(None, 90.0) is None

    def test_none_when_bearing_missing(self):
        assert compute_heading_score(90.0, None) is None

    def test_looking_straight_at_landmark_is_one(self):
        assert compute_heading_score(90.0, 90.0) == pytest.approx(1.0)

    def test_wraps_around_north(self):
        # 350° vs 10° is a 20° difference, not 340°
        assert compute_heading_score(350.0, 10.0) == pytest.approx(math.cos(math.radians(20)))
        assert compute_heading_score(10.0, 350.0) == pytest.approx(math.cos(math.radians(20)))

    def test_perpendicular_is_about_zero(self):
        assert compute_heading_score(0.0, 90.0) == pytest.approx(0.0, abs=1e-9)

    def test_facing_away_is_clamped_to_zero(self):
        assert compute_heading_score(0.0, 180.0) == 0.0

    def test_never_negative(self):
        for heading in range(0, 360, 15):
            assert compute_heading_score(float(heading), 0.0) >= 0.0


# ----------------------------------------------------------------- rerank


@pytest.mark.usefixtures("isolated_settings")
class TestRerank:
    def test_no_candidates_is_not_found(self):
        assert run([], {}) == ("NOT_FOUND", None, [])

    def test_single_strong_candidate_is_matched(self):
        status, best, scored = run([cand(1)], {1: (0.9, "view_1")})
        assert status == "MATCHED"
        assert best.landmarkId == 1
        # visual 0.9, geo = 1 - 100/1000 = 0.9, no heading → (0.8*0.9 + 0.15*0.9) / 0.95
        assert best.score == pytest.approx(0.9, abs=1e-4)
        assert best.visualScore == pytest.approx(0.9)
        assert best.geoScore == pytest.approx(0.9)
        assert best.headingScore is None
        assert best.matchedViewId == "view_1"
        assert len(scored) == 1

    def test_results_sorted_by_score_desc(self):
        status, best, scored = run(
            [cand(1), cand(2), cand(3)],
            {1: (0.4, "a"), 2: (0.95, "b"), 3: (0.7, "c")},
        )
        assert [c.landmarkId for c in scored] == [2, 3, 1]
        assert best.landmarkId == 2

    def test_low_visual_similarity_is_not_found_but_keeps_scores(self):
        status, best, scored = run([cand(1)], {1: (0.2, "v")})
        assert status == "NOT_FOUND"
        assert best is None
        assert len(scored) == 1

    def test_candidate_without_visual_match_scores_zero_visual(self):
        status, best, scored = run([cand(1)], {})
        assert scored[0].visualScore == 0.0
        assert scored[0].matchedViewId is None
        assert status == "NOT_FOUND"

    def test_below_threshold_is_uncertain(self):
        # visual 0.5, geo 0.1 → (0.4 + 0.015) / 0.95 ≈ 0.437 < 0.62
        status, best, _ = run([cand(1, distance=900)], {1: (0.5, "v")})
        assert status == "UNCERTAIN"
        assert best.landmarkId == 1
        assert best.score == pytest.approx(0.4368, abs=1e-4)

    def test_small_margin_between_top_two_is_uncertain(self):
        status, best, scored = run([cand(1), cand(2)], {1: (0.90, "a"), 2: (0.88, "b")})
        assert status == "UNCERTAIN"
        assert best.landmarkId == 1
        assert scored[0].score - scored[1].score < 0.07

    def test_clear_margin_between_top_two_is_matched(self):
        status, best, _ = run([cand(1), cand(2)], {1: (0.95, "a"), 2: (0.50, "b")})
        assert status == "MATCHED"
        assert best.landmarkId == 1

    def test_geo_score_uses_larger_of_visibility_radius_and_default(self, isolated_settings):
        # visibility radius 2000 > default 1000 → geo = 1 - 500/2000
        _, _, scored = run([cand(1, distance=500, radius=2000)], {1: (0.9, "v")})
        assert scored[0].geoScore == pytest.approx(0.75)
        # visibility radius 150 < default 1000 → default wins
        _, _, scored = run([cand(1, distance=500, radius=150)], {1: (0.9, "v")})
        assert scored[0].geoScore == pytest.approx(0.5)

    def test_geo_score_clamped_to_zero_when_far(self):
        _, _, scored = run([cand(1, distance=5000)], {1: (0.9, "v")})
        assert scored[0].geoScore == 0.0

    def test_gps_accuracy_reduces_effective_distance(self):
        _, _, scored = run([cand(1, distance=100)], {1: (0.9, "v")}, gps=50)
        assert scored[0].geoScore == pytest.approx(0.95)
        # accuracy bigger than distance never pushes geo above 1
        _, _, scored = run([cand(1, distance=100)], {1: (0.9, "v")}, gps=500)
        assert scored[0].geoScore == pytest.approx(1.0)

    def test_negative_gps_accuracy_is_ignored(self):
        _, _, scored = run([cand(1, distance=100)], {1: (0.9, "v")}, gps=-30)
        assert scored[0].geoScore == pytest.approx(0.9)

    def test_reliable_heading_is_included_in_score(self):
        status, best, _ = run(
            [cand(1, bearing=90.0)], {1: (0.9, "v")}, heading=90.0, heading_acc=10.0
        )
        assert best.headingScore == pytest.approx(1.0)
        # 0.8*0.9 + 0.15*0.9 + 0.05*1.0
        assert best.score == pytest.approx(0.905, abs=1e-4)

    def test_heading_without_accuracy_is_treated_as_reliable(self):
        _, best, _ = run([cand(1, bearing=90.0)], {1: (0.9, "v")}, heading=90.0)
        assert best.headingScore == pytest.approx(1.0)

    def test_inaccurate_heading_is_ignored(self):
        _, best, _ = run(
            [cand(1, bearing=90.0)], {1: (0.9, "v")}, heading=90.0, heading_acc=50.0
        )
        assert best.headingScore is None
        assert best.score == pytest.approx(0.9, abs=1e-4)

    def test_heading_breaks_tie_between_equal_candidates(self):
        status, best, scored = run(
            [cand(1, bearing=270.0), cand(2, bearing=90.0)],
            {1: (0.9, "a"), 2: (0.9, "b")},
            heading=90.0,
            heading_acc=5.0,
        )
        assert best.landmarkId == 2
        assert scored[0].score > scored[1].score

    def test_detection_fallback_applies_visual_penalty(self):
        _, _, normal = run([cand(1)], {1: (0.9, "v")})
        _, _, fallback = run([cand(1)], {1: (0.9, "v")}, fallback=True)
        assert fallback[0].visualScore == pytest.approx(0.81)
        assert fallback[0].score < normal[0].score

    def test_visual_score_clamped_to_one(self):
        _, _, scored = run([cand(1)], {1: (1.3, "v")})
        assert scored[0].visualScore == 1.0

    def test_negative_cosine_is_mapped_into_unit_range(self):
        _, _, scored = run([cand(1)], {1: (-0.5, "v")})
        assert scored[0].visualScore == pytest.approx(0.25)

    def test_output_fields_are_rounded_and_copied(self):
        _, _, scored = run(
            [cand(7, distance=123.4567, bearing=45.6789, name="Ратуша", object_type="SCULPTURE")],
            {7: (0.912345, "v")},
        )
        c = scored[0]
        assert c.name == "Ратуша"
        assert c.objectType == "SCULPTURE"
        assert c.distanceMeters == 123.46
        assert c.bearingDegrees == 45.68
        assert c.visualScore == 0.9123

    @pytest.mark.xfail(
        strict=True,
        reason=(
            "Known issue: visual score is not monotonic around 0. A cosine of -0.01 is "
            "mapped to 0.495 while +0.01 stays 0.01, so a slightly negative match can "
            "outrank a slightly positive one. Remove this xfail once the mapping is fixed."
        ),
    )
    def test_visual_score_is_monotonic_in_cosine_similarity(self):
        _, _, slightly_negative = run([cand(1)], {1: (-0.01, "v")})
        _, _, slightly_positive = run([cand(1)], {1: (0.01, "v")})
        assert slightly_positive[0].visualScore >= slightly_negative[0].visualScore
