import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { IMAGES_DIR } from '@/lib/content-store'

export const dynamic = 'force-dynamic'

// POST /api/upload-image  (multipart/form-data, field: file)
// -> { url: '/blog/images/xxx.png' }
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) {
      return NextResponse.json({ error: '缺少文件' }, { status: 400 })
    }

    // 类型与大小限制
    const allowed = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml']
    if (!allowed.includes(file.type)) {
      return NextResponse.json({ error: `不支持的图片类型：${file.type}` }, { status: 400 })
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: '图片不能超过 10MB' }, { status: 400 })
    }

    // 文件名：原名（清理）+ 时间戳防覆盖
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '')
    const base = file.name
      .replace(/\.[^.]*$/, '')
      .replace(/[\s/\\]+/g, '-')
      .replace(/[^\w一-龥-]/g, '')
      .slice(0, 50) || 'image'
    const filename = `${base}-${Date.now()}.${ext}`

    fs.mkdirSync(IMAGES_DIR, { recursive: true })
    const buffer = Buffer.from(await file.arrayBuffer())
    fs.writeFileSync(path.join(IMAGES_DIR, filename), buffer)

    // Next.js 经 basePath=/blog 部署，静态目录 public/images -> /blog/images/...
    return NextResponse.json({ url: `/blog/images/${filename}` })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
