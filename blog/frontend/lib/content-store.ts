import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

// 博客内容目录：/../content（blog/frontend -> blog/content）
export const CONTENT_DIR = path.resolve(process.cwd(), '..', 'content')
export const POSTS_DIR = path.join(CONTENT_DIR, 'posts')
export const IMAGES_DIR = path.join(CONTENT_DIR, 'images')

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/[^\w一-龥-]/g, '') // 保留字母数字中文和连字符
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || `post-${Date.now()}`
  )
}

function stringifyDate(d: unknown): string {
  if (!d) return ''
  if (typeof d === 'string') return d.split('T')[0]
  if (d instanceof Date) return d.toISOString().split('T')[0]
  return String(d).split('T')[0]
}

export function listPosts() {
  if (!fs.existsSync(POSTS_DIR)) return []
  const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'))
  const posts = files.map((filename) => {
    const slug = filename.replace(/\.md$/, '')
    const raw = fs.readFileSync(path.join(POSTS_DIR, filename), 'utf-8')
    const { data } = matter(raw)
    return {
      slug,
      title: String(data.title || slug),
      date: stringifyDate(data.date),
      excerpt: String(data.excerpt || ''),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    }
  })
  return posts.sort((a, b) => (a.date < b.date ? -1 : 1))
}

export function readPost(slug: string) {
  // 中文 slug 从 URL 过来是编码形式，统一解码
  let decoded = slug
  try {
    decoded = decodeURIComponent(slug)
  } catch {
    // 已是明文，原样使用
  }
  // 防目录穿越（解码后校验）
  if (!/^[a-zA-Z0-9一-龥_-]+$/.test(decoded)) return null
  const filepath = path.join(POSTS_DIR, `${decoded}.md`)
  if (!fs.existsSync(filepath)) return null
  const raw = fs.readFileSync(filepath, 'utf-8')
  const { data, content } = matter(raw)
  return {
    slug: decoded,
    title: String(data.title || decoded),
    date: stringifyDate(data.date),
    excerpt: String(data.excerpt || ''),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    content,
  }
}
