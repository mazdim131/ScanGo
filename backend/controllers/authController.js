const supabase = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const DUMMY_BCRYPT_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8uJ5v1rQj8r7m1s1rQj8r7m1s1rQj8";

const resolveUserRole = (role, req) => {
  const requested = String(role || "").trim().toLowerCase();

  const publicRoles = ["student", "user"];
  if (publicRoles.includes(requested)) {
    return requested;
  }

  // Role "teacher" hanya boleh dibuat oleh admin/guru yang sudah login.
  if (requested === "teacher") {
    let token = req.cookies?.token;
    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (token) {
      try {
        const verified = jwt.verify(token, process.env.JWT_SECRET, {
          algorithms: ["HS256"],
        });
        const callerRole = (verified.role || "").trim().toLowerCase();
        if (callerRole === "teacher" || callerRole === "admin") {
          return "teacher";
        }
      } catch (error) {
        // token tidak valid -> perlakukan sebagai registrasi publik
      }
    }
  }

  return "student";
};

const register = async (req, res) => {
  try {
    const { email, password, role, username, idcard, rombel, nis, whatsapp, rayon, kelas, jenisKelamin } = req.body;

    const userRole = resolveUserRole(role, req);
    const isTeacher = userRole === "teacher";

    if (
      !email ||
      !password ||
      !username ||
      !idcard ||
      !userRole ||
      !rombel ||
      !nis ||
      !whatsapp ||
      !rayon ||
      !jenisKelamin ||
      (!isTeacher && !kelas)
    ) {
      return res.status(400).json({
        message: "Semua kolom input wajib diisi!",
      });
    }

    const { data: existingUser } = await supabase
      .from("users")
      .select("email")
      .eq("email", email)
      .maybeSingle();

    if (existingUser) {
      return res.status(400).json({
        message: "Email sudah terdaftar!",
      });
    }

    const { data: existingUsername } = await supabase
      .from("users")
      .select("username")
      .eq("username", username)
      .maybeSingle();

    if (existingUsername) {
      return res.status(400).json({
        message: "Username sudah digunakan!",
      });
    }

    if (!/^\d+$/.test(String(nis))) {
      return res.status(400).json({
        message: "NIS harus berupa angka!",
      });
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const nisNum = Number(nis);

    const { data, error } = await supabase
      .from("users")
      .insert([
        {
          email: email,
          password: hashedPassword,
          role: userRole,
          username: username,
          idcard: idcard,
          rombel: rombel,
          nis: nisNum,
          whatsapp: whatsapp,
          rayon: rayon,
          kelas: isTeacher && !kelas ? null : kelas,
          jenisKelamin: jenisKelamin,
        },
      ])
      .select("id, email, role, username, idcard, rombel, nis, whatsapp, rayon, kelas, jenisKelamin");

    if (error) throw error;

    return res.status(201).json({
      message: "Registrasi berhasil!",
      user: data[0],
    });
  } catch (error) {
    console.error("Error Register: ", error.message);
    return res.status(500).json({
      message: "Terjadi kesalahan pada server.",
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email dan password wajib diisi!",
      });
    }

    const { data: user, error } = await supabase
      .from("users")
      .select("id, email, password, role, username, idcard, rombel, nis, whatsapp, rayon, kelas")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      console.error("Error Login lookup:", error.message);
      return res.status(500).json({
        message: "Terjadi kesalahan pada server.",
      });
    }

    // Perbandingan palsu saat user tidak ditemukan agar waktu respons seragam.
    const passwordHash = user?.password || DUMMY_BCRYPT_HASH;
    const isPasswordValid = await bcrypt.compare(String(password), passwordHash);
    if (!user || !isPasswordValid) {
      return res.status(401).json({
        message: "Email atau password salah!",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        nis: user.nis,
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" },
    );

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      message: "Login berhasil!",
      token: token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        username: user.username,
        idcard: user.idcard,
        rombel: user.rombel,
        nis: user.nis,
        whatsapp: user.whatsapp,
        rayon: user.rayon,
        kelas: user.kelas,
      },
    });
  } catch (error) {
    console.error("Error Login: ", error.message);
    return res.status(500).json({
      message: "Terjadi kesalahan pada server.",
    });
  }
};

const registerBulk = async (req, res) => {
  try {
    const { users } = req.body;
    if (!users || !Array.isArray(users) || users.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Data users tidak valid atau kosong!",
      });
    }

    const usersNormalized = users.map((u) => ({
      ...u,
      idcard: u.idcard !== "" && u.idcard != null ? String(u.idcard).trim() : null,
      nis: u.nis !== "" && u.nis != null ? Number(u.nis) : null,
    }));

    const hasNonNumeric = users.some(
      (u) => u.nis !== "" && u.nis != null && !/^\d+$/.test(String(u.nis)),
    );

    if (hasNonNumeric) {
      return res.status(400).json({
        success: false,
        message: "Terdapat data dengan NIS yang bukan angka!",
      });
    }

    const { data, error } = await supabase.from("users").insert(usersNormalized).select("id, username, email, role, nis");
    if (error) throw error;

    res.json({
      success: true,
      message: `${data.length} data berhasil disimpan!`,
      data,
    });
  } catch (error) {
    console.error("Error register-bulk:", error.message);
    res.status(500).json({ success: false, message: "Terjadi kesalahan saat menyimpan data." });
  }
};

module.exports = {
  register,
  login,
  registerBulk,
};
