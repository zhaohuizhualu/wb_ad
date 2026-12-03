'use client'

import { useEffect, useState, useCallback } from 'react'

/**
 * 图片点击放大查看（lightbox）。
 * 挂在文章容器上，代理所有 <img> 的点击；ESC / 点击遮罩关闭，
 * 放大态支持横向滚动看宽图。
 */
export default function Lightbox({ children }: { children: React.ReactNode }) {
  const [src, setSrc] = useState<string | null>(null)

  const close = useCallback(() => setSrc(null), [])

  useEffect(() => {
    if (!src) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    // 锁定背景滚动
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [src, close])

  return (
    <div
      onClick={(e) => {
        const target = e.target as HTMLElement
        if (target.tagName === 'IMG') {
          setSrc((target as HTMLImageElement).src)
        }
      }}
    >
      {children}
      {src && (
        <div
          onClick={close}
          className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/85 p-4"
        >
          <div className="max-h-full max-w-full overflow-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="放大查看"
              onClick={(e) => e.stopPropagation()}
              className="max-w-none cursor-default"
              style={{ width: src.endsWith('.svg') ? 'min(1600px, 90vw)' : 'auto', maxHeight: '92vh' }}
            />
          </div>
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-4 py-1.5 text-sm text-white/90 backdrop-blur">
            点击空白处或按 ESC 关闭 · 大图可横向滚动
          </div>
        </div>
      )}
    </div>
  )
}
