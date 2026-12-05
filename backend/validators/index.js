const { z } = require("zod");

const ATTENDANCE_STATUSES = ["Hadir", "terlambat", "Izin", "Sakit", "Alfa"];
const ROLES = ["student", "teacher"];

const escapeLike = (value) => String(value).replace(/[\\%_]/g, (m) => `\\${m}`);

const isValidMac = (value) => /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(String(value));
const isValidIdcard = (value) => /^\d{1,32}$/.test(String(value));

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
  username: z.string().trim().min(3).max(60).regex(/^[^<>"'&]+$/, "Username mengandung karakter tidak valid"),
  idcard: z.string().trim().regex(/^\d{1,32}$/, "ID card tidak valid"),
  rombel: z.string().trim().min(1).max(30),
  nis: z.union([z.string(), z.number()]).refine((v) => /^\d+$/.test(String(v).trim()), "NIS harus berupa angka"),
  whatsapp: z.string().trim().regex(/^\+?\d{8,20}$/, "Nomor WhatsApp tidak valid"),
  rayon: z.string().trim().min(1).max(30),
  kelas: z.string().trim().max(30).optional().nullable(),
  jenisKelamin: z.string().trim().min(1).max(20),
  role: z.string().trim().optional(),
});

const bulkUserSchema = z.object({
  username: z.string().trim().min(1).max(60),
  email: z.string().trim().email().max(254),
  role: z.enum(ROLES).default("student"),
  idcard: z.union([z.string(), z.number(), z.null()]).optional().transform((v) => (v === "" || v == null ? null : String(v).trim())),
  rombel: z.string().trim().max(30).optional().nullable(),
  nis: z.union([z.string(), z.number(), z.null()]).optional(),
  whatsapp: z.union([z.string(), z.number()]).optional().transform((v) => (v == null ? "" : String(v).trim())),
  rayon: z.string().trim().max(30).optional().nullable(),
  kelas: z.string().trim().max(30).optional().nullable(),
  jenisKelamin: z.string().trim().max(20).optional().nullable(),
}); // unknown keys stripped by default (password/id ignored)

const statusSchema = z.enum(ATTENDANCE_STATUSES);

module.exports = {
  ATTENDANCE_STATUSES,
  ROLES,
  escapeLike,
  isValidMac,
  isValidIdcard,
  registerSchema,
  bulkUserSchema,
  statusSchema,
};
