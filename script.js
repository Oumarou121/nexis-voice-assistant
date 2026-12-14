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

function stateLabel(state) {
  return ({ stopped: "\u00C0 l'arr\u00eat", starting: "D\u00e9marrage...", running: "En service", stopping: "Arr\u00eat en cours", failed: "\u00c9chec" })[state] || state;
}

async function checkStatus() {
  try {
    const data = await api("/status");
    const label = stateLabel(data.state);
    byId("statusText").textContent = label;
    byId("roomLabel").textContent = data.room;
    byId("roomInline").textContent = data.room;
    byId("statusIndicator").classList.toggle("active", data.agent_running);
    byId("topIndicator").classList.toggle("active", data.agent_running);
    byId("startAgentBtn").classList.toggle("hidden", data.agent_running);
    byId("stopAgentBtn").classList.toggle("hidden", !data.agent_running);
    byId("liveTag").textContent = data.agent_running ? label : "A L'ARRET";
    byId("liveTag").classList.toggle("active", data.agent_running);
    byId("liveTag").classList.toggle("error", data.state === "failed");
    byId("visualState").textContent = data.agent_running ? "Agent pret a converser" : "Agent en attente";
    byId("stageDetail").textContent = data.agent_running ? "L'agent est dans la salle. Connectez votre microphone." : "D\u00e9marrez l'agent pour ouvrir la session vocale.";
    if (data.error) showMessage(data.error, "error");
  } catch (error) {
    byId("statusText").textContent = "API indisponible";
    byId("liveTag").textContent = "HORS LIGNE";
    byId("liveTag").classList.add("error");
    byId("visualState").textContent = "Service indisponible";
    byId("stageDetail").textContent = "Verifiez que le serveur Nexis est demarre.";
    showMessage(error.message, "error");
  }
}

async function connectToRoom() {
  if (!window.LivekitClient) {
    showMessage("Le SDK LiveKit ne s'est pas charge. Verifiez votre connexion puis rechargez.", "error");
    return;
  }
  const identity = byId("identity").value.trim();
  if (!identity) {
    showMessage("Saisissez une identite pour la salle.", "error");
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
    byId("connectionText").textContent = `Connect\u00e9 \u00e0 ${credentials.room} avec l'identit\u00e9 ${identity}.`;
    byId("connectionLabel").textContent = "Connect\u00e9";
    byId("connectionIndicator").classList.add("active");
    showMessage("Microphone connecte. Vous pouvez parler.");
  } catch (error) {
    if (room) await room.disconnect().catch(() => {});
    room = null;
    showMessage(`Connexion impossible : ${error.message}`, "error");
  } finally {
    byId("connectBtn").disabled = false;
  }
}

function updateConnection(connected) {
  byId("connectBtn").classList.toggle("hidden", connected);
  byId("disconnectBtn").classList.toggle("hidden", !connected);
  byId("identity").disabled = connected;
  byId("connectionLabel").textContent = connected ? "Connect\u00e9" : "Non connect\u00e9";
  byId("connectionIndicator").classList.toggle("active", connected);
}

async function disconnectFromRoom() {
  if (room) await room.disconnect();
  room = null;
  updateConnection(false);
  byId("connectionText").textContent = "Microphone d\u00e9connect\u00e9 de la salle.";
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
byId("themeToggle").addEventListener("click", () => {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  localStorage.setItem("nexis-theme", next);
  byId("themeToggle").textContent = next === "dark" ? "L" : "S";
});
const savedTheme = localStorage.getItem("nexis-theme");
if (savedTheme === "light" || savedTheme === "dark") document.documentElement.dataset.theme = savedTheme;
byId("themeToggle").textContent = document.documentElement.dataset.theme === "dark" ? "L" : "S";
window.addEventListener("beforeunload", () => { if (room) room.disconnect(); });
checkStatus();
setInterval(checkStatus, 3000);
