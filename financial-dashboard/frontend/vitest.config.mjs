import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

/**
 * 前端测试配置。
 *
 * - environment 统一用 jsdom：纯函数在 jsdom 下行为与 node 一致，
 *   分环境反而会让「某个测试只在特定环境跑得过」这种问题藏起来。
 * - esbuild.jsx = automatic 让 .tsx 测试无需 import React（React 17+ 语义），
 *   与 Next.js 13 的编译方式一致，避免测试与生产构建行为分叉。
 * - 别名 @ 与 tsconfig 的 paths 保持一致，组件里可以直接用同一套导入路径。
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    // 组件测试里常有多个 act 批次，默认 5s 在某些 CI 上偏紧
    testTimeout: 10000,
  },
})
