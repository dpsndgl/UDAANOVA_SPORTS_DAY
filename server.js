
require("dotenv").config();
const express = require("express");
const http = require("http");
const crypto = require("crypto");
const path = require("path");
const multer = require("multer");
const { Server } = require("socket.io");
const { createClient } = require("@supabase/supabase-js");
const cloudinary = require("cloudinary").v2;

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

const ALLOWED_ORIGINS = new Set([
  "https://dpsndgl.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "https://udaanova-sports-day.onrender.com"
]);

function isAllowedOrigin(origin) {
  return !origin || ALLOWED_ORIGINS.has(origin);
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const TOKEN_SECRET = process.env.TOKEN_SECRET;

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

app.use(express.json({ limit: "2mb" }));

// Serve existing project files from their current folders.
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/index.html", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/admin.html", (req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.get("/admin.js", (req, res) => {
  res.sendFile(path.join(__dirname, "admin.js"));
});

app.use("/js", express.static(path.join(__dirname, "js")));
app.use("/css", express.static(path.join(__dirname, "css")));
app.use("/images", express.static(path.join(__dirname, "images")));

// CORS
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (isAllowedOrigin(origin) && origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS."));
    },
    methods: ["GET", "POST"]
  }
});

/* AUTHENTICATION */

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;

  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return first.length === second.length &&
    crypto.timingSafeEqual(first, second);
}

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

function requireAdmin(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");

  if (!verifyToken(token)) {
    return res.status(401).json({
      success: false,
      message: "Admin login required."
    });
  }

  next();
}

/* IMAGE UPLOAD */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new Error("Please upload an image file."));
    }

    callback(null, true);
  }
});

/* APPLICATION STATE */

let events = [];
let currentIndex = 0;
let remaining = 300;
let running = false;
let lastTick = Date.now();

let settings = {
  youtube_live_url: ""
};

function formatEvent(row, index = 0) {
  return {
    id: row.id,
    name: row.name,
    grade: row.grade || "",
    show_grade: row.show_grade !== false,
    image: row.image_url || "",
    image_url: row.image_url || "",
    durationSeconds: Number(row.duration_seconds) || 300,
    index
  };
}

/* LOAD EVENTS */

async function loadEvents() {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) throw error;

  if (!data || data.length === 0) {
    const initialEvents = [
      {
        name: "POM POM DANCE",
        grade: "Grades 5 & 6",
        show_grade: true,
        image_url: "images/pom-pom-dance.png",
        duration_seconds: 300,
        sort_order: 0
      },
      {
        name: "DUMBBELLS DRILL",
        grade: "Grade 7",
        show_grade: true,
        image_url: "images/dumbbells-drill.png",
        duration_seconds: 300,
        sort_order: 1
      },
      {
        name: "RELAY RACE",
        grade: "",
        show_grade: false,
        image_url: "images/relay-race.png",
        duration_seconds: 300,
        sort_order: 2
      },
      {
        name: "RUNNING RACE",
        grade: "",
        show_grade: false,
        image_url: "images/running-race.png",
        duration_seconds: 300,
        sort_order: 3
      },
      {
        name: "SPORTS DRILL",
        grade: "",
        show_grade: false,
        image_url: "images/sports-drill.png",
        duration_seconds: 300,
        sort_order: 4
      },
      {
        name: "YOGA",
        grade: "",
        show_grade: false,
        image_url: "images/yoga.png",
        duration_seconds: 300,
        sort_order: 5
      }
    ];

    const { data: inserted, error: insertError } = await supabase
      .from("events")
      .insert(initialEvents)
      .select("*")
      .order("sort_order", { ascending: true });

    if (insertError) throw insertError;

    events = inserted.map(formatEvent);
  } else {
    events = data.map(formatEvent);
  }

  if (events.length === 0) {
    throw new Error("No events are available.");
  }

  currentIndex = Math.min(currentIndex, events.length - 1);

  remaining = Math.min(
    remaining || events[currentIndex].durationSeconds,
    3600
  );
}

/* LOAD YOUTUBE SETTINGS */

async function loadSettings() {
  const { data, error } = await supabase
    .from("site_settings")
    .select("setting_key, setting_value")
    .eq("setting_key", "youtube_live_url")
    .maybeSingle();

  if (error) throw error;

  settings.youtube_live_url = data?.setting_value || "";
}

/* BROADCAST STATE */

