const supabase = require("../config/db");

const USER_SAFE_COLUMNS =
  "id, username, email, role, idcard, rombel, nis, whatsapp, rayon, kelas, jenisKelamin, created_at";

const parsePagination = (req) => {
  const pageRaw = Number.parseInt(req.query.page, 10);
  const limitRaw = Number.parseInt(req.query.limit, 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 200;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
};

const getUsers = async (req, res) => {
  try {
    const { page, limit, from, to } = parsePagination(req);
    const { data: users, error, count } = await supabase
      .from("users")
      .select(USER_SAFE_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      console.error("Error fetch users:", error.message);
      throw error;
    }

    res.json({
      success: true,
      data: users || [],
      pagination: {
        page,
        limit,
        total: count ?? (users ? users.length : 0),
      },
    });
  } catch (error) {
    console.error("Error get users:", error.message);
    res.status(500).json({ success: false, message: "Gagal memuat data pengguna." });
  }
};

const getUserByNis = async (req, res) => {
  const nis = String(req.params.nis || "").trim();
  if (!/^\d+$/.test(nis)) {
    return res.status(400).json({ success: false, error: "NIS tidak valid." });
  }
  try {
    const { data, error } = await supabase
      .from("users")
      .select(USER_SAFE_COLUMNS)
      .eq("nis", nis)
      .maybeSingle();

    if (error) {
      console.error("Error get user by nis:", error.message);
      throw error;
    }
    if (!data)
      return res
        .status(404)
        .json({ success: false, error: "Siswa tidak ditemukan" });

    res.json({ success: true, user: data });
  } catch (error) {
    console.error("Error get user by nis:", error.message);
    res.status(500).json({ success: false, message: "Gagal memuat data siswa." });
  }
};

const updateUser = async (req, res) => {
  const { id } = req.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: "ID tidak valid." });
  }

  const { username, email, rombel, role, idcard, whatsapp, rayon, kelas, nis, jenisKelamin } = req.body;

  if (nis !== undefined && nis !== null && String(nis).trim() !== "" && !/^\d+$/.test(String(nis).trim())) {
    return res
      .status(400)
      .json({ success: false, message: "NIS/NIP harus berupa angka." });
  }

  const updates = {};
  if (username !== undefined) updates.username = String(username).trim();
  if (email !== undefined) updates.email = String(email).trim();
  if (rombel !== undefined) updates.rombel = String(rombel).trim();
  if (role !== undefined) {
    const roleNorm = String(role).trim().toLowerCase();
    if (!["student", "teacher"].includes(roleNorm)) {
      return res.status(400).json({ success: false, message: "Role tidak valid." });
    }
    updates.role = roleNorm;
  }
  if (idcard !== undefined) updates.idcard = String(idcard).trim();
  if (whatsapp !== undefined) updates.whatsapp = String(whatsapp).trim();
  if (rayon !== undefined) updates.rayon = String(rayon).trim();
  if (kelas !== undefined) updates.kelas = String(kelas).trim();
  if (jenisKelamin !== undefined) updates.jenisKelamin = String(jenisKelamin).trim();
  if (nis !== undefined && String(nis).trim() !== "") {
    updates.nis = Number(String(nis).trim());
  }

  if (Object.keys(updates).length === 0) {
    return res
      .status(200)
      .json({ success: true, message: "Tidak ada perubahan data." });
  }

  try {
    const { data, error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", userId)
      .select("id");

    if (error) {
      console.error("Error update user:", error.message);
      throw error;
    }

    if (!data || data.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Data tidak ditemukan." });
    }

    return res
      .status(200)
      .json({ success: true, message: "Data berhasil diupdate!" });
  } catch (error) {
    console.error("Error update user catch:", error.message);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan saat memperbarui data." });
  }
};

const deleteUser = async (req, res) => {
  const { id } = req.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: "ID tidak valid." });
  }

  try {
    const { data, error } = await supabase
      .from("users")
      .delete()
      .eq("id", userId)
      .select("id");

    if (error) {
      console.error("Error delete user:", error.message);
      throw error;
    }

    if (!data || data.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Data tidak ditemukan." });
    }

    return res
      .status(200)
      .json({ success: true, message: "Data berhasil dihapus!" });
  } catch (error) {
    console.error("Error delete user catch:", error.message);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan saat menghapus data." });
  }
};

module.exports = {
  getUsers,
  getUserByNis,
  updateUser,
  deleteUser,
};
