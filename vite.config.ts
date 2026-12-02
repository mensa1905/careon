import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base: '/careon/' — GitHub Pages 프로젝트 주소(https://mensa1905.github.io/careon/) 아래에 놓는다.
// 빌드는 docs/ 로 나가고, careon 저장소의 main/docs 를 Pages 소스로 쓴다.
export default defineConfig({
  plugins: [react()],
  base: '/careon/',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
})
