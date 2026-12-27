/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 把 /api/* 反向代理到本机 FastAPI 后端。
  // 这样浏览器端始终走同源相对路径，手机 / 其他电脑通过内网 IP 或公网隧道访问时也能正常取数，
  // 不再依赖 http://localhost:8000（在别的设备上 localhost 指向设备自己）。
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://127.0.0.1:8000/api/:path*',
      },
    ]
  },
  // HTML 页面禁止缓存：Next 对静态预渲染页面默认下发 s-maxage=31536000，
  // 重新部署后浏览器可能继续使用旧 HTML + 旧 chunk，调用已不存在的 API
  // 路径导致交互失效（资讯页「添加监控来源」故障的根因）。
  // 带内容哈希的静态资源保持 immutable 长缓存，不受影响。
  async headers() {
    return [
      {
        source: '/((?!_next/static|_next/image|favicon.ico|logos|backgrounds).*)',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}

module.exports = nextConfig
