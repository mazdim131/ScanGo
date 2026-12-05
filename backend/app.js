const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const dataRoutes = require("./routes/dataRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const errorHandler = require("./middlewares/errorMiddleware");
const verifyToken = require("./middlewares/authMiddleware");
const verifyAdmin = require("./middlewares/adminMiddleware");

const app = express();

const ORIGIN_FRONTEND = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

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

      allow = ORIGIN_FRONTEND.includes(origin) || sameOrigin;
    }

    callback(null, {
      origin: allow,
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "api-token"],
    });
  }),
);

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

// Scheduler auto-checkout harian pukul 14:30 WIB (sistem yang melakukan absen keluar)
let lastAutoCheckoutDate = null;

const runAutoCheckoutOnce = async (reason) => {
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (lastAutoCheckoutDate === today) return;
  lastAutoCheckoutDate = today;
  try {
    const { performAutoCheckout } = require("./controllers/attendanceController");
    const result = await performAutoCheckout();
    console.log(`[AutoCheckout][${reason}]`, result.message);
  } catch (e) {
    console.error(`[AutoCheckout][${reason}] error:`, e.message);
    // izinkan retry hari yang sama jika gagal
    lastAutoCheckoutDate = null;
  }
};

// Cek saat server start: jika sudah lewat 14:30 WIB hari ini, jalankan sekali
(async () => {
  const mins = (() => {
    const { getWibMinutesNow } = require("./services/helper");
    return getWibMinutesNow();
  })();
  if (mins >= 14 * 60 + 30) {
    await runAutoCheckoutOnce("startup");
  }
})();

// Interval tiap 30 detik, window 14:30-14:35 agar tidak miss
setInterval(async () => {
  try {
    const { getWibMinutesNow } = require("./services/helper");
    const mins = getWibMinutesNow();
    // Window 5 menit: 14:30 s/d 14:35
    if (mins >= 14 * 60 + 30 && mins <= 14 * 60 + 35) {
      await runAutoCheckoutOnce("interval");
    }
  } catch (e) {
    console.error("[AutoCheckout] error:", e.message);
  }
}, 30 * 1000);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server STANDBY di: http://localhost:${PORT}`);
  });
}

module.exports = app;
