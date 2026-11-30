
const RENDER_URL = "https://YOUR-RENDER-SERVICE.onrender.com";

const socket = io(RENDER_URL);
const $ = (id) => document.getElementById(id);

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

socket.on("state", (state) => {
  if (!state || !state.current || !state.next) return;

  $("currentPhoto").src = `images/${state.current.image}`;
  $("currentPhoto").alt = state.current.name;
  $("currentName").textContent = state.current.name;
  $("currentGrade").textContent = state.current.grade;

  $("nextPhoto").src = `images/${state.next.image}`;
  $("nextPhoto").alt = state.next.name;
  $("nextName").textContent = state.next.name;
  $("nextGrade").textContent = state.next.grade;

  $("countdown").textContent = formatTime(state.remaining);
  $("nextCountdown").textContent = formatTime(state.remaining);

  document.body.dataset.eventRunning = state.running ? "true" : "false";
});

socket.on("connect", () => {
  console.log("Connected to UDAANOVA server.");
});

socket.on("disconnect", () => {
  console.warn("Disconnected from UDAANOVA server.");
});

socket.on("connect_error", (error) => {
  console.error("UDAANOVA connection error:", error.message);
});
