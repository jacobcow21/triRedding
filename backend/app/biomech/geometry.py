"""Small vector and angle helpers. Pure functions, no knowledge of any sport."""

import math
from collections.abc import Sequence

from app.biomech.types import Point


def add(a: Point, b: Point) -> Point:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def sub(a: Point, b: Point) -> Point:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def scale(a: Point, k: float) -> Point:
    return (a[0] * k, a[1] * k, a[2] * k)


def dot(a: Point, b: Point) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def length(a: Point) -> float:
    return math.sqrt(dot(a, a))


def unit(a: Point) -> Point:
    return scale(a, 1 / length(a))


def midpoint(a: Point, b: Point) -> Point:
    return scale(add(a, b), 0.5)


def swing(degrees: float) -> Point:
    """A direction in the side plane. 0 hangs straight down, positive swings forward."""
    r = math.radians(degrees)
    return (math.sin(r), -math.cos(r), 0.0)


def flexion(a: Point, joint: Point, b: Point) -> float:
    """How far a hinge joint is bent, in degrees. 0 is a straight limb."""
    u, v = unit(sub(a, joint)), unit(sub(b, joint))
    return 180 - math.degrees(math.acos(max(-1.0, min(1.0, dot(u, v)))))


def side_angle(from_dir: Point, to_dir: Point) -> float:
    """Signed angle between two directions seen from the side. Positive swings forward."""
    a = math.atan2(from_dir[0], -from_dir[1])
    b = math.atan2(to_dir[0], -to_dir[1])
    return (math.degrees(b - a) + 180) % 360 - 180


def two_bone(root: Point, target: Point, upper: float, lower: float, toward: Point) -> Point:
    """Where the knee or elbow goes, given both ends of the limb.

    `toward` picks the side the joint bends to. If the target is out of reach the limb is
    drawn straight at it.
    """
    line = sub(target, root)
    reach = min(length(line), (upper + lower) * 0.9999)
    axis = unit(line)
    along = (upper**2 - lower**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(0.0, upper**2 - along**2))
    side = unit(sub(toward, scale(axis, dot(toward, axis))))
    return add(root, add(scale(axis, along), scale(side, out)))


def loop(keys: Sequence[tuple[float, float]], phase: float) -> float:
    """Smooth value at `phase` (0 to 1) through keyframes that repeat every cycle.

    Cubic Hermite with averaged slopes. The end joins the start without a kink.
    """
    phase %= 1.0
    n = len(keys)

    def at(i: int) -> tuple[float, float]:
        t, v = keys[i % n]
        return t + i // n, v

    i = max(k for k in range(-1, n) if at(k)[0] <= phase)
    (t0, v0), (t1, v1), (t2, v2), (t3, v3) = (at(i + k) for k in (-1, 0, 1, 2))
    span = t2 - t1
    m1 = (v2 - v0) / (t2 - t0) * span
    m2 = (v3 - v1) / (t3 - t1) * span
    s = (phase - t1) / span
    return (
        (2 * s**3 - 3 * s**2 + 1) * v1
        + (s**3 - 2 * s**2 + s) * m1
        + (-2 * s**3 + 3 * s**2) * v2
        + (s**3 - s**2) * m2
    )
