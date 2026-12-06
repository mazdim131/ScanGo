const ownerOrAdmin = (req, res, next) => {
  const role = (req.user?.role || "").trim().toLowerCase();
  if (role === "teacher" || role === "admin" || role === "guru") {
    return next();
  }

  const tokenNis = req.user?.nis;
  const paramNis = req.params?.nis;
  if (
    tokenNis !== undefined &&
    tokenNis !== null &&
    paramNis !== undefined &&
    String(tokenNis).trim() !== "" &&
    String(tokenNis).trim() === String(paramNis).trim()
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "Akses ditolak. Anda tidak memiliki izin untuk data ini.",
  });
};

module.exports = ownerOrAdmin;
