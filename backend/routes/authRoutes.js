const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const authController = require("../controllers/authController");
const verifyToken = require("../middlewares/authMiddleware");
const verifyAdmin = require("../middlewares/adminMiddleware");

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "Terlalu banyak percobaan login. Coba lagi nanti." },
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: "Terlalu banyak permintaan registrasi. Coba lagi nanti." },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * @route POST /api/auth/register
 * @desc Register new user (public, rate-limited)
 */
router.post("/register", registerLimiter, authController.register);

/**
 * @route POST /api/auth/login
 * @desc Login user (public, rate-limited)
 */
router.post("/login", loginLimiter, authController.login);

/**
 * @route POST /api/auth/logout
 * @desc Logout user (clears cookie)
 */
router.post("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  res.json({ success: true, message: "Logout berhasil!" });
});

/**
 * @route POST /api/auth/register-bulk
 * @desc Bulk register users (teacher/admin only)
 */
router.post("/register-bulk", verifyToken, verifyAdmin, authController.registerBulk);

module.exports = router;
