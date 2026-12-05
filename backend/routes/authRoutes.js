const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const authController = require("../controllers/authController");
const verifyToken = require("../middlewares/authMiddleware");
const verifyAdmin = require("../middlewares/adminMiddleware");

// Store in-memory (default). Untuk production serverless/multi-instance,
// ganti dengan store bersama (Upstash Redis / Vercel KV) lewat opsi `store`.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const email = String(req.body?.email || "").trim().toLowerCase();
    return `${ip}:${email}`;
  },
  message: { success: false, message: "Terlalu banyak percobaan. Coba lagi nanti." },
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak permintaan. Coba lagi nanti." },
});

router.post("/register", registerLimiter, authController.register);
router.post("/login", loginLimiter, authController.login);

router.post("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  res.json({ success: true, message: "Logout berhasil!" });
});

router.post("/register-bulk", verifyToken, verifyAdmin, authController.registerBulk);

module.exports = router;
