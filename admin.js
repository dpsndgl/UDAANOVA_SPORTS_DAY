
// Replace this placeholder with your actual Render service URL later.

const RENDER_URL = "https://udaanova-sports-day.onrender.com";
const $ = (id) => document.getElementById(id);

let socket = null;
let latestState = null;
let durationInputsDirty = false;
let awaitingDurationUpdate = false;

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function setConnectionStatus(message, online = false) {
  $("connection").textContent = message;
  $("connection").className = online
    ? "connection online"
    : "connection offline";
}

function showLogin(message = "") {
  $("loginPanel").hidden = false;
  $("controlPanel").hidden = true;
  $("loginMessage").textContent = message;
}

function showControls() {
  $("loginPanel").hidden = true;
  $("controlPanel").hidden = false;
}

function send(action, extra = {}) {
  if (!socket || !socket.connected) {
    alert("Not connected to the UDAANOVA server. Please check your connection.");
    return;
  }

  socket.emit("admin:command", { action, ...extra });
}

function renderEvents(state) {
  $("eventList").innerHTML = "";

  state.events.forEach((event) => {
    const button = document.createElement("button");

    button.className =
      "event-choice" +
      (event.index === state.currentIndex ? " active" : "");

    const name = document.createElement("span");
    name.textContent = `${event.index + 1}. ${event.name}`;

    const grade = document.createElement("small");
    grade.textContent = event.grade;

    button.appendChild(name);
    button.appendChild(grade);

    button.addEventListener("click", () => {
      send("select", { index: event.index });
    });

    $("eventList").appendChild(button);
  });
}

function connectAdmin(token) {
  if (typeof io !== "function") {
    showLogin("The connection library did not load. Check the Render URL.");
    return;
  }

  if (socket) {
    socket.disconnect();
  }

  socket = io(RENDER_URL, {
    auth: { token },
    reconnection: true
  });

  socket.on("connect", () => {
    setConnectionStatus("CONNECTED", true);
    showControls();
  });

  socket.on("connect_error", () => {
    setConnectionStatus("OFFLINE");
    showLogin("Could not connect. Please check the server and log in again.");
  });

  socket.on("disconnect", () => {
    setConnectionStatus("OFFLINE");
  });

  socket.on("admin:error", (message) => {
    showLogin(message || "Admin session expired. Please log in again.");
    socket.disconnect();
    socket = null;
  });

  socket.on("state", (state) => {
    if (!state || !state.current || !state.next) return;

    latestState = state;

    $("currentName").textContent = state.current.name;
    $("currentGrade").textContent = state.current.grade;
    $("adminTimer").textContent = formatTime(state.remaining);

    $("statusText").textContent =
      state.running ? "RUNNING" : "PAUSED";

    $("statusText").className =
      "status-text" + (state.running ? " running" : "");

    const minutes = Math.floor(state.current.durationSeconds / 60);
    const seconds = state.current.durationSeconds % 60;

    if (awaitingDurationUpdate) {
      $("minutesInput").value = minutes;
      $("secondsInput").value = seconds;
      durationInputsDirty = false;
      awaitingDurationUpdate = false;
    } else if (!durationInputsDirty) {
      $("minutesInput").value = minutes;
      $("secondsInput").value = seconds;
    }

    renderEvents(state);
  });
}

// ADMIN LOGIN
$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = $("passwordInput").value;
  const button = $("loginButton");

  button.disabled = true;
  button.textContent = "PLEASE WAIT...";
  $("loginMessage").textContent = "";

  try {
    const response = await fetch(`${RENDER_URL}/api/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ password })
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.token) {
      showLogin(result.message || "Login failed. Please try again.");
      return;
    }

    $("passwordInput").value = "";
    connectAdmin(result.token);
  } catch (error) {
    showLogin("Unable to reach the server. Please try again later.");
  } finally {
    button.disabled = false;
    button.textContent = "LOGIN";
  }
});

// TIMER DURATION INPUTS
$("minutesInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

$("secondsInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

// START, PAUSE, NEXT AND RESET BUTTONS
document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    send(button.dataset.action);
  });
});

// SET EVENT DURATION
$("setDuration").addEventListener("click", () => {
  const minutesValue = $("minutesInput").value;
  const secondsValue = $("secondsInput").value;

  const minutes = Math.max(0, Math.min(60, Number(minutesValue) || 0));
  const seconds = Math.max(0, Math.min(59, Number(secondsValue) || 0));

  const totalSeconds = Math.max(10, minutes * 60 + seconds);

  awaitingDurationUpdate = true;

  send("set-duration", {
    seconds: totalSeconds
  });
});

// LOG OUT
$("logoutButton").addEventListener("click", () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  latestState = null;
  setConnectionStatus("OFFLINE");
  showLogin();
});
