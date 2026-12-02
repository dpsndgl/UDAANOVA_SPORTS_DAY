
const RENDER_URL = "https://udaanova-sports-day.onrender.com";
const $ = (id) => document.getElementById(id);

let socket = null;
let adminToken = "";
let latestState = null;
let durationInputsDirty = false;
let awaitingDurationUpdate = false;
let selectedImageUrl = "";

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function message(text, error = false) {
  $("manageMessage").textContent = text;
  $("manageMessage").style.color = error ? "#b42318" : "#137333";
}

function setConnectionStatus(text, online = false) {
  $("connection").textContent = text;
  $("connection").className = online
    ? "connection online"
    : "connection offline";
}

function showLogin(text = "") {
  $("loginPanel").hidden = false;
  $("controlPanel").hidden = true;
  $("loginMessage").textContent = text;
}

function showControls() {
  $("loginPanel").hidden = true;
  $("controlPanel").hidden = false;
}

async function api(path, options = {}) {
  const response = await fetch(`${RENDER_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      ...(options.headers || {})
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.message || "Request failed.");
  }

  return result;
}

function send(action, extra = {}) {
  if (!socket || !socket.connected) {
    alert("Not connected to the UDAANOVA server.");
    return;
  }

  socket.emit("admin:command", { action, ...extra });
}

function resetEventForm() {
  $("eventForm").reset();

  $("editEventId").value = "";
  $("eventMinutes").value = 5;
  $("eventSeconds").value = 0;
  $("showGrade").checked = true;

  $("saveEventButton").textContent = "ADD EVENT";

  selectedImageUrl = "";

  $("imagePreview").src = "";
  $("imagePreview").hidden = true;
  $("eventImage").value = "";

  message("");
}

async function uploadImage(file) {
  const formData = new FormData();
  formData.append("image", file);

  const result = await api("/api/admin/upload", {
    method: "POST",
    body: formData
  });

  if (!result.image_url) {
    throw new Error("Image upload did not return an image URL.");
  }

  return result.image_url;
}

function editEvent(event) {
  $("editEventId").value = event.id;
  $("eventName").value = event.name;
  $("eventGrade").value = event.grade || "";

  $("showGrade").checked = event.show_grade !== false;

  $("eventMinutes").value = Math.floor(event.durationSeconds / 60);
  $("eventSeconds").value = event.durationSeconds % 60;

  selectedImageUrl = event.image_url || event.image || "";

  if (selectedImageUrl) {
    $("imagePreview").src = selectedImageUrl;
    $("imagePreview").hidden = false;
  } else {
    $("imagePreview").hidden = true;
  }

  $("eventImage").value = "";
  $("saveEventButton").textContent = "SAVE CHANGES";

  message(`Editing: ${event.name}`);

  $("eventName").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

function renderEvents(state) {
  const container = $("eventList");
  container.replaceChildren();

  if (!state.events || state.events.length === 0) {
    container.textContent = "No events available.";
    return;
  }

  state.events.forEach((event) => {
    const row = document.createElement("div");

    row.className = "event-choice" +
      (event.index === state.currentIndex ? " active" : "");

    const details = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = `${event.index + 1}. ${event.name}`;

    const grade = document.createElement("small");

    grade.textContent = event.show_grade === false
      ? "Grade hidden"
      : (event.grade || "Grade not entered");

    details.append(name, document.createElement("br"), grade);

    const actions = document.createElement("div");
    actions.className = "event-actions";

    const makeButton = (label, action, className = "") => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = label;

      if (className) button.className = className;

      button.addEventListener("click", action);

      return button;
    };

    actions.append(
      makeButton("EDIT", () => editEvent(event)),
      makeButton("SELECT", () => send("select", { index: event.index })),
      makeButton("↑", () => moveEvent(event.index, -1), "secondary"),
      makeButton("↓", () => moveEvent(event.index, 1), "secondary"),
      makeButton("DELETE", () => deleteEvent(event), "danger")
    );

    row.append(details, actions);
    container.appendChild(row);
  });
}

async function refreshEvents() {
  try {
    const result = await api("/api/admin/events");

    const state = latestState || {};

    state.events = result.events || [];
    state.currentIndex = latestState?.currentIndex ?? 0;

    latestState = state;

    renderEvents(state);
  } catch (error) {
    message(error.message, true);
  }
}

async function moveEvent(index, direction) {
  if (!latestState?.events) return;

  const events = [...latestState.events];
  const target = index + direction;

  if (target < 0 || target >= events.length) return;

  [events[index], events[target]] = [events[target], events[index]];

  try {
    await api("/api/admin/events/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ids: events.map(event => event.id)
      })
    });

    message("Event order updated.");
    await refreshEvents();

  } catch (error) {
    message(error.message, true);
  }
}

async function deleteEvent(event) {
  if (!confirm(`Delete "${event.name}"? This cannot be undone.`)) return;

  try {
    await api(`/api/admin/events/${event.id}`, {
      method: "DELETE"
    });

    resetEventForm();

    message("Event deleted successfully.");

    await refreshEvents();

  } catch (error) {
    message(error.message, true);
  }
}

/* LOGIN */

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = $("loginButton");

  button.disabled = true;
  button.textContent = "PLEASE WAIT...";

  try {
    const response = await fetch(`${RENDER_URL}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: $("passwordInput").value
      })
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.token) {
      showLogin(result.message || "Login failed.");
      return;
    }

    $("passwordInput").value = "";

    adminToken = result.token;

    connectAdmin();

  } catch {
    showLogin("Unable to reach the server.");

  } finally {
    button.disabled = false;
    button.textContent = "LOGIN";
  }
});

