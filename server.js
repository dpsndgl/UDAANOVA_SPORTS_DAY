const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

// Edit event names, grades, image filenames and durations here.
const events = [
  { name: "POM POM DANCE", grade: "Grades 5 & 6", image: "pom-pom-dance.png", durationSeconds: 300 },
  { name: "DUMBBELLS DRILL", grade: "Grade 7", image: "dumbbells-drill.png", durationSeconds: 300 },
  { name: "RELAY RACE", grade: "Grade TBC", image: "relay-race.png", durationSeconds: 300 },
  { name: "RUNNING RACE", grade: "Grade TBC", image: "running-race.png", durationSeconds: 300 },
  { name: "SPORTS DRILL", grade: "Grade TBC", image: "sports-drill.png", durationSeconds: 300 },
  { name: "YOGA", grade: "Grade TBC", image: "yoga.png", durationSeconds: 300 }
];

let currentIndex = 0;
let remaining = events[0].durationSeconds;
let running = false;
let lastTick = Date.now();

function currentState() {
  const current = events[currentIndex];
  const next = events[(currentIndex + 1) % events.length];
  return {
    currentIndex,
    current,
    next,
    remaining,
    running,
    events: events.map((e, index) => ({ ...e, index }))
  };
}

function broadcast() {
  io.emit("state", currentState());
}

function selectEvent(index, autoStart = false) {
  if (!Number.isInteger(index) || index < 0 || index >= events.length) return;
  currentIndex = index;
  remaining = events[currentIndex].durationSeconds;
  running = autoStart;
  lastTick = Date.now();
  broadcast();
}

io.on("connection", (socket) => {
  socket.emit("state", currentState());

  socket.on("admin:command", (payload = {}) => {
    switch (payload.action) {
      case "start":
        running = true;
        lastTick = Date.now();
        break;
      case "pause":
        running = false;
        break;
      case "toggle":
        running = !running;
        lastTick = Date.now();
        break;
      case "next":
        currentIndex = (currentIndex + 1) % events.length;
        remaining = events[currentIndex].durationSeconds;
        running = true;
        lastTick = Date.now();
        break;
      case "previous":
        currentIndex = (currentIndex - 1 + events.length) % events.length;
        remaining = events[currentIndex].durationSeconds;
        running = false;
        lastTick = Date.now();
        break;
      case "reset":
        remaining = events[currentIndex].durationSeconds;
        running = false;
        lastTick = Date.now();
        break;
      case "select":
        selectEvent(Number(payload.index), false);
        return;
      case "set-duration": {
        const seconds = Math.max(10, Math.min(3600, Number(payload.seconds) || 300));
        events[currentIndex].durationSeconds = seconds;
        remaining = seconds;
        running = false;
        lastTick = Date.now();
        break;
      }
      default:
        return;
    }
    broadcast();
  });
});

setInterval(() => {
  const now = Date.now();
  if (running) {
    const elapsed = Math.floor((now - lastTick) / 1000);
    if (elapsed > 0) {
      remaining = Math.max(0, remaining - elapsed);
      lastTick += elapsed * 1000;
      if (remaining === 0) {
        currentIndex = (currentIndex + 1) % events.length;
        remaining = events[currentIndex].durationSeconds;
        // Keep running through the event sequence automatically.
      }
    }
  } else {
    lastTick = now;
  }
  broadcast();
}, 1000);

app.use(express.static(__dirname));

server.listen(PORT, "0.0.0.0", () => {
  console.log(`UDAANOVA server running on http://localhost:${PORT}`);
  console.log("On your phone, open http://YOUR-LAPTOP-IP:3000/admin.html");
});
