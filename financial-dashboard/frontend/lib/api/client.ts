/**
 * HTTP 基座。
 *
 * 四个方法的错误信息格式刻意保持一致（`请求失败: {status} {path}`）——
 * 上层 hook 直接把它展示给用户，格式不统一会让同一类失败看起来像两种问题。
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || '/api'

export const request = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${path}`)
  }
  return (await response.json()) as T
}

export const postRequest = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${path}`)
  }
  return (await response.json()) as T
}

export const putRequest = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${path}`)
  }
  return (await response.json()) as T
}

export const deleteRequest = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${path}`)
  }
  return (await response.json()) as T
}
