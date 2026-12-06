const supabase = require("../config/db");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { registerSchema, bulkUserSchema, escapeLike } = require("../validators");

const DUMMY_BCRYPT_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8uJ5v1rQj8r7m1s1rQj8r7m1s1rQj8";

const resolveUserRole = (role, req) => {
  const requested = String(role || "").trim().toLowerCase();
  const publicRoles = ["student", "user"];
  if (publicRoles.includes(requested)) return requested;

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
        const verified = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        const callerRole = (verified.role || "").trim().toLowerCase();
        if (callerRole === "teacher" || callerRole === "admin") return "teacher";
      } catch (error) {
        // token tidak valid -> perlakukan sebagai registrasi publik
      }
    }
  }
  return "student";
};

const register = async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const first = parsed.error.issues?.[0];
      const field = first?.path?.[0] ? String(first.path[0]) : "";
      const msg = field ? `Data registrasi tidak valid (${field}).` : "Data registrasi tidak valid.";
      return res.status(400).json({ success: false, message: msg });
    }

    const { email, password, role, username, idcard, rombel, nis, whatsapp, rayon, kelas, jenisKelamin } = parsed.data;
    const requestedRole = String(role || "").trim().toLowerCase();
    const userRole = resolveUserRole(role, req);
    const isTeacher = userRole === "teacher";

    if (requestedRole === "teacher" && !isTeacher) {
      return res.status(403).json({ message: "Hanya admin/guru yang bisa menambah akun guru. Silakan login ulang." });
    }

    if (!isTeacher && !kelas) {
      return res.status(400).json({ message: "Semua kolom input wajib diisi!" });
    }

    const { data: existingUser } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existingUser) {
      return res.status(400).json({ message: "Email sudah terdaftar!" });
    }

    const { data: existingUsername } = await supabase
      .from("users")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (existingUsername) {
      return res.status(400).json({ message: "Username sudah digunakan!" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const nisNum = Number(String(nis).trim());

    const { data, error } = await supabase
      .from("users")
      .insert([
        {
          email,
          password: hashedPassword,
          role: userRole,
          username,
          idcard,
          rombel,
          nis: nisNum,
          whatsapp,
          rayon,
          kelas: isTeacher && !kelas ? null : kelas,
          jenisKelamin,
        },
      ])
      .select("id, email, role, username, idcard, rombel, nis, whatsapp, rayon, kelas, jenisKelamin");

    if (error) throw error;

    return res.status(201).json({ message: "Registrasi berhasil!", user: data[0] });
  } catch (error) {
    console.error("Error Register: ", error.message);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "Email dan password wajib diisi!" });
    }

    const { data: user, error } = await supabase
      .from("users")
      .select("id, email, password, role, username, idcard, rombel, nis, whatsapp, rayon, kelas")
      .eq("email", String(email).trim())
      .maybeSingle();

    if (error) {
      console.error("Error Login lookup:", error.message);
      return res.status(500).json({ message: "Terjadi kesalahan pada server." });
    }

    const passwordHash = user?.password || DUMMY_BCRYPT_HASH;
    const isPasswordValid = await bcrypt.compare(String(password), passwordHash);
    if (!user || !isPasswordValid) {
      return res.status(401).json({ message: "Email atau password salah!" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, nis: user.nis },
      process.env.JWT_SECRET,
      { expiresIn: "8h" },
    );

    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
      path: "/",
    };
    res.cookie("token", token, cookieOptions);

    const responsePayload = {
      message: "Login berhasil!",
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
    };
    // Dev-only fallback for cross-origin local setups (e.g. Live Server :5501 -> API :3000)
    if (process.env.NODE_ENV !== "production") {
      responsePayload.token = token;
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("Error Login: ", error.message);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const registerBulk = async (req, res) => {
  try {
    const { users } = req.body || {};
    if (!Array.isArray(users) || users.length === 0) {
      return res.status(400).json({ success: false, message: "Data users tidak valid atau kosong!" });
    }
    if (users.length > 500) {
      return res.status(400).json({ success: false, message: "Maksimal 500 baris per permintaan." });
    }

    const normalized = [];
    const rowErrors = [];
    for (let i = 0; i < users.length; i++) {
      const parsed = bulkUserSchema.safeParse(users[i]);
      if (!parsed.success) {
        rowErrors.push({ index: i, message: "Data baris tidak valid." });
        continue;
      }
      const u = parsed.data;
      const nisStr = u.nis === "" || u.nis == null ? null : String(u.nis).trim();
      if (nisStr !== null && !/^\d+$/.test(nisStr)) {
        rowErrors.push({ index: i, message: "NIS harus berupa angka." });
        continue;
      }
      // Password dari klien diabaikan. Kolom password NOT NULL => simpan hash acak 32-byte (tidak bisa login sampai direset).
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      normalized.push({
        username: u.username,
        email: u.email,
        role: u.role === "teacher" ? "teacher" : "student",
        idcard: u.idcard ? String(u.idcard).trim() : null,
        rombel: u.rombel ?? null,
        nis: nisStr === null ? null : Number(nisStr),
        whatsapp: u.whatsapp ?? "",
        rayon: u.rayon ?? null,
        kelas: u.kelas ?? null,
        jenisKelamin: u.jenisKelamin ?? null,
        password: hashedPassword,
      });
    }

    if (rowErrors.length > 0) {
      return res.status(400).json({ success: false, message: "Terdapat data tidak valid.", errors: rowErrors.slice(0, 20) });
    }

    const { data, error } = await supabase
      .from("users")
      .insert(normalized)
      .select("id, username, email, role, nis");
    if (error) {
      console.error("Error register-bulk insert:", error.message);
      return res.status(500).json({ success: false, message: "Terjadi kesalahan saat menyimpan data." });
    }

    return res.json({
      success: true,
      message: `${data.length} data berhasil disimpan!`,
      data,
    });
  } catch (error) {
    console.error("Error register-bulk:", error.message);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan saat menyimpan data." });
  }
};

module.exports = { register, login, registerBulk };
