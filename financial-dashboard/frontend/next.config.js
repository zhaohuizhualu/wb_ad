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
}

module.exports = nextConfig
