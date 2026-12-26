/** 金融资讯与博客摘要接口。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type { BlogPost, NewsItem, NewsRefreshResult, NewsSource, NewsStatus } from './types'

export const getNewsSources = async (): Promise<NewsSource[]> =>
  request('/news/sources')

export const addNewsSource = async (body: {
  name: string
  kind: string
  rss_url?: string | null
}): Promise<NewsSource> =>
  postRequest('/news/sources', body)

export const updateNewsSource = async (
  id: number,
  body: { enabled?: boolean; name?: string; kind?: string; rss_url?: string | null }
): Promise<NewsSource> =>
  putRequest(`/news/sources/${id}`, body)

export const deleteNewsSource = async (id: number): Promise<{ success: boolean }> =>
  deleteRequest(`/news/sources/${id}`)

export const getNewsItems = async (limit = 50): Promise<NewsItem[]> =>
  request(`/news/items?limit=${limit}`)

export const getNewsStatus = async (): Promise<NewsStatus> =>
  request('/news/status')

export const refreshNews = async (sourceId?: number): Promise<NewsRefreshResult> =>
  postRequest(sourceId != null ? `/news/refresh?source_id=${sourceId}` : '/news/refresh')

/** 资讯流：把来源名称/类型挂到条目上，并按来源过滤只保留启用来源。 */
export const joinNewsItems = (items: NewsItem[], sources: NewsSource[]): NewsItem[] => {
  const byId = new Map(sources.map((s) => [s.id, s]))
  return items
    .filter((item) => byId.has(item.source_id))
    .map((item) => {
      const source = byId.get(item.source_id)!
      return { ...item, source_name: source.name, source_kind: source.kind }
    })
}

export const getBlogPosts = async (limit = 3): Promise<BlogPost[]> =>
  request(`/blog-posts?limit=${limit}`)
