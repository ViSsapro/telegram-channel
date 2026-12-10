
require("dotenv").config();

const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const { Telegraf } = require("telegraf");

const app = express();
const PORT = process.env.PORT || 3000;

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL;

const DB_FILE = path.join(__dirname, "videos.json");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const PUBLIC_DIR = path.join(__dirname, "public");

if (!BOT_TOKEN || !CHANNEL_ID || !ADMIN_PASSWORD) {
  console.error("❌ Missing required environment variables in .env");
  process.exit(1);
}

if (ADMIN_PASSWORD.length < 12) {
  console.error("❌ ADMIN_PASSWORD must be at least 12 characters.");
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, "[]");
}

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.static(PUBLIC_DIR));
app.use("/uploads", express.static(UPLOAD_DIR));

// =====================================
// DATABASE
// =====================================

function readVideos() {
  try {
    const data = fs.readFileSync(DB_FILE, "utf8");
    const videos = JSON.parse(data);

    return Array.isArray(videos) ? videos : [];
  } catch (error) {
    console.error("Database read error:", error.message);
    return [];
  }
}

function saveVideos(videos) {
  const tempFile = DB_FILE + ".tmp";

  fs.writeFileSync(
    tempFile,
    JSON.stringify(videos, null, 2)
  );

  fs.renameSync(tempFile, DB_FILE);
}

// =====================================
// ADMIN AUTHENTICATION
// =====================================

const sessions = new Map();

function safeCompare(a, b) {
  const first = Buffer.from(String(a));
  const second = Buffer.from(String(b));

  return first.length === second.length &&
    crypto.timingSafeEqual(first, second);
}

function requireAdmin(req, res, next) {
  const authorization = req.headers.authorization || "";

  if (!authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Please login."
    });
  }

  const token = authorization.slice(7);
  const session = sessions.get(token);

  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);

    return res.status(401).json({
      success: false,
      message: "Session expired. Please login again."
    });
  }

  next();
}

// Login
app.post("/api/admin/login", (req, res) => {
  const password = req.body?.password;

  if (
    typeof password !== "string" ||
    !safeCompare(password, ADMIN_PASSWORD)
  ) {
    return res.status(401).json({
      success: false,
      message: "Incorrect admin password."
    });
  }

  const token = crypto.randomBytes(32).toString("hex");

  sessions.set(token, {
    expiresAt: Date.now() + 8 * 60 * 60 * 1000
  });

  res.json({
    success: true,
    token
  });
});

// Logout
app.post("/api/admin/logout", requireAdmin, (req, res) => {
  const token = req.headers.authorization.slice(7);

  sessions.delete(token);

  res.json({
    success: true,
    message: "Logged out successfully."
  });
});

// =====================================
// THUMBNAIL UPLOAD
// =====================================

const allowedTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const extension = allowedTypes[file.mimetype];

    if (!extension) {
      return cb(new Error("Unsupported image format."));
    }

    cb(null, crypto.randomUUID() + extension);
  }
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, cb) => {
    if (!allowedTypes[file.mimetype]) {
      return cb(
        new Error("Only JPG, PNG and WEBP images are allowed.")
      );
    }

    cb(null, true);
  }
});

// =====================================
// SERVER STATUS
// =====================================

app.get("/api/status", (req, res) => {
  res.json({
    success: true,
    project: "VALA RAJADAHANA",
    server: "online",
    telegramBot: "configured"
  });
});

// =====================================
// ADMIN VIDEO LIST
// =====================================

app.get("/api/admin/videos", requireAdmin, (req, res) => {
  const videos = readVideos().map(video => ({
    id: video.id,
    title: video.title,
    description: video.description,
    thumbnail: video.thumbnail,
    published: Boolean(video.published),
    createdAt: video.createdAt
  }));

  res.json(videos);
});

// =====================================
// ADD NEW VIDEO
// =====================================

