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

/* 이음선 기본 목소리 — 먼저 KAT Cloud(070-5277-6558)가 쓰던 '차분한 여성'(Google Chirp 3 HD) 계열로 맞춘다.
 * · koreaaitel 은 Google Chirp 3 HD 를 파이프라인(outputMode=pipeline · tts.provider=google · model=chirp_3)에서만 쓴다.
 * · KAT 콘솔은 개별 Google 음성 ID 대신 LOW_FEMALE 라벨만 보여 줬고, Chirp 3 HD 쪽 대응은 ko-KR-Chirp3-HD-Gacrux(성숙·차분한 여성)로 잡았다(실통화 검증 전 후보). */
window.IEUMSEON_VOICE_DEFAULT = {
  key: 'kat-calm-female',
  label: '차분한 여성',
  engine: 'Google Chirp 3 HD',
  katCode: 'LOW_FEMALE',
  koreaaitel: {
    outputMode: 'pipeline',
    tts: { provider: 'google', model: 'chirp_3', voice: 'ko-KR-Chirp3-HD-Gacrux' }
  }
};
