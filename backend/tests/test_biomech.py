"""Checks that the built-in movements are physically sensible, not that they are exact."""

import math

import pytest

from app.biomech import body
from app.biomech.library import KNEE_BEND_AT_BOTTOM, MIDFOOT, MOVEMENTS, squat_pose

BONES = {
    ("hip", "knee"): body.THIGH,
    ("knee", "ankle"): body.SHANK,
    ("shoulder", "elbow"): body.UPPER_ARM,
    ("elbow", "hand"): body.FOREARM,
}


def angle(movement_id: str, key: str) -> list[float]:
    return next(a.values for a in MOVEMENTS[movement_id].angles if a.key == key)


@pytest.mark.parametrize("movement", MOVEMENTS.values(), ids=lambda m: m.id)
def test_bones_never_stretch(movement):
    for frame in movement.frames:
        for (a, b), expected in BONES.items():
            for side in "lr":
                got = math.dist(frame[f"{a}_{side}"], frame[f"{b}_{side}"])
                assert got == pytest.approx(expected, abs=0.002)


@pytest.mark.parametrize("movement", MOVEMENTS.values(), ids=lambda m: m.id)
def test_cycle_loops_without_a_jump(movement):
    steps = [
        math.dist(a["hand_r"], b["hand_r"])
        for a, b in zip(movement.frames, movement.frames[1:] + movement.frames[:1], strict=True)
    ]
    assert steps[-1] <= max(steps[:-1]) * 1.05


@pytest.mark.parametrize("movement", MOVEMENTS.values(), ids=lambda m: m.id)
def test_phases_cover_the_whole_cycle(movement):
    edges = [0, *(p.end for p in movement.phases)]
    assert [p.start for p in movement.phases] == edges[:-1]
    assert edges[-1] == 1


def test_knee_bend_at_the_bottom_of_the_pedal_stroke():
    assert angle("pedal-stroke", "knee")[30] == pytest.approx(KNEE_BEND_AT_BOTTOM, abs=0.5)


def test_squat_keeps_the_bar_over_midfoot():
    for phase in (0, 0.25, 0.5):
        assert squat_pose(phase)["shoulder_r"][0] == pytest.approx(MIDFOOT)


def test_runner_never_goes_through_the_ground():
    for frame in MOVEMENTS["running-stride"].frames:
        assert min(point[1] for point in frame.values()) > -0.01
