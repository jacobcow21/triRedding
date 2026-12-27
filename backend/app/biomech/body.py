"""Body proportions, and the angles read off a finished frame.

Segment lengths are the usual fractions of standing height from Drillis and Contini (1966),
as reproduced in Winter, "Biomechanics and Motor Control of Human Movement". They describe an
average adult, so a real person will differ by a few percent.
"""

from app.biomech.geometry import flexion, midpoint, side_angle, sub, unit
from app.biomech.types import Frame

THIGH = 0.245
SHANK = 0.246
ANKLE_HEIGHT = 0.039
FOOT = 0.152
HEEL_BEHIND_ANKLE = 0.04
TOE_AHEAD_OF_ANKLE = FOOT - HEEL_BEHIND_ANKLE
TRUNK = 0.288
UPPER_ARM = 0.186
FOREARM = 0.20  # elbow to the middle of a closed hand
HALF_SHOULDERS = 0.129
HALF_HIPS = 0.0955
NECK_TO_HEAD = 0.115  # shoulder line to the centre of the head


def trunk_direction(frame: Frame):
    """Shoulders to hips, so it points down in someone standing upright."""
    shoulders = midpoint(frame["shoulder_l"], frame["shoulder_r"])
    hips = midpoint(frame["hip_l"], frame["hip_r"])
    return unit(sub(hips, shoulders))


def knee_flexion(frame: Frame) -> float:
    return flexion(frame["hip_r"], frame["knee_r"], frame["ankle_r"])


def elbow_flexion(frame: Frame) -> float:
    return flexion(frame["shoulder_r"], frame["elbow_r"], frame["hand_r"])


def hip_flexion(frame: Frame) -> float:
    """Thigh relative to trunk. Negative means the thigh is behind the body."""
    return side_angle(trunk_direction(frame), sub(frame["knee_r"], frame["hip_r"]))


def trunk_lean(frame: Frame) -> float:
    """Forward lean from vertical."""
    return -side_angle((0.0, -1.0, 0.0), trunk_direction(frame))
