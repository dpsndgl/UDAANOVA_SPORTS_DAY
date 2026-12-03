
const SERVER_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ? window.location.origin
  : "https://udaanova-sports-day.onrender.com";

const $ = (id) => document.getElementById(id);

// SOCKET CONNECTION
const socket = typeof io === "function"
  ? io(SERVER_URL, {
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000
    })
  : null;

if (!socket) {
  console.error("Socket.IO library did not load.");
}

// TIME FORMAT
function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

// IMAGE URL
function getImageUrl(event) {
  const image = event.image_url || event.image || "";

  if (!image) return "";

  if (/^https?:\/\//i.test(image)) return image;

  return new URL(image, document.baseURI).href;
}

// EVENT IMAGE DISPLAY
function updateEventImage(element, imageUrl, altText) {
  if (!element) return;

  element.alt = altText || "Sports event";

  if (!imageUrl) {
    element.removeAttribute("src");
    element.hidden = true;
    return;
  }

  element.hidden = false;

  if (element.src !== imageUrl) {
    element.src = imageUrl;
  }

  element.onerror = () => {
    element.hidden = true;
  };
}

// GRADE VISIBILITY
function updateGrade(element, event) {
  if (!element || !event) return;

  const showGrade = event.show_grade !== false;
  const grade = event.grade || "";

  element.textContent = grade;
  element.hidden = !showGrade || !grade;
}

// YOUTUBE URL CONVERSION
function getYouTubeEmbedUrl(url) {
  if (!url) return "";

  try {
    const parsed = new URL(url);
    let videoId = "";

    if (parsed.hostname.includes("youtu.be")) {
      videoId = parsed.pathname.split("/").filter(Boolean)[0];
    } else if (parsed.hostname.includes("youtube.com")) {
      videoId = parsed.searchParams.get("v") || "";

      if (!videoId && (
        parsed.pathname.startsWith("/live/") ||
        parsed.pathname.startsWith("/embed/")
      )) {
        videoId = parsed.pathname.split("/")[2];
      }
    }

    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return "";
    }

    return `https://www.youtube.com/embed/${videoId}`;
  } catch {
    return "";
  }
}

// YOUTUBE LIVE DISPLAY
function updateLiveStream(state) {
  const settings = state.settings || {};

  const liveUrl =
    state.youtubeLiveUrl ||
    state.youtube_live_url ||
    settings.youtube_live_url ||
    "";

  const embedUrl = getYouTubeEmbedUrl(liveUrl);

  const section = $("liveSection");
  const frame = $("liveFrame");

  if (!section || !frame) return;

  if (!embedUrl) {
    section.hidden = true;
    frame.removeAttribute("src");
    return;
  }

  section.hidden = false;

  if (frame.src !== embedUrl) {
    frame.src = embedUrl;
  }
}

// UPDATE PARENT PORTAL
function updatePortal(state) {
  if (!state || !state.current || !state.next) {
    console.warn("Waiting for event data from server:", state);
    return;
  }

  const currentImage = getImageUrl(state.current);
  const nextImage = getImageUrl(state.next);

  updateEventImage(
    $("currentPhoto"),
    currentImage,
    state.current.name || "Current sports event"
  );

  if ($("currentName")) {
    $("currentName").textContent =
      state.current.name || "Event name unavailable";
  }

  updateGrade($("currentGrade"), state.current);

  updateEventImage(
    $("nextPhoto"),
    nextImage,
    state.next.name || "Next event"
  );

  if ($("nextName")) {
    $("nextName").textContent =
      state.next.name || "Event name unavailable";
  }

  updateGrade($("nextGrade"), state.next);

  if ($("countdown")) {
    $("countdown").textContent = formatTime(state.remaining);
  }

  if ($("nextCountdown")) {
    $("nextCountdown").textContent = formatTime(state.remaining);
  }

  updateLiveStream(state);

  document.body.dataset.eventRunning =
    state.running ? "true" : "false";
}

// SOCKET EVENTS
if (socket) {
  socket.on("connect", () => {
    console.log("Connected to UDAANOVA server:", SERVER_URL);
  });

  socket.on("state", (state) => {
    console.log("UDAANOVA state received:", state);
    updatePortal(state);
  });

  socket.on("disconnect", () => {
    console.warn("Disconnected from UDAANOVA server.");
  });

  socket.on("connect_error", (error) => {
    console.error("UDAANOVA connection error:", error.message);
  });
}
