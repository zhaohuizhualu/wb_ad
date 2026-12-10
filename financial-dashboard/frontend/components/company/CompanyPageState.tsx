import Link from 'next/link'

/**
 * 公司详情页的整屏状态占位。
 *
 * 拆出来的直接原因：原页面有四个早退分支，每个都重复一遍「返回首页」链接
 * 与 max-w-7xl 容器。重复本身不是问题，问题是改一处忘一处——
 * 曾经出现「错误页有返回链接、空数据页没有」的不一致。
 */

function BackLink() {
  return (
    <div className="mb-6">
      <Link href="/" className="text-blue-600 hover:underline">
        ← 返回首页
      </Link>
    </div>
  )
}

/** 首屏加载：整屏居中，不显示返回链接（此时还不知道公司是否存在）。 */
export function LoadingState() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"></div>
        <p className="text-gray-600">页面加载中...</p>
      </div>
    </div>
  )
}

/** 无数据自动拉取中：界面上要说明正在拉哪家公司，否则用户会以为卡住。 */
export function AutoFetchingState({
  companyName,
  code,
}: {
  companyName?: string
  code: string
}) {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <BackLink />
        <div className="flex flex-col items-center justify-center rounded-lg bg-white p-16 shadow">
          <div className="mx-auto mb-6 h-16 w-16 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"></div>
          <h2 className="text-xl font-semibold text-gray-900">数据加载中</h2>
          <p className="mt-2 text-gray-500">
            正在从东方财富拉取 {companyName || code} 的财务数据，请稍候...
          </p>
        </div>
      </div>
    </main>
  )
}

export function ErrorState({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <BackLink />
        <div className="rounded-lg bg-white p-10 text-center text-red-500 shadow">
          {message}
        </div>
      </div>
    </main>
  )
}

export function NotFoundState({ code }: { code: string }) {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <BackLink />
        <div className="rounded-lg bg-white p-10 text-center text-gray-500 shadow">
          未找到公司 {code}
        </div>
      </div>
    </main>
  )
}

/** 公司存在但没有年度数据：唯一能自救的入口是刷新按钮，必须给出。 */
export function EmptyMetricsState({
  companyName,
  refreshing,
  onRefresh,
}: {
  companyName: string
  refreshing: boolean
  onRefresh: () => void
}) {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <BackLink />
        <div className="flex flex-col items-center justify-center rounded-lg bg-white p-16 shadow">
          <p className="text-gray-600">{companyName} 暂无财务数据</p>
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="mt-4 rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {refreshing ? '正在刷新...' : '刷新数据'}
          </button>
        </div>
      </div>
    </main>
  )
}