app.post(
  "/api/admin/videos",
  requireAdmin,
  (req, res, next) => {
    upload.single("thumbnail")(req, res, error => {
      if (error) return next(error);
      next();
    });
  },
  (req, res) => {
    try {
      const { title, description, fileId } = req.body;

      if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof description !== "string" ||
        !description.trim() ||
        typeof fileId !== "string" ||
        !fileId.trim()
      ) {
        if (req.file) fs.unlinkSync(req.file.path);

        return res.status(400).json({
          success: false,
          message: "Please fill all required fields."
        });
      }

      if (
        title.length > 150 ||
        description.length > 2000 ||
        fileId.length > 2048
      ) {
        if (req.file) fs.unlinkSync(req.file.path);

        return res.status(400).json({
          success: false,
          message: "One or more fields are too long."
        });
      }

      const videos = readVideos();

      const video = {
        id: crypto.randomUUID(),
        title: title.trim(),
        description: description.trim(),
        fileId: fileId.trim(),
        thumbnail: req.file
          ? "/uploads/" + req.file.filename
          : "",
        published: false,
        createdAt: new Date().toISOString()
      };

      videos.push(video);
      saveVideos(videos);

      res.status(201).json({
        success: true,
        message: "Video saved successfully!",
        video: {
          id: video.id,
          title: video.title,
          description: video.description,
          thumbnail: video.thumbnail,
          published: false
        }
      });

    } catch (error) {
      console.error("Add video error:", error.message);

      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      res.status(500).json({
        success: false,
        message: "Could not save video."
      });
    }
  }
);

// =====================================
// PUBLISH TO TELEGRAM PRIVATE CHANNEL
// =====================================

app.post(
  "/api/admin/videos/:id/publish",
  requireAdmin,
  async (req, res) => {
    try {
      console.log("\n========== TELEGRAM PUBLISH ==========");
      console.log("Video ID:", req.params.id);
      console.log("Channel ID configured:", Boolean(CHANNEL_ID));

      if (!PUBLIC_BASE_URL) {
        throw new Error("PUBLIC_BASE_URL is missing in .env");
      }

      const baseUrl = new URL(PUBLIC_BASE_URL);

      if (
        !["http:", "https:"].includes(baseUrl.protocol) ||
        baseUrl.username ||
        baseUrl.password
      ) {
        throw new Error("PUBLIC_BASE_URL is invalid.");
      }

      if (
        baseUrl.protocol === "http:" &&
        baseUrl.hostname !== "localhost" &&
        baseUrl.hostname !== "127.0.0.1"
      ) {
        throw new Error(
          "Public website URL must use HTTPS."
        );
      }

      if (
        baseUrl.protocol === "https:" &&
        !baseUrl.hostname.includes(".")
      ) {
        throw new Error("PUBLIC_BASE_URL hostname is invalid.");
      }

      const videos = readVideos();

      const video = videos.find(
        item => item.id === req.params.id
      );

      if (!video) {
        return res.status(404).json({
          success: false,
          message: "Video not found."
        });
      }

      if (video.published) {
        return res.status(409).json({
          success: false,
          message: "This video has already been published."
        });
      }

      if (!video.thumbnail) {
        return res.status(400).json({
          success: false,
          message: "Please upload a thumbnail first."
        });
      }

      const thumbnailName = path.basename(video.thumbnail);
      const photoPath = path.join(UPLOAD_DIR, thumbnailName);

      if (!fs.existsSync(photoPath)) {
        throw new Error("Thumbnail image not found on server.");
      }

      const watchUrl = new URL("/watch.html", baseUrl);
      watchUrl.searchParams.set("video", video.id);

      function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, char => ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;"
        })[char]);
      }

      const caption =
        "👑 <b>" + escapeHtml(video.title) + "</b>\n\n" +
        escapeHtml(video.description).slice(0, 700) +
        "\n\n✨ <b>VALA RAJADAHANA</b>";

      console.log("Sending thumbnail to Telegram...");

      const message = await bot.telegram.sendPhoto(
        CHANNEL_ID,
        {
          source: photoPath
        },
        {
          caption,
          parse_mode: "HTML",

          reply_markup: {
            inline_keyboard: [[
              {
                text: "🎬 WATCH FREE",
                url: watchUrl.toString()
              }
            ]]
          }
        }
      );

      // Save published status only after Telegram confirms success.
      video.published = true;
      video.publishedAt = new Date().toISOString();
      video.telegramMessageId = message.message_id;

      saveVideos(videos);

      console.log("Telegram publication successful!");
      console.log("Message ID:", message.message_id);
      console.log("======================================\n");

      res.json({
        success: true,
        message: "Video published successfully to Telegram!"
      });

    } catch (error) {
      console.error("\n========== TELEGRAM PUBLISH ERROR ==========");
      console.error("Message:", error.message);
      console.error(
        "Telegram description:",
        error.response?.description || "Not provided"
      );
      console.error(
        "Telegram error code:",
        error.response?.error_code || "Not provided"
      );
      console.error("============================================\n");

      res.status(500).json({
        success: false,
        message:
          error.response?.description ||
          error.message ||
          "Telegram publish failed."
      });
    }
  }
);

