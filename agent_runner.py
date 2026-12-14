"""Run a LiveKit voice session with OpenAI speech models and smart-home tools."""

from __future__ import annotations

import asyncio
import os
from collections.abc import Callable

from livekit import rtc
from livekit.agents import Agent, AgentSession, RunContext, function_tool, room_io
from livekit.plugins import openai

from tools import get_light_status, turn_off_light, turn_on_light


class HomeAssistant(Agent):
    def __init__(self) -> None:
        super().__init__(
            instructions=(
                "You are a concise, friendly voice assistant for a demo smart home. "
                "Speak in the language used by the caller. Use a light-control tool only "
                "when the caller clearly asks to turn a light on or off or asks its state. "
                "The simulated lights do not control real devices."
            )
        )

    @function_tool()
    async def turn_light_on(self, context: RunContext, room: str) -> str:
        """Turn on the simulated light in a room. Room must be living_room, bedroom, kitchen, bathroom, or office."""
        return turn_on_light(room)

    @function_tool()
    async def turn_light_off(self, context: RunContext, room: str) -> str:
        """Turn off the simulated light in a room. Room must be living_room, bedroom, kitchen, bathroom, or office."""
        return turn_off_light(room)

    @function_tool()
    async def check_light(self, context: RunContext, room: str) -> str:
        """Check the simulated light state in a room. Room must be living_room, bedroom, kitchen, bathroom, or office."""
        return get_light_status(room)


async def run_agent(
    livekit_url: str,
    token: str,
    stop_event: asyncio.Event,
    on_started: Callable[[], None] | None = None,
) -> None:
    session = AgentSession(
        stt=openai.STT(
            model=os.getenv("OPENAI_STT_MODEL", "whisper-1"),
            language=os.getenv("OPENAI_STT_LANGUAGE", "fr"),
        ),
        llm=openai.LLM(model=os.getenv("OPENAI_LLM_MODEL", "gpt-4o-mini")),
        tts=openai.TTS(model=os.getenv("OPENAI_TTS_MODEL", "tts-1"), voice=os.getenv("OPENAI_TTS_VOICE", "alloy")),
    )
    room = rtc.Room()
    connected = False
    try:
        await room.connect(livekit_url, token)
        connected = True
        await session.start(
            agent=HomeAssistant(),
            room=room,
            room_options=room_io.RoomOptions(audio_input=True, audio_output=True),
        )
        if on_started is not None:
            on_started()
        await stop_event.wait()
    finally:
        await session.aclose()
        if connected:
            await room.disconnect()