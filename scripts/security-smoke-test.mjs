#!/usr/bin/env node
/**
 * Security smoke test (read-only / no DB mutation).
 * Usage:
 *   node scripts/security-smoke-test.mjs
 * Requires local server running at BASE_URL (default http://localhost:3000)
 * and local .env with JWT_SECRET for token-signing checks.
 */
import dotenv from "dotenv";
import jwt from "jsonwebtoken";

dotenv.config();

const BASE = process.env.BASE_URL || "http://localhost:3000";
const secret = process.env.JWT_SECRET;

const results = [];
function log(ok, name, detail = "") {
  results.push({ ok, name, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " - " + detail : ""}`);
}

async function check(name, fn) {
  try { await fn(); } catch (e) { log(false, name, e.message); }
}

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { res, text, json };
}

await check("Protected GET /api/users without token => 401/403", async () => {
  const { res } = await req("/api/users");
  log([401,403].includes(res.status), "GET /api/users no token", `status=${res.status}`);
});

await check("Protected DELETE /api/users/id/1 without token => 401/403", async () => {
  const { res } = await req("/api/users/id/1", { method: "DELETE" });
  log([401,403].includes(res.status), "DELETE /api/users/id/1 no token", `status=${res.status}`);
});

await check("Protected GET /api/attendances without token => 401/403", async () => {
  const { res } = await req("/api/attendances");
  log([401,403].includes(res.status), "GET /api/attendances no token", `status=${res.status}`);
});

if (!secret) {
  log(false, "JWT_SECRET present for local tests", "missing");
} else {
  const student = jwt.sign({ id: 1, role: "student", nis: 12345, email: "s@test.local" }, secret, { algorithm: "HS256", expiresIn: "8h" });
  const teacher = jwt.sign({ id: 2, role: "teacher", nis: 99999, email: "t@test.local" }, secret, { algorithm: "HS256", expiresIn: "8h" });
  const ah = (t) => ({ Authorization: `Bearer ${t}`, "X-Requested-With": "fetch" });

  await check("Student token on /api/users => 403", async () => {
    const { res } = await req("/api/users", { headers: ah(student) });
    log(res.status === 403, "student GET /api/users", `status=${res.status}`);
  });

  await check("Student reads other NIS => 403", async () => {
    const { res } = await req("/api/users/99999", { headers: ah(student) });
    log(res.status === 403, "student GET other NIS", `status=${res.status}`);
  });

  await check("Owner reads own NIS (authz passes)", async () => {
    const { res } = await req("/api/users/12345", { headers: ah(student) });
    // 200 if exists, 404 if not found in DB; both mean authz passed. 403 would fail.
    log(res.status !== 403, "owner GET own NIS", `status=${res.status}`);
  });

  await check("Teacher token on /api/users => not 401/403", async () => {
    const { res } = await req("/api/users", { headers: ah(teacher) });
    log(res.status !== 401 && res.status !== 403, "teacher GET /api/users", `status=${res.status}`);
  });
}

await check("Cron without auth => 401/500 fail-closed", async () => {
  const { res } = await req("/api/cron/auto-checkout");
  log([401,500].includes(res.status), "cron no auth", `status=${res.status}`);
});

await check("Cron wrong secret => 401/500 fail-closed", async () => {
  const { res } = await req("/api/cron/auto-checkout", { headers: { Authorization: "Bearer wrong" } });
  log([401,500].includes(res.status), "cron wrong secret", `status=${res.status}`);
});

const failed = results.filter(r => !r.ok);
console.log(`
${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
