import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/* base·출력 폴더 — GitHub Pages 주소 아래에 놓는다.
 *  · 본진 careon : https://mensa1905.github.io/careon/  → base '/careon/', docs/
 *  · 간략판 careon-lite : https://mensa1905.github.io/careon-lite/ → base '/careon-lite/', docs/
 *
 * 두 저장소가 이 파일 하나를 그대로 쓴다. 차이는 빌드 모드(.env.lite)에만 있다:
 *     npm run build -- --mode lite     ← 간략판 (VITE_APP_MODE=lite, VITE_BASE_PATH=/careon-lite/)
 *     npm run build                    ← 본진 (기본값 그대로 '/careon/', docs/)
 * 환경변수가 없으면 본진 케어온의 예전 동작과 똑같이 빌드된다.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  /* 명령줄·환경변수(VITE_BASE_PATH=…)가 .env 파일보다 우선 */
  const pick = (key: string) => process.env[key] ?? env[key]
  return {
    plugins: [react()],
    base: pick('VITE_BASE_PATH') || '/careon/',
    build: {
      outDir: pick('VITE_OUT_DIR') || 'docs',
      emptyOutDir: true,
      chunkSizeWarningLimit: 1200,
    },
  }
})
