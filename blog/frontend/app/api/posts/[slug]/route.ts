import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { POSTS_DIR, readPost } from '@/lib/content-store'

export const dynamic = 'force-dynamic'

// GET /api/posts/[slug]    -> 读取单篇文章（含正文）
// PUT /api/posts/[slug]    -> 保存文章（可改 slug，即重命名）
// DELETE /api/posts/[slug] -> 删除文章
export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  const post = readPost(params.slug)
  if (!post) return NextResponse.json({ error: '文章不存在' }, { status: 404 })
  return NextResponse.json(post)
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const old = readPost(params.slug)
    if (!old) return NextResponse.json({ error: '文章不存在' }, { status: 404 })

    const body = await req.json()
    const { title, date, excerpt, tags, content, newSlug } = body
    if (!title || !content) {
      return NextResponse.json({ error: '标题和内容不能为空' }, { status: 400 })
    }

    const targetSlug = newSlug || params.slug
    // 新指定的文件名只允许英文数字下划线连字符；未指定时沿用旧 slug（可能是历史中文文件名）
    if (newSlug && !/^[a-zA-Z0-9_-]+$/.test(newSlug)) {
      return NextResponse.json(
        { error: '文件名称只能包含英文、数字、下划线和连字符' },
        { status: 400 }
      )
    }

    const frontmatter = {
      title,
      date: date || old.date,
      excerpt: excerpt ?? old.excerpt,
      tags: Array.isArray(tags) ? tags : old.tags,
    }
    const raw = matter.stringify(content, frontmatter)

    // 写入（若改名：写新文件 + 删旧文件）
    const newPath = path.join(POSTS_DIR, `${targetSlug}.md`)
    fs.writeFileSync(newPath, raw, 'utf-8')
    if (targetSlug !== params.slug) {
      fs.unlinkSync(path.join(POSTS_DIR, `${params.slug}.md`))
    }
    return NextResponse.json({ success: true, slug: targetSlug })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    if (!readPost(params.slug)) {
      return NextResponse.json({ error: '文章不存在' }, { status: 404 })
    }
    fs.unlinkSync(path.join(POSTS_DIR, `${params.slug}.md`))
    return NextResponse.json({ success: true })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
