import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { IMAGES_DIR } from '@/lib/content-store'

export const dynamic = 'force-dynamic'

// GET /images/[filename] -> 兼容旧文章里的 /blog/images/xxx 引用路径
// 与 /api/images/[filename] 逻辑一致：动态读 content/images/，
// 解决「构建后新上传的图片 public/ 静态服务 404」的问题。
export async function GET(
  _req: NextRequest,
  { params }: { params: { filename: string } }
) {
  const filename = params.filename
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
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
