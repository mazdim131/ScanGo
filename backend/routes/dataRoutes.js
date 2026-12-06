const express = require("express");
const router = express.Router();

const verifyToken = require("../middlewares/authMiddleware");
const verifyAdmin = require("../middlewares/adminMiddleware");
const ownerOrAdmin = require("../middlewares/ownerOrAdmin");

const {
  storeAttendance,
  tapAttendance,
  manualAttendance,
  getAttendances,
  getTrafficAnalytics,
  updateAttendance,
  deleteAttendance,
  getUserAttendances,
  autoCheckout,
} = require("../controllers/attendanceController");

const {
  getUsers,
  getUserByNis,
  updateUser,
  deleteUser,
} = require("../controllers/userController");

// Attendances
router.get("/attendances", verifyToken, getAttendances);
router.get("/attendances/traffic", verifyToken, getTrafficAnalytics);
router.post("/attendances/store", storeAttendance); // CSRF-protected at app level
router.post("/attendances/tap", tapAttendance); // CSRF-protected at app level
router.post("/attendances/manual", manualAttendance); // CSRF-protected at app level
router.post("/attendances/auto-checkout", verifyToken, verifyAdmin, autoCheckout);
router.put("/attendances/:id", verifyToken, verifyAdmin, updateAttendance);
router.delete("/attendances/:id", verifyToken, verifyAdmin, deleteAttendance);

// Users
router.get("/users", verifyToken, getUsers); // authenticated users (student can view pages that list users)
router.get("/users/:nis/attendances", verifyToken, ownerOrAdmin, getUserAttendances);
router.get("/users/:nis", verifyToken, ownerOrAdmin, getUserByNis);
router.put("/users/id/:id", verifyToken, verifyAdmin, updateUser);
router.delete("/users/id/:id", verifyToken, verifyAdmin, deleteUser);

module.exports = router;
