"""The built-in movements, one per discipline.

These are drawings of typical technique, not measurements of anyone. The pedal stroke and the
squat are solved from geometry. The run and the swim are hand-set keyframes that follow the
general shape of published joint-angle curves.

To add a movement, write a function that returns one frame for a phase between 0 and 1, then
register it in MOVEMENTS.
"""

import math
from collections.abc import Callable

from app.biomech import body
from app.biomech.geometry import add, loop, scale, sub, swing, two_bone, unit
from app.biomech.types import AngleSeries, Frame, Movement, Phase, Point, Scene
from app.models import Sport

FRAME_COUNT = 60

KNEE = ("knee", "Knee bend", "0° is a straight leg", body.knee_flexion)
HIP = ("hip", "Hip bend", "Thigh against trunk. Below 0° the thigh is behind you", body.hip_flexion)
TRUNK_LEAN = ("trunk", "Trunk lean", "0° is upright", body.trunk_lean)
ELBOW = ("elbow", "Elbow bend", "0° is a straight arm", body.elbow_flexion)


def _build(pose: Callable[[float], Frame], angles: list, **details) -> Movement:
    frames = [pose(i / FRAME_COUNT) for i in range(FRAME_COUNT)]
    return Movement(
        frames=[
            {name: tuple(round(c, 4) for c in point) for name, point in frame.items()}
            for frame in frames
        ],
        angles=[
            AngleSeries(
                key=key,
                label=label,
                description=description,
                values=[round(measure(frame), 1) for frame in frames],
            )
            for key, label, description, measure in angles
        ],
        source="model",
        **details,
    )


def _head(shoulders: Point, hips: Point) -> Point:
    return add(shoulders, scale(unit(sub(shoulders, hips)), body.NECK_TO_HEAD))


def _foot(ankle: Point, pitch: float) -> tuple[Point, Point]:
    """Heel and toe. 0 is flat, positive points the toes up."""
    forward = swing(90 + pitch)
    down = swing(pitch)
    sole = add(ankle, scale(down, body.ANKLE_HEIGHT))
    return (
        add(sole, scale(forward, -body.HEEL_BEHIND_ANKLE)),
        add(sole, scale(forward, body.TOE_AHEAD_OF_ANKLE)),
    )


# Run ------------------------------------------------------------------------------------------

# Phase 0 is the right foot landing. The left leg is half a cycle behind.
RUN_THIGH = [(0, 26), (0.08, 23), (0.18, 10), (0.30, -14), (0.37, -20), (0.45, -14),
             (0.58, 10), (0.70, 32), (0.80, 41), (0.90, 37)]  # fmt: skip
RUN_KNEE = [(0, 18), (0.08, 32), (0.16, 40), (0.27, 27), (0.36, 17), (0.46, 48),
            (0.58, 92), (0.68, 98), (0.80, 62), (0.92, 18)]  # fmt: skip
RUN_FOOT = [(0, 8), (0.06, 0), (0.20, 0), (0.28, -14), (0.37, -52), (0.48, -72),
            (0.62, -62), (0.78, -22), (0.90, 6)]  # fmt: skip
RUN_TOE_OFF = 0.37
RUN_LEAN = 7


def _run_leg(hip: Point, phase: float) -> dict[str, Point]:
    thigh = loop(RUN_THIGH, phase)
    knee = add(hip, scale(swing(thigh), body.THIGH))
    ankle = add(knee, scale(swing(thigh - loop(RUN_KNEE, phase)), body.SHANK))
    heel, toe = _foot(ankle, loop(RUN_FOOT, phase))
    return {"knee": knee, "ankle": ankle, "heel": heel, "toe": toe}


def _run_hip_height(phase: float) -> float:
    """On the ground, the landing foot sets the hip height. In the air, the hips arc over."""

    def standing(p: float) -> float:
        leg = _run_leg((0.0, 0.0, 0.0), p)
        return -min(leg["heel"][1], leg["toe"][1])

    step = phase % 0.5
    if step <= RUN_TOE_OFF:
        return standing(step)
    air = (step - RUN_TOE_OFF) / (0.5 - RUN_TOE_OFF)
    start, end = standing(RUN_TOE_OFF), standing(0.0)
    return start + (end - start) * air + 0.05 * air * (1 - air)


