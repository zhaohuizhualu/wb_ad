'use client'

import { useRef, useState } from 'react'

export default function NotesCell({ notes }: { notes: string | null | undefined }) {
  const [expanded, setExpanded] = useState(false)
  const cellRef = useRef<HTMLDivElement>(null)
  if (!notes) return <span className="text-gray-400">-</span>

  return (
    <div className="relative" ref={cellRef}>
      <div
        className="cursor-pointer truncate text-gray-700 hover:text-blue-600"
        style={{ maxWidth: '120px' }}
        title="点击查看全部"
        onClick={() => setExpanded(!expanded)}
      >
        {notes}
      </div>
      {expanded && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setExpanded(false)} />
          <div
            className="absolute z-50 mt-1 max-w-sm rounded-md border border-gray-200 bg-white p-3 text-xs text-gray-700 shadow-lg"
            style={{ left: 0, top: '100%' }}
            onClick={() => setExpanded(false)}
          >
            {notes}
          </div>
        </>
      )}
    </div>
  )
}
