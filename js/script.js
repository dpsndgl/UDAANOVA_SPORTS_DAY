
const RENDER_URL = "https://udaanova-sports-day.onrender.com";
const socket = io(RENDER_URL);
const $ = (id) => document.getElementById(id);

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getImageUrl(event) {
  const image = event.image_url || event.image || "";
  if (!image) return "";
  return image.startsWith("http") ? image : `images/${image}`;
}

socket.on("state", (state) => {
  if (!state || !state.current || !state.next) return;

  const currentImage = getImageUrl(state.current);
  const nextImage = getImageUrl(state.next);

  if (currentImage) {
    $("currentPhoto").src = currentImage;
  }

  $("currentPhoto").alt = state.current.name;
  $("currentName").textContent = state.current.name;
  $("currentGrade").textContent = state.current.grade || "";

  if (nextImage) {
    $("nextPhoto").src = nextImage;
  }

  $("nextPhoto").alt = state.next.name;
  $("nextName").textContent = state.next.name;
  $("nextGrade").textContent = state.next.grade || "";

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
