import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { POSTS_DIR, listPosts, slugify } from '@/lib/content-store'

export const dynamic = 'force-dynamic'

// GET /api/posts            -> 文章列表（meta）
// POST /api/posts           -> 新建文章 {title, date, excerpt, tags, content}
export async function GET() {
  return NextResponse.json(listPosts())
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { title, date, excerpt, tags, content, slug: customSlug } = body

    if (!title || !content) {
      return NextResponse.json({ error: '标题和内容不能为空' }, { status: 400 })
    }

    // 文件名：优先用户指定（只允许英文数字下划线连字符），否则从标题推导
    let slug: string
    if (customSlug) {
      if (!/^[a-zA-Z0-9_-]+$/.test(customSlug)) {
        return NextResponse.json(
          { error: '文件名称只能包含英文、数字、下划线和连字符' },
          { status: 400 }
        )
      }
      slug = customSlug
    } else {
      slug = slugify(title)
    }
    const filepath = path.join(POSTS_DIR, `${slug}.md`)
    if (fs.existsSync(filepath)) {
      return NextResponse.json({ error: `已存在同名文章：${slug}` }, { status: 409 })
    }

    const frontmatter = {
      title,
      date: date || new Date().toISOString().slice(0, 10),
      excerpt: excerpt || '',
      tags: Array.isArray(tags) ? tags : [],
    }
    const raw = matter.stringify(content || '', frontmatter)
    fs.mkdirSync(POSTS_DIR, { recursive: true })
    fs.writeFileSync(filepath, raw, 'utf-8')

    return NextResponse.json({ success: true, slug })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
