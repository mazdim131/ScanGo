-- 003_enable_rls.sql (MANUAL - DO NOT auto-run)
-- Tujuan: aktifkan RLS dan cabut akses anon/authenticated pada tabel sensitif.
-- Akses aplikasi tetap lewat service_role di backend.

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users FROM anon, authenticated;
REVOKE ALL ON TABLE public.attendances FROM anon, authenticated;

-- Tidak ada policy untuk anon/authenticated.
-- service_role bypasses RLS (default Supabase) sehingga backend tetap berfungsi.
