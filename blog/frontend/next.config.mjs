/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  basePath: '/blog',
  // HTML 页面禁止缓存：避免重新部署后浏览器沿用旧 HTML + 旧 chunk，
  // 调用已不存在的接口路径（与财务平台 next.config.js 同一策略）。
  // 视频等 public 静态资源与带哈希的构建产物不受影响。
  async headers() {
    return [
      {
        source: '/((?!_next/static|_next/image|favicon.ico|videos).*)',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}

export default nextConfig
