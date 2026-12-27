#!/usr/bin/env node
/**
 * 统一网关：一个端口同时对外提供
 *   /        -> financial-dashboard 前端 (127.0.0.1:3000)
 *   /blog    -> 博客前端            (127.0.0.1:3001)
 *
 * 手机 / 其他电脑只需要记一个地址，也方便做公网隧道（只暴露一个端口）。
 * 用法: node gateway.js [port]   默认 8080
 */
const http = require('http')
const net = require('net')

const PORT = Number(process.argv[2] || process.env.GATEWAY_PORT || 8080)

const ROUTES = [
  { prefix: '/blog', port: 3001 }, // blog (Next.js basePath=/blog)
  { prefix: '/', port: 3000 },     // financial dashboard
]

function pickPort (url) {
  const path = (url || '/').split('?')[0]
  for (const r of ROUTES) {
    if (r.prefix === '/' || path === r.prefix || path.startsWith(r.prefix + '/')) {
      return r.port
    }
  }
  return 3000
}

const server = http.createServer((req, res) => {
  const port = pickPort(req.url)

  const proxyReq = http.request(
    {
      host: '127.0.0.1',
      port,
      method: req.method,
      path: req.url,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${port}`,
        'x-forwarded-host': req.headers.host || '',
        'x-forwarded-proto': 'http',
      },
    },
    (proxyRes) => {
      const headers = { ...proxyRes.headers }
      // HTML 一律禁止缓存：Next.js 对静态预渲染页面强制下发
      // s-maxage=31536000（自定义 headers 会被覆盖），重新部署后浏览器
      // 沿用旧 HTML + 旧 chunk 会调用已不存在的 API，导致交互失效。
      // 带内容哈希的静态资源（JS/CSS/图片）不受影响，保持长缓存。
      if (String(headers['content-type'] || '').includes('text/html')) {
        headers['cache-control'] = 'no-store'
      }
      res.writeHead(proxyRes.statusCode || 502, headers)
      proxyRes.pipe(res)
    }
  )

  proxyReq.on('error', (err) => {
    if (res.headersSent) return res.destroy()
    res.writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(
      `<h1>502 Bad Gateway</h1><p>无法连接上游服务 127.0.0.1:${port}</p><pre>${err.message}</pre>`
    )
  })

  req.pipe(proxyReq)
})

// WebSocket / Next.js HMR 升级
server.on('upgrade', (req, socket, head) => {
  const port = pickPort(req.url)
  const upstream = net.connect(port, '127.0.0.1', () => {
    const headers = Object.entries(req.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n')
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers}\r\n\r\n`)
    if (head && head.length) upstream.write(head)
    upstream.pipe(socket)
    socket.pipe(upstream)
  })
  upstream.on('error', () => socket.destroy())
  socket.on('error', () => upstream.destroy())
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[gateway] http://0.0.0.0:${PORT}`)
  console.log('  /      -> 127.0.0.1:3000  (financial dashboard)')
  console.log('  /blog  -> 127.0.0.1:3001  (blog)')
})
