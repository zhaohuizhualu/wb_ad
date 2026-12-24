import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

// AI 每日资讯目录：blog/content/posts/ai-news/*.md
const AI_NEWS_DIR = path.resolve(process.cwd(), '..', 'content', 'posts', 'ai-news')

function stringifyDate(d: unknown): string {
  if (!d) return ''
  if (typeof d === 'string') return d.split('T')[0]
  if (d instanceof Date) return d.toISOString().split('T')[0]
  return String(d).split('T')[0]
}

export interface AiNewsMeta {
  slug: string
  title: string
  date: string
  excerpt?: string
  tags?: string[]
  video?: string
  video_duration?: number
}

export interface AiNews extends AiNewsMeta {
  content: string
}

// 按日期倒序（最新在前）
export function getAllAiNews(): AiNewsMeta[] {
  try {
    if (!fs.existsSync(AI_NEWS_DIR)) return []
    const files = fs.readdirSync(AI_NEWS_DIR).filter((f) => f.endsWith('.md'))
    const items = files.map((filename) => {
      const slug = filename.replace(/\.md$/, '')
      const raw = fs.readFileSync(path.join(AI_NEWS_DIR, filename), 'utf-8')
      const { data } = matter(raw)
      return {
        slug,
        title: String(data.title || slug),
        date: stringifyDate(data.date),
        excerpt: String(data.excerpt || ''),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      video: data.video ? String(data.video) : undefined,
      video_duration: typeof data.video_duration === 'number' ? data.video_duration : undefined,
      }
    })
    return items.sort((a, b) => (a.date < b.date ? 1 : -1))
  } catch {
    return []
  }
}

export function getAiNews(slug: string): AiNews | null {
  let decoded = slug
  try {
    decoded = decodeURIComponent(slug)
  } catch {
    // 已是明文
  }
  // 防目录穿越
  if (!/^[a-zA-Z0-9\u4e00-\u9fa5_-]+$/.test(decoded)) return null
  const filepath = path.join(AI_NEWS_DIR, `${decoded}.md`)
  try {
    if (!fs.existsSync(filepath)) return null
    const raw = fs.readFileSync(filepath, 'utf-8')
    const { data, content } = matter(raw)
    return {
      slug: decoded,
      title: String(data.title || decoded),
      date: stringifyDate(data.date),
      excerpt: String(data.excerpt || ''),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      video: data.video ? String(data.video) : undefined,
      video_duration: typeof data.video_duration === 'number' ? data.video_duration : undefined,
      content,
    }
  } catch {
    return null
  }
}
