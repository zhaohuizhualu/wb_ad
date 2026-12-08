import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { IMAGES_DIR } from '@/lib/content-store'

export const dynamic = 'force-dynamic'

// GET /api/images/[filename] -> 返回 content/images/ 下的图片
// 上传的图片在构建之后落盘，public/ 静态服务读不到（next start 只服务
// 构建时已存在的文件），所以动态路由直接从磁盘读。
export async function GET(
  _req: NextRequest,
  { params }: { params: { filename: string } }
) {
  const filename = params.filename
  // 防目录穿越：文件名只允许字母数字下划线连字符点和常见图片后缀
  if (!/^[a-zA-Z0-9一-龥_\-.]+\.(png|jpe?g|gif|webp|svg)$/i.test(filename)) {
    return NextResponse.json({ error: '非法文件名' }, { status: 400 })
  }
  const filepath = path.join(IMAGES_DIR, filename)
  if (!fs.existsSync(filepath)) {
    return NextResponse.json({ error: '图片不存在' }, { status: 404 })
  }

  const ext = filename.split('.').pop()?.toLowerCase()
  const mime =
    ext === 'png' ? 'image/png'
    : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
    : ext === 'gif' ? 'image/gif'
    : ext === 'webp' ? 'image/webp'
    : 'image/svg+xml'

  const data = fs.readFileSync(filepath)
  return new NextResponse(data, {
    headers: {
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=86400', // 图片内容不变，缓存 1 天
    },
  })
}
