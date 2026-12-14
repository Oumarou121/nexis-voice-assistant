# Nexis Voice Assistant

A real-time voice room demo using FastAPI, LiveKit Agents, browser audio, and OpenAI speech models. The agent can change the in-memory state of five **simulated** smart-home lights through typed function tools. It does not control physical devices.

## Features

- Short-lived, room-scoped LiveKit tokens generated on the server.
- Browser connection with microphone capture and remote agent audio playback.
- LiveKit AgentSession configured with STT, LLM, and TTS providers.
- Function tools validate room names and maintain deterministic demo state.
- Start, stop, and status endpoints share one managed agent task.
- Credentials stay in a local `.env` file, excluded from Git.

## Requirements and setup (Windows PowerShell)

Use Python 3.11 or newer and [uv](https://docs.astral.sh/uv/).

```powershell
cd C:\Dev\IA\05-livekit-voice-assistant
uv venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
Copy-Item .env.example .env
notepad .env
uv run --python .venv\Scripts\python.exe uvicorn main:app --host 127.0.0.1 --port 8000
```

Fill `.env` with credentials from a LiveKit Cloud project (or a compatible self-hosted server) and an OpenAI API key. Set the STT language (`fr` by default) and STT/LLM/TTS model names there if needed. Keep this service bound to localhost for the demo: the control endpoints are intended for one local user, not public exposure.

Open [http://127.0.0.1:8000](http://127.0.0.1:8000), start the assistant, then connect the browser microphone. Browser microphone access works on localhost. Stop the assistant when finished.

## Endpoints

- `GET /health` — API health.
- `GET /status` — current agent state and room.
- `GET /token?identity=browser-user` — 15-minute token for the configured room.
- `POST /start_agent` — start one assistant session.
- `POST /stop_agent` — gracefully stop and disconnect the assistant.
- `GET /docs` — interactive API reference.

## Smart-home tools

The assistant supports `living_room`, `bedroom`, `kitchen`, `bathroom`, and `office`. Its state lives only in process memory and resets when the app restarts. Tool calls are mediated by LiveKit's typed function-tool interface rather than having the model return executable JSON.

## Project structure

- `main.py` — local FastAPI UI/API and agent lifecycle.
- `agent_runner.py` — LiveKit room and voice session.
- `tools.py` — validated simulated light state.
- `index.html`, `styles.css`, `script.js` — browser client.

## Limits

This is a development demo. It needs network access to LiveKit and OpenAI services, incurs provider usage costs, and is not configured for multi-tenant/public deployment. The UI uses the LiveKit browser SDK from jsDelivr.

## Origin, standalone status and attribution

This is a newly created standalone GitHub repository, not a GitHub fork. Its history retains the earlier voice-assistant starting commit by Ahmed; Oumarou's later work adds a LiveKit Agents session, typed simulated-light tools, managed start/stop controls, room-scoped tokens, and a Nexis-themed browser client. See `UPSTREAM.md` for provenance and retain the applicable source credits and licence.

## Maintainer

Oumarou Mamoudou Saidou — [@Oumarou121](https://github.com/Oumarou121)