def run_pose(phase: float) -> Frame:
    hips: Point = (0.0, _run_hip_height(phase), 0.0)
    shoulders = add(hips, scale(swing(180 - RUN_LEAN), body.TRUNK))
    frame: Frame = {"head": _head(shoulders, hips)}
    for side, z, p in (("r", 1, phase), ("l", -1, phase + 0.5)):
        hip = add(hips, (0.0, 0.0, z * body.HALF_HIPS))
        shoulder = add(shoulders, (0.0, 0.0, z * body.HALF_SHOULDERS))
        # Each arm swings against the leg on its own side.
        arm = -12 - 33 * math.cos(2 * math.pi * p)
        elbow = add(shoulder, scale(swing(arm), body.UPPER_ARM))
        hand = add(elbow, scale(swing(arm + 95), body.FOREARM))
        joints = {"hip": hip, "shoulder": shoulder, "elbow": elbow, "hand": hand}
        joints |= _run_leg(hip, p)
        frame |= {f"{name}_{side}": point for name, point in joints.items()}
    return frame


# Pedal stroke ---------------------------------------------------------------------------------

RIDER_HEIGHT_M = 1.75
CRANK = 0.170 / RIDER_HEIGHT_M
SEAT_TUBE_DEGREES = 73.5
# Saddle height is solved so the knee keeps this much bend at the bottom of the stroke.
KNEE_BEND_AT_BOTTOM = 30
RIDE_LEAN = 48


def _pedal_ankle(phase: float) -> tuple[Point, float]:
    """Ankle position, and foot pitch. The ball of the foot sits on the pedal."""
    turn = 2 * math.pi * phase
    pedal: Point = (CRANK * math.sin(turn), CRANK * math.cos(turn), 0.0)
    pitch = -18 + 8 * math.sin(turn)  # heel drops a little through the downstroke
    ball_from_ankle = add(
        scale(swing(pitch), body.ANKLE_HEIGHT),
        scale(swing(90 + pitch), body.TOE_AHEAD_OF_ANKLE * 0.72),
    )
    return sub(pedal, ball_from_ankle), pitch


def _saddle() -> Point:
    bend = math.radians(180 - KNEE_BEND_AT_BOTTOM)
    leg = math.sqrt(body.THIGH**2 + body.SHANK**2 - 2 * body.THIGH * body.SHANK * math.cos(bend))
    ankle, _ = _pedal_ankle(0.5)
    tube = math.radians(SEAT_TUBE_DEGREES)
    back_up: Point = (-math.cos(tube), math.sin(tube), 0.0)
    # Point on the seat-tube line that is exactly `leg` away from the ankle.
    along = sum(a * b for a, b in zip(ankle, back_up, strict=True))
    gap_squared = sum(a * a for a in ankle) - along**2
    return scale(back_up, along + math.sqrt(leg**2 - gap_squared))


SADDLE = _saddle()
RIDE_SHOULDERS = add(SADDLE, scale(swing(180 - RIDE_LEAN), body.TRUNK))
HANDLEBAR = add(RIDE_SHOULDERS, scale(swing(42), 0.355))


def pedal_pose(phase: float) -> Frame:
    frame: Frame = {"head": add(_head(RIDE_SHOULDERS, SADDLE), (0.0, 0.03, 0.0))}
    for side, z, p in (("r", 1, phase), ("l", -1, phase + 0.5)):
        hip = add(SADDLE, (0.0, 0.0, z * body.HALF_HIPS))
        shoulder = add(RIDE_SHOULDERS, (0.0, 0.0, z * body.HALF_SHOULDERS))
        hand = add(HANDLEBAR, (0.0, 0.0, z * body.HALF_SHOULDERS))
        ankle, pitch = _pedal_ankle(p)
        ankle = add(ankle, (0.0, 0.0, z * body.HALF_HIPS))
        heel, toe = _foot(ankle, pitch)
        joints = {
            "hip": hip,
            "shoulder": shoulder,
            "elbow": two_bone(
                shoulder, hand, body.UPPER_ARM, body.FOREARM, toward=(0.0, -1.0, z * 0.3)
            ),
            "hand": hand,
            "knee": two_bone(hip, ankle, body.THIGH, body.SHANK, toward=(1.0, 0.0, 0.0)),
            "ankle": ankle,
            "heel": heel,
            "toe": toe,
        }
        frame |= {f"{name}_{side}": point for name, point in joints.items()}
    return frame


# Squat ----------------------------------------------------------------------------------------

SQUAT_SHANK = 33  # how far the shin tips forward at the bottom
SQUAT_THIGH = 96  # past 90 puts the hip below the knee
MIDFOOT = body.TOE_AHEAD_OF_ANKLE - body.FOOT / 2


