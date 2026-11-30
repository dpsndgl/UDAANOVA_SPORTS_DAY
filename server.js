
const express = require("express");
const http = require("http");
const crypto = require("crypto");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const ALLOWED_ORIGIN = "https://dpsndgl.github.io";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const TOKEN_SECRET = process.env.TOKEN_SECRET;

// Parse JSON requests
app.use(express.json());

// CORS for the public GitHub Pages website
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin === ALLOWED_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type"
    );
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Socket.IO server
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGIN,
    methods: ["GET", "POST"]
  }
});

// Secure password comparison
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return first.length === second.length &&
    crypto.timingSafeEqual(first, second);
}

// Create secure admin login token
function createToken() {
  const expires = Date.now() + 12 * 60 * 60 * 1000;

  const payload = Buffer.from(
    JSON.stringify({ expires })
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

// Verify admin token
function verifyToken(token) {
  if (!token || !TOKEN_SECRET) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, signature] = parts;

  const expected = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(payload)
    .digest("base64url");

  if (!safeEqual(signature, expected)) return false;

  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString()
    );

    return Number(data.expires) > Date.now();
  } catch {
    return false;
  }
}

// Server health check
app.get("/health", (req, res) => {
  res.json({
    status: "UDAANOVA server is running"
  });
});

// Admin login API
app.post("/api/login", (req, res) => {
  if (!ADMIN_PASSWORD || !TOKEN_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Server authentication is not configured."
    });
  }

  const password = req.body?.password;

  if (!safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({
      success: false,
      message: "Incorrect password."
    });
  }

  res.json({
    success: true,
    token: createToken()
  });
});

// Sports events
const events = [
  {
    name: "POM POM DANCE",
    grade: "Grades 5 & 6",
    image: "pom-pom-dance.png",
    durationSeconds: 300
  },
  {
    name: "DUMBBELLS DRILL",
    grade: "Grade 7",
    image: "dumbbells-drill.png",
    durationSeconds: 300
  },
  {
    name: "RELAY RACE",
    grade: "Grade TBC",
    image: "relay-race.png",
    durationSeconds: 300
  },
  {
    name: "RUNNING RACE",
    grade: "Grade TBC",
    image: "running-race.png",
    durationSeconds: 300
  },
  {
    name: "SPORTS DRILL",
    grade: "Grade TBC",
    image: "sports-drill.png",
    durationSeconds: 300
  },
  {
    name: "YOGA",
    grade: "Grade TBC",
    image: "yoga.png",
    durationSeconds: 300
  }
];

let currentIndex = 0;
let remaining = events[0].durationSeconds;
let running = false;
let lastTick = Date.now();

// Current event state
function currentState() {
  return {
    currentIndex,
    current: events[currentIndex],
    next: events[(currentIndex + 1) % events.length],
    remaining,
    running,
    events: events.map((event, index) => ({
      ...event,
      index
    }))
  };
}

// Send live updates to connected pages
function broadcast() {
  io.emit("state", currentState());
}

// Select event
function selectEvent(index, autoStart = false) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= events.length
  ) {
    return;
  }

  currentIndex = index;
  remaining = events[currentIndex].durationSeconds;
  running = autoStart;
  lastTick = Date.now();

  broadcast();
}

// Socket connections
io.on("connection", (socket) => {
  socket.emit("state", currentState());

  socket.on("admin:command", (payload = {}) => {
    if (!verifyToken(socket.handshake.auth?.token)) {
      socket.emit("admin:error", "Admin login required.");
      return;
    }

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
        currentIndex =
          (currentIndex + 1) % events.length;

        remaining = events[currentIndex].durationSeconds;
        running = true;
        lastTick = Date.now();
        break;

      case "previous":
        currentIndex =
          (currentIndex - 1 + events.length) % events.length;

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
        const seconds = Math.max(
          10,
          Math.min(3600, Number(payload.seconds) || 300)
        );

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

// Timer updates
setInterval(() => {
  const now = Date.now();

  if (running) {
    const elapsed = Math.floor(
      (now - lastTick) / 1000
    );

    if (elapsed > 0) {
      remaining = Math.max(0, remaining - elapsed);
      lastTick += elapsed * 1000;

      if (remaining === 0) {
        currentIndex =
          (currentIndex + 1) % events.length;

        remaining = events[currentIndex].durationSeconds;
      }
    }
  } else {
    lastTick = now;
  }

  broadcast();
}, 1000);

// Start server
const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`UDAANOVA server running on port ${PORT}`);
});
