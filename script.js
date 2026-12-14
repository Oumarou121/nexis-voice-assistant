"use strict";

let room = null;
const byId = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const response = await fetch(path, { headers: { "Accept": "application/json", ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
  return data;
}

function showMessage(message, kind = "success") {
  const node = byId("agentMessage");
  node.textContent = message;
  node.className = `message ${kind}`;
}

async function checkStatus() {
  try {
    const data = await api("/status");
    const status = data.state.charAt(0).toUpperCase() + data.state.slice(1);
    byId("statusText").textContent = status;
    byId("roomLabel").textContent = `Room: ${data.room}`;
    byId("statusIndicator").classList.toggle("active", data.agent_running);
    byId("startAgentBtn").classList.toggle("hidden", data.agent_running);
    byId("stopAgentBtn").classList.toggle("hidden", !data.agent_running);
    if (data.error) showMessage(data.error, "error");
  } catch (error) {
    byId("statusText").textContent = "API unavailable";
    showMessage(error.message, "error");
  }
}

async function connectToRoom() {
  if (!window.LivekitClient) {
    showMessage("LiveKit browser SDK did not load. Check your internet connection and reload.", "error");
    return;
  }
  const identity = byId("identity").value.trim();
  if (!identity) {
    showMessage("Enter a room identity first.", "error");
    return;
  }
  byId("connectBtn").disabled = true;
  try {
    const credentials = await api(`/token?identity=${encodeURIComponent(identity)}`);
    room = new LivekitClient.Room();
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track) => {
      if (track.kind !== LivekitClient.Track.Kind.Audio) return;
      const audio = track.attach();
      audio.autoplay = true;
      byId("remoteAudio").appendChild(audio);
    });
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((element) => element.remove()));
    room.on(LivekitClient.RoomEvent.Disconnected, () => {
      room = null;
      updateConnection(false);
    });
    await room.connect(credentials.url, credentials.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    updateConnection(true);
    byId("connectionText").textContent = `Connected to ${credentials.room} as ${identity}.`;
    showMessage("Microphone connected. You can start speaking.");
  } catch (error) {
    if (room) await room.disconnect().catch(() => {});
    room = null;
    showMessage(`Could not connect: ${error.message}`, "error");
  } finally {
    byId("connectBtn").disabled = false;
  }
}

function updateConnection(connected) {
  byId("connectBtn").classList.toggle("hidden", connected);
  byId("disconnectBtn").classList.toggle("hidden", !connected);
  byId("identity").disabled = connected;
}

async function disconnectFromRoom() {
  if (room) await room.disconnect();
  room = null;
  updateConnection(false);
  byId("connectionText").textContent = "Disconnected from the voice room.";
}

async function startAgent() {
  byId("startAgentBtn").disabled = true;
  try {
    const result = await api("/start_agent", { method: "POST" });
    showMessage(result.message);
    await checkStatus();
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    byId("startAgentBtn").disabled = false;
  }
}

async function stopAgent() {
  byId("stopAgentBtn").disabled = true;
  try {
    const result = await api("/stop_agent", { method: "POST" });
    showMessage(result.message);
    await checkStatus();
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    byId("stopAgentBtn").disabled = false;
  }
}

byId("connectBtn").addEventListener("click", connectToRoom);
byId("disconnectBtn").addEventListener("click", disconnectFromRoom);
byId("startAgentBtn").addEventListener("click", startAgent);
byId("stopAgentBtn").addEventListener("click", stopAgent);
byId("identity").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !room) connectToRoom();
});
window.addEventListener("beforeunload", () => { if (room) room.disconnect(); });
checkStatus();
setInterval(checkStatus, 3000);