def squat_pose(phase: float) -> Frame:
    depth = (1 - math.cos(2 * math.pi * phase)) / 2
    shin, thigh = 4 + (SQUAT_SHANK - 4) * depth, 2 + (SQUAT_THIGH - 2) * depth
    ankle: Point = (0.0, body.ANKLE_HEIGHT, 0.0)
    knee = add(ankle, scale(swing(180 - shin), body.SHANK))
    hips = add(knee, scale(swing(180 + thigh), body.THIGH))
    # The trunk leans just enough to keep the bar over the middle of the foot.
    lean = math.degrees(math.asin((MIDFOOT - hips[0]) / body.TRUNK))
    shoulders = add(hips, scale(swing(180 - lean), body.TRUNK))
    frame: Frame = {"head": _head(shoulders, hips)}
    for side, z in (("r", 1), ("l", -1)):
        shoulder = add(shoulders, (0.0, 0.0, z * body.HALF_SHOULDERS))
        hand = add(shoulders, (-0.015, 0.012, z * 0.235))
        heel, toe = _foot(ankle, 0)
        joints = {
            "hip": hips,
            "knee": knee,
            "ankle": ankle,
            "heel": heel,
            "toe": toe,
        }
        joints = {name: add(point, (0, 0, z * body.HALF_HIPS)) for name, point in joints.items()}
        joints |= {
            "shoulder": shoulder,
            "hand": hand,
            "elbow": two_bone(
                shoulder, hand, body.UPPER_ARM, body.FOREARM, toward=(-0.6, -1.0, 0.0)
            ),
        }
        frame |= {f"{name}_{side}": point for name, point in joints.items()}
    return frame


# Freestyle ------------------------------------------------------------------------------------

# Direction of the right upper arm and forearm. Phase 0 is the hand entering the water.
SWIM_ARM = [
    # phase, upper arm (x, y, z), forearm (x, y, z)
    (0.00, (0.97, 0.02, 0.10), (0.96, -0.28, 0.00)),
    (0.14, (0.99, -0.10, 0.08), (0.98, -0.20, 0.00)),
    (0.27, (0.88, -0.30, 0.36), (0.45, -0.89, 0.00)),
    (0.39, (0.35, -0.68, 0.64), (0.00, -0.95, -0.30)),
    (0.49, (-0.45, -0.62, 0.60), (-0.40, -0.88, -0.22)),
    (0.58, (-0.95, -0.12, 0.28), (-0.96, -0.28, 0.02)),
    (0.67, (-0.70, 0.45, 0.55), (-0.68, -0.68, 0.25)),
    (0.79, (0.10, 0.66, 0.74), (0.42, -0.84, 0.34)),
    (0.90, (0.80, 0.32, 0.45), (0.86, -0.48, 0.12)),
]
SWIM_ROLL = 35
WATER_ABOVE_SPINE = 0.045


def _swim_direction(phase: float, bone: int) -> Point:
    x, y, z = (loop([(key[0], key[bone][axis]) for key in SWIM_ARM], phase) for axis in range(3))
    return unit((x, y, z))


def _swim_roll(phase: float) -> float:
    """Degrees. Positive rolls the right shoulder down, while the right arm reaches."""
    return SWIM_ROLL * math.cos(2 * math.pi * (phase - 0.14))


def swim_pose(phase: float) -> Frame:
    roll = math.radians(_swim_roll(phase))
    hips: Point = (0.0, -0.012, 0.0)
    shoulders: Point = (body.TRUNK, 0.0, 0.0)
    frame: Frame = {"head": add(shoulders, (body.NECK_TO_HEAD, 0.0, 0.0))}
    for side, z, p in (("r", 1, phase), ("l", -1, phase + 0.5)):

        def across(half_width: float, amount: float, z: int = z) -> Point:
            return (
                0.0,
                -z * half_width * math.sin(roll * amount),
                z * half_width * math.cos(roll * amount),
            )

        shoulder = add(shoulders, across(body.HALF_SHOULDERS, 1.0))
        hip = add(hips, across(body.HALF_HIPS, 0.8))
        upper, fore = _swim_direction(p, 1), _swim_direction(p, 2)
        elbow = add(shoulder, scale((upper[0], upper[1], upper[2] * z), body.UPPER_ARM))
        hand = add(elbow, scale((fore[0], fore[1], fore[2] * z), body.FOREARM))
        # Six kicks per cycle, three with each leg.
        beat = 2 * math.pi * 3 * p
        thigh = -88 + 6 * math.sin(beat)
        bend = 9 + 8 * math.sin(beat - 1.9)
        knee = add(hip, scale(swing(thigh), body.THIGH))
        ankle = add(knee, scale(swing(thigh - bend), body.SHANK))
        toe = add(ankle, scale(swing(thigh - bend + 8), body.TOE_AHEAD_OF_ANKLE))
        joints = {"shoulder": shoulder, "elbow": elbow, "hand": hand, "hip": hip}
        joints |= {"knee": knee, "ankle": ankle, "heel": ankle, "toe": toe}
        frame |= {f"{name}_{side}": point for name, point in joints.items()}
    return frame


