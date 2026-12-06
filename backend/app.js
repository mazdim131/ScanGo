const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const jwtSecret = process.env.JWT_SECRET || "";
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET wajib diatur dan minimal 32 karakter.");
}

const dataRoutes = require("./routes/dataRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const errorHandler = require("./middlewares/errorMiddleware");
const verifyToken = require("./middlewares/authMiddleware");
const verifyAdmin = require("./middlewares/adminMiddleware");

const app = express();
app.set("trust proxy", 1);

// Static frontend assets (for local dev / direct server usage)
app.use("/frontEnd", express.static(path.join(__dirname, "../frontEnd")));
app.use(express.static(path.join(__dirname, "../public")));

const ORIGIN_FRONTEND = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const isSameOrigin = (req) => {
  const origin = req.get("Origin");
  if (!origin) return true;
  const reqHost = req.get("host");
  if (!reqHost) return false;
  try {
    return new URL(origin).host === reqHost;
  } catch (e) {
    return false;
  }
};

// Helmet & body parser harus dipasang sebelum route
app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// CORS: izinkan origin eksplisit (dari env) dan request same-origin.
// Request tanpa Origin header (curl, server-to-server) selalu diizinkan.
app.use(
  cors((req, callback) => {
    const origin = req.get("Origin");
    let allow = false;

    if (!origin) {
      allow = true;
    } else {
      const sameOrigin = (() => {
        const reqHost = req.get("host");
        if (!reqHost) return false;
        try {
          return new URL(origin).host === reqHost;
        } catch (e) {
          return false;
        }
      })();

      const isLocalDevOrigin =
        process.env.NODE_ENV !== "production" &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

      allow = ORIGIN_FRONTEND.includes(origin) || sameOrigin || isLocalDevOrigin;
    }

    callback(null, {
      origin: allow,
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "api-token"],
    });
  }),
);

// CSRF protection for non-GET API requests (defense-in-depth with SameSite cookies)
app.use("/api", (req, res, next) => {
  const method = (req.method || "GET").toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return next();
  if (req.get("X-Requested-With") === "fetch") return next();
  const origin = req.get("Origin");
  if (origin && (ORIGIN_FRONTEND.includes(origin) || isSameOrigin(req))) return next();
  return res.status(403).json({ success: false, message: "Permintaan tidak valid." });
});

// Rate limiter global sebelum route API
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1400,
  message: { success: false, message: "Terlalu banyak permintaan. Coba lagi nanti." },
});
app.use("/api", globalLimiter);

// Auth routes (public login/register/logout + protected register-bulk)
app.use("/api/auth", authRoutes);

// Admin routes
app.use("/api/admin", adminRoutes);

// Data routes (attendances + users) mounted on both prefixes for compatibility
app.use("/api/v1", dataRoutes);
app.use("/api", dataRoutes);

// Sign-in page route (clean URL)
app.get(["/signin", "/sign-in"], (req, res) => {
  res.sendFile(path.join(__dirname, "../frontEnd/page/structure/signIn.html"));
});

// OpenAPI docs (disabled in production; teacher/admin only otherwise)
const docsGuard = [
  (req, res, next) => {
    if (process.env.NODE_ENV === "production") {
      return res.status(404).json({ success: false, message: "Not found" });
    }
    return next();
  },
  verifyToken,
  verifyAdmin,
];

app.get("/openapi.yaml", docsGuard, (req, res) => {
  res.type("application/yaml");
  fs.createReadStream(path.join(__dirname, "../openapi.yaml")).pipe(res);
});

app.get("/api-docs", docsGuard, (req, res) => {
  res.sendFile(path.join(__dirname, "../swagger.html"));
});

// Cron endpoint (Vercel Cron). Auth is enforced in controller (Phase 4 hardens).
app.get("/api/cron/auto-checkout", async (req, res) => {
  const { autoCheckout } = require("./controllers/attendanceController");
  return autoCheckout(req, res);
});

// Centralized error handling middleware
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server STANDBY di: http://localhost:${PORT}`);
  });
}

module.exports = app;