/* SOCKET CONNECTION */

function connectAdmin() {
  if (typeof io !== "function") {
    showLogin("Connection library did not load.");
    return;
  }

  if (socket) socket.disconnect();

  socket = io(RENDER_URL, {
    auth: { token: adminToken },
    reconnection: true
  });

  socket.on("connect", () => {
    setConnectionStatus("CONNECTED", true);
    showControls();
    refreshEvents();
    loadLiveSettings();
  });

  socket.on("connect_error", () => {
    setConnectionStatus("OFFLINE");
  });

  socket.on("disconnect", () => {
    setConnectionStatus("OFFLINE");
  });

  socket.on("admin:error", (text) => {
    showLogin(text || "Admin session expired.");

    socket.disconnect();
    socket = null;
    adminToken = "";
  });

  socket.on("state", (state) => {
    if (!state || !state.current || !state.next) return;

    latestState = state;

    $("currentName").textContent = state.current.name;

    $("currentGrade").textContent = state.current.grade || "";
    $("currentGrade").hidden =
      state.current.show_grade === false || !state.current.grade;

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

    if (state.settings?.youtube_live_url !== undefined) {
      $("youtubeLiveUrl").value = state.settings.youtube_live_url || "";
    }

    renderEvents(state);
  });
}

/* IMAGE PREVIEW */

$("eventImage").addEventListener("change", () => {
  const file = $("eventImage").files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    message("Please select an image.", true);
    return;
  }

  $("imagePreview").src = URL.createObjectURL(file);
  $("imagePreview").hidden = false;
});

/* ADD OR EDIT EVENT */

$("eventForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = $("saveEventButton");

  const id = $("editEventId").value;
  const file = $("eventImage").files[0];

  const minutes = Math.max(
    0,
    Number($("eventMinutes").value) || 0
  );

  const seconds = Math.max(
    0,
    Math.min(59, Number($("eventSeconds").value) || 0)
  );

  const durationSeconds = Math.max(
    10,
    Math.min(3600, minutes * 60 + seconds)
  );

  button.disabled = true;
  button.textContent = "SAVING...";

  try {
    let imageUrl = selectedImageUrl;

    if (file) {
      message("Uploading image...");
      imageUrl = await uploadImage(file);
    }

    const payload = {
      name: $("eventName").value.trim(),
      grade: $("eventGrade").value.trim(),
      show_grade: $("showGrade").checked,
      durationSeconds,
      image_url: imageUrl
    };

    if (!payload.name) {
      throw new Error("Enter an event name.");
    }

    if (id) {
      await api(`/api/admin/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      message("Event updated successfully.");

    } else {
      await api("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      message("New event added successfully.");
    }

    resetEventForm();

    await refreshEvents();

  } catch (error) {
    message(error.message, true);

  } finally {
    button.disabled = false;

    button.textContent = $("editEventId").value
      ? "SAVE CHANGES"
      : "ADD EVENT";
  }
});

/* CLEAR FORM */

$("cancelEditButton").addEventListener("click", resetEventForm);

/* TIMER INPUTS */

$("minutesInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

$("secondsInput").addEventListener("input", () => {
  durationInputsDirty = true;
});

/* TIMER BUTTONS */

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    send(button.dataset.action);
  });
});

/* SET DURATION */

$("setDuration").addEventListener("click", () => {
  const minutes = Math.max(
    0,
    Math.min(60, Number($("minutesInput").value) || 0)
  );

  const seconds = Math.max(
    0,
    Math.min(59, Number($("secondsInput").value) || 0)
  );

  awaitingDurationUpdate = true;

  send("set-duration", {
    seconds: Math.max(10, minutes * 60 + seconds)
  });
});

/* YOUTUBE LIVE SETTINGS */

async function loadLiveSettings() {
  try {
    const result = await api("/api/admin/settings");

    $("youtubeLiveUrl").value =
      result.settings?.youtube_live_url || "";

  } catch (error) {
    $("liveMessage").textContent =
      "Could not load YouTube settings: " + error.message;
  }
}

$("saveLiveButton").addEventListener("click", async () => {
  const button = $("saveLiveButton");
  const url = $("youtubeLiveUrl").value.trim();

  if (url && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
    $("liveMessage").textContent = "Enter a valid YouTube URL.";
    $("liveMessage").style.color = "#b42318";
    return;
  }

  button.disabled = true;
  button.textContent = "SAVING...";

  try {
    await api("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        youtube_live_url: url
      })
    });

    $("liveMessage").textContent =
      "YouTube Live link saved successfully.";

    $("liveMessage").style.color = "#137333";

  } catch (error) {
    $("liveMessage").textContent = error.message;
    $("liveMessage").style.color = "#b42318";

  } finally {
    button.disabled = false;
    button.textContent = "SAVE LIVE LINK";
  }
});

/* LOG OUT */

$("logoutButton").addEventListener("click", () => {
  if (socket) socket.disconnect();

  socket = null;
  adminToken = "";
  latestState = null;

  setConnectionStatus("OFFLINE");
  showLogin();
});