function currentState() {
  if (!events.length) {
    return {
      currentIndex: 0,
      current: null,
      next: null,
      remaining: 0,
      running: false,
      events: [],
      settings
    };
  }

  return {
    currentIndex,
    current: events[currentIndex],
    next: events[(currentIndex + 1) % events.length],
    remaining,
    running,
    events: events.map((event, index) => ({
      ...event,
      index
    })),
    settings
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

/* HEALTH */

app.get("/health", (req, res) => {
  res.json({ status: "UDAANOVA server is running" });
});

/* LOGIN */

app.post("/api/login", (req, res) => {
  if (!ADMIN_PASSWORD || !TOKEN_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Server authentication is not configured."
    });
  }

  if (!safeEqual(req.body?.password, ADMIN_PASSWORD)) {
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

/* GET EVENTS */

app.get("/api/admin/events", requireAdmin, (req, res) => {
  res.json({
    success: true,
    events
  });
});

/* ADD EVENT */

app.post("/api/admin/events", requireAdmin, async (req, res) => {
  try {
    const {
      name,
      grade,
      show_grade,
      image_url,
      durationSeconds
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Event name is required."
      });
    }

    const { data, error } = await supabase
      .from("events")
      .insert({
        name: name.trim(),
        grade: grade || "",
        show_grade: show_grade !== false,
        image_url: image_url || "",
        duration_seconds: Math.max(
          10,
          Math.min(3600, Number(durationSeconds) || 300)
        ),
        sort_order: events.length
      })
      .select("*")
      .single();

    if (error) throw error;

    events.push(formatEvent(data, events.length));

    broadcast();

    res.json({
      success: true,
      event: events[events.length - 1]
    });

  } catch (error) {
    console.error("Add event error:", error);

    res.status(500).json({
      success: false,
      message: "Could not add event."
    });
  }
});

/* EDIT EVENT */

app.patch("/api/admin/events/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const existing = events.find(
      event => Number(event.id) === id
    );

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Event not found."
      });
    }

    const updates = {};

    if (typeof req.body.name === "string" && req.body.name.trim()) {
      updates.name = req.body.name.trim();
    }

    if (typeof req.body.grade === "string") {
      updates.grade = req.body.grade;
    }

    if (typeof req.body.show_grade === "boolean") {
      updates.show_grade = req.body.show_grade;
    }

    if (typeof req.body.image_url === "string") {
      updates.image_url = req.body.image_url;
    }

    if (req.body.durationSeconds !== undefined) {
      updates.duration_seconds = Math.max(
        10,
        Math.min(3600, Number(req.body.durationSeconds) || 300)
      );
    }

    const { data, error } = await supabase
      .from("events")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;

    const index = events.findIndex(
      event => Number(event.id) === id
    );

    events[index] = formatEvent(data, index);

    if (index === currentIndex) {
      remaining = events[index].durationSeconds;
      running = false;
    }

    broadcast();

    res.json({
      success: true,
      event: events[index]
    });

  } catch (error) {
    console.error("Edit event error:", error);

    res.status(500).json({
      success: false,
      message: "Could not update event."
    });
  }
});

/* DELETE EVENT */

app.delete("/api/admin/events/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const index = events.findIndex(
      event => Number(event.id) === id
    );

    if (index === -1) {
      return res.status(404).json({
        success: false,
        message: "Event not found."
      });
    }

    if (events.length <= 1) {
      return res.status(400).json({
        success: false,
        message: "At least one event must remain."
      });
    }

    const oldCurrentId = events[currentIndex].id;

    const { error } = await supabase
      .from("events")
      .delete()
      .eq("id", id);

    if (error) throw error;

    events.splice(index, 1);

    for (let i = 0; i < events.length; i++) {
      const { error: orderError } = await supabase
        .from("events")
        .update({ sort_order: i })
        .eq("id", events[i].id);

      if (orderError) throw orderError;
    }

    currentIndex = events.findIndex(
      event => Number(event.id) === Number(oldCurrentId)
    );

    if (currentIndex < 0) {
      currentIndex = Math.min(index, events.length - 1);
      remaining = events[currentIndex].durationSeconds;
      running = false;
    }

    broadcast();

    res.json({ success: true });

  } catch (error) {
    console.error("Delete event error:", error);

    res.status(500).json({
      success: false,
      message: "Could not delete event."
    });
  }
});

/* REORDER EVENTS */

