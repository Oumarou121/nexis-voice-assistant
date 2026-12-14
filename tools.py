"""Deterministic, in-memory smart-home actions exposed to the voice agent."""

from enum import Enum


class Room(str, Enum):
    LIVING_ROOM = "living_room"
    BEDROOM = "bedroom"
    KITCHEN = "kitchen"
    BATHROOM = "bathroom"
    OFFICE = "office"


_light_state = {room: False for room in Room}


def _room(value: str) -> Room:
    try:
        return Room(value.strip().lower())
    except (ValueError, AttributeError) as exc:
        choices = ", ".join(room.value for room in Room)
        raise ValueError(f"Unknown room '{value}'. Choose one of: {choices}.") from exc


def turn_on_light(room: str) -> str:
    selected = _room(room)
    _light_state[selected] = True
    return f"The simulated light in the {selected.value.replace('_', ' ')} is now on."


def turn_off_light(room: str) -> str:
    selected = _room(room)
    _light_state[selected] = False
    return f"The simulated light in the {selected.value.replace('_', ' ')} is now off."


def get_light_status(room: str) -> str:
    selected = _room(room)
    state = "on" if _light_state[selected] else "off"
    return f"The simulated light in the {selected.value.replace('_', ' ')} is currently {state}."