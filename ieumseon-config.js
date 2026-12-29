/*!
 * 이음선 (ieumseon) — 프론트엔드 연결 설정 (공개 값만)
 * ---------------------------------------------------------------
 * · SUPABASE_URL      : Supabase 프로젝트 주소
 * · SUPABASE_ANON_KEY : anon(공개용) 키 — RLS 로 보호됨 (공개돼도 되는 값)
 * · WORKER_BASE_URL   : Cloudflare Worker 주소 (ieumseon-api)
 * ※ 서비스 롤 키 · 관리자 토큰 · 통신사 API 키는 절대 여기 넣지 않아요! (Worker Secret 전용)
 */
window.IEUMSEON_CONFIG = {
  SUPABASE_URL: 'https://larexxecutinvawftnmp.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhcmV4eGVjdXRpbnZhd2Z0bm1wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NzMyMzEsImV4cCI6MjExNDA0OTIzMX0.DDxeIj5uKJzmpfacVqccX1HOb6qbYIC4t5tt9mGDQkQ',
  WORKER_BASE_URL: 'https://ieumseon-api.ieumseon.workers.dev'
};