app.post("/api/admin/events/reorder", requireAdmin, async (req, res) => {
  try {
    const ids = req.body.ids;

    if (!Array.isArray(ids) || ids.length !== events.length) {
      return res.status(400).json({
        success: false,
        message: "Invalid event order."
      });
    }

    const currentId = events[currentIndex]?.id;

    const reordered = ids.map(id =>
      events.find(event => Number(event.id) === Number(id))
    );

    if (
      reordered.some(event => !event) ||
      new Set(ids.map(Number)).size !== events.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid event IDs."
      });
    }

    for (let i = 0; i < reordered.length; i++) {
      const { error } = await supabase
        .from("events")
        .update({ sort_order: -(i + 1) })
        .eq("id", reordered[i].id);

      if (error) throw error;
    }

    for (let i = 0; i < reordered.length; i++) {
      const { error } = await supabase
        .from("events")
        .update({ sort_order: i })
        .eq("id", reordered[i].id);

      if (error) throw error;
    }

    events = reordered.map(formatEvent);

    currentIndex = events.findIndex(
      event => Number(event.id) === Number(currentId)
    );

    if (currentIndex < 0) currentIndex = 0;

    broadcast();

    res.json({
      success: true,
      events
    });

  } catch (error) {
    console.error("Reorder error:", error);

    res.status(500).json({
      success: false,
      message: "Could not reorder events."
    });
  }
});

/* GET YOUTUBE SETTINGS */

app.get("/api/admin/settings", requireAdmin, (req, res) => {
  res.json({
    success: true,
    settings
  });
});

/* SAVE YOUTUBE SETTINGS */

app.patch("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const url = String(
      req.body.youtube_live_url || ""
    ).trim();

    if (
      url &&
      !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid YouTube URL."
      });
    }

    const { error } = await supabase
      .from("site_settings")
      .upsert({
        setting_key: "youtube_live_url",
        setting_value: url
      }, {
        onConflict: "setting_key"
      });

    if (error) throw error;

    settings.youtube_live_url = url;

    broadcast();

    res.json({
      success: true,
      settings
    });

  } catch (error) {
    console.error("Save settings error:", error);

    res.status(500).json({
      success: false,
      message: "Could not save YouTube Live settings."
    });
  }
});

/* CLOUDINARY IMAGE UPLOAD */

app.post(
  "/api/admin/upload",
  requireAdmin,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Choose an image first."
        });
      }

      if (
        !process.env.CLOUDINARY_CLOUD_NAME ||
        !process.env.CLOUDINARY_API_KEY ||
        !process.env.CLOUDINARY_API_SECRET
      ) {
        throw new Error("Cloudinary is not configured.");
      }

      const imageUrl = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "udaanova/events",
            resource_type: "image"
          },
          (error, result) => {
            if (error) return reject(error);
            resolve(result.secure_url);
          }
        );

        stream.end(req.file.buffer);
      });

      res.json({
        success: true,
        image_url: imageUrl
      });

    } catch (error) {
      console.error("Image upload error:", error);

      res.status(500).json({
        success: false,
        message: "Image upload failed."
      });
    }
  }
);

/* SOCKET.IO */

io.on("connection", socket => {
  socket.emit("state", currentState());

  socket.on("admin:command", payload => {
    if (!verifyToken(socket.handshake.auth?.token)) {
      socket.emit("admin:error", "Admin login required.");
      return;
    }

    if (!payload || typeof payload.action !== "string") return;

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
        const seconds = Math.max(
          10,
          Math.min(3600, Number(payload.seconds) || 300)
        );

        const event = events[currentIndex];

        event.durationSeconds = seconds;

        supabase
          .from("events")
          .update({ duration_seconds: seconds })
          .eq("id", event.id)
          .then(({ error }) => {
            if (error) {
              console.error("Saving duration failed:", error);
            }
          });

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

/* TIMER */

setInterval(() => {
  const now = Date.now();

  if (running && events.length) {
    const elapsed = Math.floor((now - lastTick) / 1000);

    if (elapsed > 0) {
      remaining = Math.max(0, remaining - elapsed);
      lastTick += elapsed * 1000;

      if (remaining === 0) {
        currentIndex = (currentIndex + 1) % events.length;
        remaining = events[currentIndex].durationSeconds;
      }
    }
  } else {
    lastTick = now;
  }

  broadcast();
}, 1000);

/* START SERVER */

async function startServer() {
  try {
    if (
      !process.env.SUPABASE_URL ||
      !(process.env.SUPABASE_SECRET_KEY ||
        process.env.SUPABASE_SERVICE_ROLE_KEY)
    ) {
      throw new Error("Supabase environment variables are missing.");
    }

    await loadEvents();
    await loadSettings();

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`UDAANOVA server running on port ${PORT}`);
      console.log(`Loaded ${events.length} events from Supabase.`);
      console.log("YouTube settings loaded.");
    });

  } catch (error) {
    console.error("UDAANOVA startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
