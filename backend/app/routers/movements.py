from fastapi import APIRouter, HTTPException

from app.biomech.library import MOVEMENTS
from app.biomech.types import Movement, MovementSummary

router = APIRouter(prefix="/movements", tags=["movements"])


@router.get("")
def list_movements() -> list[MovementSummary]:
    return [
        MovementSummary(**m.model_dump(include={"id", "sport", "name"})) for m in MOVEMENTS.values()
    ]


@router.get("/{movement_id}")
def read_movement(movement_id: str) -> Movement:
    movement = MOVEMENTS.get(movement_id)
    if movement is None:
        raise HTTPException(404, "Movement not found")
    return movement
