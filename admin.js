
const socket = io();
const $ = (id) => document.getElementById(id);

let latestState = null;
let durationInputsDirty = false;
let awaitingDurationUpdate = false;

// Track manual editing so incoming timer updates
// do not overwrite the numbers being typed.
$("minutesInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

$("secondsInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return hours > 0
    ? `${String(hours).padStart(2,"0")}:${String(minutes).padStart(2,"0")}:${String(secs).padStart(2,"0")}`
    : `${String(minutes).padStart(2,"0")}:${String(secs).padStart(2,"0")}`;
}

function send(action, extra = {}) {
  socket.emit("admin:command", { action, ...extra });
}

// START, PAUSE, NEXT EVENT and RESET TIMER
document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    send(button.dataset.action);
  });
});

// SET CURRENT EVENT DURATION
$("setDuration").addEventListener("click", () => {
  const minutesValue = $("minutesInput").value;
  const secondsValue = $("secondsInput").value;

  const minutes = Math.max(
    0,
    Math.min(60, Number(minutesValue) || 0)
  );

  const seconds = Math.max(
    0,
    Math.min(59, Number(secondsValue) || 0)
  );

  const totalSeconds = Math.max(
    10,
    minutes * 60 + seconds
  );

  awaitingDurationUpdate = true;

  send("set-duration", {
    seconds: totalSeconds
  });
});

// RENDER EVENT LIST
function renderEvents(state) {
  $("eventList").innerHTML = "";

  state.events.forEach(event => {
    const button = document.createElement("button");

    button.className =
      "event-choice" +
      (event.index === state.currentIndex ? " active" : "");

    button.innerHTML =
      `<span>${event.index + 1}. ${event.name}</span>` +
      `<small>${event.grade}</small>`;

    button.addEventListener("click", () => {
      send("select", { index: event.index });
    });

    $("eventList").appendChild(button);
  });
}

// CONNECTION STATUS
socket.on("connect", () => {
  $("connection").textContent = "CONNECTED";
  $("connection").className = "connection online";
});

socket.on("disconnect", () => {
  $("connection").textContent = "OFFLINE";
  $("connection").className = "connection offline";
});

// RECEIVE LIVE STATE FROM LAPTOP
socket.on("state", state => {
  latestState = state;

  $("currentName").textContent = state.current.name;
  $("currentGrade").textContent = state.current.grade;
  $("adminTimer").textContent = formatTime(state.remaining);

  $("statusText").textContent =
    state.running ? "RUNNING" : "PAUSED";

  $("statusText").className =
    "status-text" + (state.running ? " running" : "");

  const minutes = Math.floor(
    state.current.durationSeconds / 60
  );

  const seconds = state.current.durationSeconds % 60;

  // Update input fields only when the user is not typing,
  // or when the server has responded to SET.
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