// =====================================
// PUBLIC VIDEO DETAILS
// =====================================

app.get("/api/public/videos/:id", (req, res) => {
  const video = readVideos().find(
    item =>
      item.id === req.params.id &&
      item.published === true
  );

  if (!video) {
    return res.status(404).json({
      success: false,
      message: "Video not found."
    });
  }

  res.json({
    success: true,

    video: {
      id: video.id,
      title: video.title,
      description: video.description,
      thumbnail: video.thumbnail
    }
  });
});

// =====================================
// TELEGRAM BOT COMMANDS
// =====================================

bot.start(ctx => {
  ctx.reply(
    "👑 Welcome to VALA RAJADAHANA!\n\n" +
    "Send a video to receive its Telegram File ID."
  );
});

bot.help(ctx => {
  ctx.reply(
    "Send a video to this bot to get its Telegram File ID."
  );
});

bot.command("myid", ctx => {
  ctx.reply(
    "Your Telegram ID: " + ctx.chat.id
  );
});

bot.command("testchannel", async ctx => {
  try {
    await bot.telegram.sendMessage(
      CHANNEL_ID,
      "👑 VALA RAJADAHANA CHANNEL CONNECTION TEST"
    );

    ctx.reply("✅ Channel test successful!");

  } catch (error) {
    console.error(
      "Channel test error:",
      error.response?.description || error.message
    );

    ctx.reply(
      "❌ Channel test failed. Check the server terminal."
    );
  }
});

bot.on("video", async ctx => {
  try {
    const fileId = ctx.message.video.file_id;

    await ctx.reply(
      "✅ VIDEO RECEIVED!\n\n" +
      "📌 Telegram File ID:\n\n" +
      fileId
    );

    console.log("Received video File ID:", fileId);

  } catch (error) {
    console.error("Video handler error:", error.message);
  }
});

bot.on("document", async ctx => {
  const document = ctx.message.document;

  if (
    document.mime_type &&
    document.mime_type.startsWith("video/")
  ) {
    await ctx.reply(
      "📌 Telegram Video File ID:\n\n" +
      document.file_id
    );
  }
});

bot.catch(error => {
  console.error("Telegram bot error:", error.message);
});

// =====================================
// GLOBAL ERROR HANDLER
// =====================================

app.use((error, req, res, next) => {
  console.error("Server request error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(400).json({
    success: false,
    message: error.message || "Request failed."
  });
});

// =====================================
// START SERVER AND BOT
// =====================================

const server = app.listen(PORT, () => {
  console.log("\n👑 VALA RAJADAHANA SYSTEM");
  console.log("--------------------------------");
  console.log(`🌐 Website: http://localhost:${PORT}`);
  console.log("📢 Telegram channel configured");
  console.log("🔐 Admin authentication enabled");
  console.log("--------------------------------\n");
});

bot.launch()
  .then(() => {
    console.log("✅ Telegram bot is running!");
  })
  .catch(error => {
    console.error("❌ Telegram bot startup failed:", error.message);
  });

function shutdown(signal) {
  console.log(`Stopping server (${signal})...`);

  bot.stop(signal);

  server.close(() => {
    process.exit(0);
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