def _roll_of(frame: Frame) -> float:
    across = sub(frame["shoulder_r"], frame["shoulder_l"])
    return -math.degrees(math.atan2(across[1], across[2]))


# Library --------------------------------------------------------------------------------------

_KEYFRAME_NOTE = (
    "A drawing of typical technique, set by hand to follow the general shape of published "
    "joint-angle curves. It is not a measurement of you."
)

MOVEMENTS: dict[str, Movement] = {
    m.id: m
    for m in (
        _build(
            swim_pose,
            [ELBOW, ("roll", "Body roll", "Right shoulder down is positive", _roll_of)],
            id="freestyle",
            sport=Sport.swim,
            name="Freestyle stroke",
            summary="One full cycle of the right arm, with a six-beat kick.",
            cycle_seconds=2.0,
            source_note=_KEYFRAME_NOTE,
            scene=Scene(water_y=WATER_ABOVE_SPINE),
            trace="hand_r",
            phases=[
                Phase(name="Reach", start=0, end=0.2,
                      cue="Enter in front of the shoulder, not across the middle, and let the "
                          "body roll carry the arm forward."),
                Phase(name="Catch", start=0.2, end=0.34,
                      cue="Tip the fingertips down and keep the elbow high before you pull."),
                Phase(name="Pull", start=0.34, end=0.6,
                      cue="Press water back toward your feet rather than down."),
                Phase(name="Recovery", start=0.6, end=1,
                      cue="Lead with the elbow and let the forearm hang loose."),
            ],
        ),
        _build(
            pedal_pose,
            [KNEE, HIP],
            id="pedal-stroke",
            sport=Sport.bike,
            name="Pedal stroke",
            summary="One turn of the right crank, hands on the hoods.",
            cycle_seconds=60 / 85,
            source_note=(
                "Solved from geometry for a 175 cm rider on 170 mm cranks, with the saddle set "
                "to leave 30° of knee bend at the bottom. It is not a measurement of you."
            ),
            trace="knee_r",
            scene=Scene(
                crank_center=(0, 0),
                crank_radius=round(CRANK, 4),
                saddle=(round(SADDLE[0], 4), round(SADDLE[1], 4)),
                handlebar=(round(HANDLEBAR[0], 4), round(HANDLEBAR[1], 4)),
            ),
            phases=[
                Phase(name="Downstroke", start=0, end=0.42,
                      cue="Most of the power comes here. Push forward over the top, then down."),
                Phase(name="Bottom", start=0.42, end=0.58,
                      cue="The knee keeps some bend. If the hips rock to reach the pedal, the "
                          "saddle is probably too high."),
                Phase(name="Upstroke", start=0.58, end=1,
                      cue="Unweight this leg so the other one isn't lifting it."),
            ],
        ),
        _build(
            run_pose,
            [KNEE, HIP],
            id="running-stride",
            sport=Sport.run,
            name="Running stride",
            summary="One full stride of the right leg, from landing to landing.",
            cycle_seconds=0.7,
            source_note=_KEYFRAME_NOTE,
            scene=Scene(ground_y=0),
            trace="ankle_r",
            phases=[
                Phase(name="Landing", start=0, end=0.16,
                      cue="Land with the knee already bent and the foot close to under you."),
                Phase(name="Push off", start=0.16, end=0.37,
                      cue="Push the ground behind you and let the hip open."),
                Phase(name="Swing", start=0.37, end=1,
                      cue="Fold the heel up as the knee comes through, then let the leg drop."),
            ],
        ),
        _build(
            squat_pose,
            [KNEE, HIP, TRUNK_LEAN],
            id="back-squat",
            sport=Sport.strength,
            name="Back squat",
            summary="One repetition, to just below parallel.",
            cycle_seconds=3.2,
            source_note=(
                "Solved from geometry for average proportions, with the bar held over the middle "
                "of the foot. It is not a measurement of you."
            ),
            scene=Scene(ground_y=0, barbell=True),
            trace="shoulder_r",
            phases=[
                Phase(name="Down", start=0, end=0.44,
                      cue="Bend hips and knees together and keep the whole foot planted."),
                Phase(name="Bottom", start=0.44, end=0.56,
                      cue="Stay braced. Longer thighs need more forward lean, and that's fine."),
                Phase(name="Up", start=0.56, end=1,
                      cue="Drive up so hips and shoulders rise at the same rate."),
            ],
        ),
    )
}  # fmt: skip
