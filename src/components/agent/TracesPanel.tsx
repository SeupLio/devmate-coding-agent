'use client'

import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowLeft, CheckCircle2, Clock, Coins, Cpu, RefreshCw, XCircle } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'

interface TraceIndexItem {
  traceId: string
  task: string
  model: string
  startedAt: number
  durationMs: number
  costCny: number
  priceKnown: boolean
  totalTokens: number
  finished: boolean
  steps: number
  toolCalls: number
  bottleneck: string
}

interface TraceSummary {
  count: number
  successRate: number
  latencyMs: { p50: number; p95: number; max: number }
  tokens: {
    prompt: number
    completion: number
    total: number
    cached: number
    reasoning: number
    cacheHitRate: number
  }
  costCny: number
  unknownPriceCount: number
  avgSteps: number
  avgToolCalls: number
  timeByKind: Record<string, number>
  toolFailure: Record<string, { calls: number; errors: number; rate: number }>
  slowestSpans: { name: string; kind: string; durationMs: number }[]
}

interface SpanItem {
  id: string
  name: string
  kind: 'llm' | 'tool' | 'plan'
  startMs: number
  endMs: number
  durationMs: number
  status: 'ok' | 'error'
  attrs: Record<string, unknown>
}

interface TraceDetail {
  traceId: string
  task: string
  model: string
  startedAt: number
  endedAt: number
  durationMs: number
  spans: SpanItem[]
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
    cachedTokens: number
    reasoningTokens: number
    source: string
  }
  costCny: number
  priceKnown: boolean
  outcome: { finished: boolean; steps: number; toolCalls: number; error?: string }
  timeByKind: Record<string, number>
}

const KIND_STYLE: Record<string, { bar: string; text: string; label: string }> = {
  plan: { bar: 'bg-violet-500/80', text: 'text-violet-400', label: 'PLAN' },
  llm: { bar: 'bg-blue-500/85', text: 'text-blue-400', label: 'LLM' },
  tool: { bar: 'bg-amber-500/85', text: 'text-amber-400', label: 'TOOL' },
}

function fmtMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function TracesPanel({ refreshKey }: { refreshKey: number }) {
  const [summary, setSummary] = useState<TraceSummary | null>(null)
  const [items, setItems] = useState<TraceIndexItem[]>([])
  const [selected, setSelected] = useState<TraceDetail | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [sRes, lRes] = await Promise.all([
        fetch('/api/traces?summary=1&limit=50'),
        fetch('/api/traces?limit=30'),
      ])
      if (sRes.ok) setSummary(await sRes.json())
      if (lRes.ok) {
        const d = await lRes.json()
        setItems(d.traces ?? [])
      }
    } catch {
      /* ignore transient fetch failure */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const openDetail = async (id: string) => {
    const r = await fetch(`/api/traces?id=${encodeURIComponent(id)}`)
    if (r.ok) setSelected(await r.json())
  }

  if (selected) {
    const minStart = selected.spans.length ? Math.min(...selected.spans.map((s) => s.startMs)) : selected.startedAt
    const maxEnd = selected.spans.length
      ? Math.max(...selected.spans.map((s) => s.endMs))
      : selected.startedAt + Math.max(1, selected.durationMs)
    const spanWindow = Math.max(1, maxEnd - minStart)

    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <button
            onClick={() => setSelected(null)}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-3 w-3" /> 返回列表
          </button>
          <span className="ml-auto font-mono text-[10px] text-muted-foreground tabular-nums">
            {selected.traceId.slice(0, 12)}
          </span>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-3 p-3">
            <div className="rounded-lg border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium leading-snug">{selected.task || '(无任务描述)'}</p>
                {selected.outcome.finished ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-500">
                    <CheckCircle2 className="h-3 w-3" /> OK
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-500">
                    <XCircle className="h-3 w-3" /> ERR
                  </span>
                )}
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 border-t pt-2.5 font-mono text-[10px] tabular-nums">
                <div>
                  <span className="block text-muted-foreground">总耗时</span>
                  <span className="font-semibold text-foreground">{fmtMs(selected.durationMs)}</span>
                </div>
                <div>
                  <span className="block text-muted-foreground">Tokens</span>
                  <span className="font-semibold text-foreground">{fmtTokens(selected.usage.totalTokens)}</span>
                </div>
                <div>
                  <span className="block text-muted-foreground">缓存命中</span>
                  <span className="font-semibold text-blue-400">
                    {selected.usage.promptTokens > 0
                      ? `${Math.round((selected.usage.cachedTokens / selected.usage.promptTokens) * 100)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Span Waterfall ({selected.spans.length})
                </span>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  0ms — {fmtMs(spanWindow)}
                </span>
              </div>

              <div className="divide-y divide-border/60 rounded-lg border bg-card">
                {selected.spans.map((s) => {
                  const leftPct = Math.max(0, Math.min(96, ((s.startMs - minStart) / spanWindow) * 100))
                  const widthPct = Math.max(2, Math.min(100 - leftPct, (s.durationMs / spanWindow) * 100))
                  const st = KIND_STYLE[s.kind] ?? KIND_STYLE.tool
                  return (
                    <div key={s.id} className="space-y-1 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className={`font-mono text-[9px] font-semibold ${st.text}`}>{st.label}</span>
                          <span className="truncate font-mono text-[11px] text-foreground">{s.name}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                          {fmtMs(s.durationMs)}
                        </span>
                      </div>
                      <div className="relative h-2 w-full overflow-hidden rounded-sm bg-muted/70">
                        <div
                          className={`absolute top-0 bottom-0 rounded-sm ${s.status === 'error' ? 'bg-rose-500' : st.bar}`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </ScrollArea>
      </div>
    )
  }

  const toolFails = Object.entries(summary?.toolFailure ?? {})
    .sort((a, b) => b[1].calls - a[1].calls)
    .slice(0, 6)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <Activity className="h-3.5 w-3.5 text-blue-500" />
          运行时轨迹与遥测
        </span>
        <button
          onClick={load}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title="刷新轨迹"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3">
          {/* 4-cell compact KPI strip */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border bg-card px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <CheckCircle2 className="h-3 w-3 text-emerald-500" /> 完成率
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-base font-semibold">
                  {summary && summary.count > 0 ? `${Math.round(summary.successRate * 100)}%` : '—'}
                </span>
                <span className="text-[10px] text-muted-foreground">{summary?.count ?? 0} runs</span>
              </div>
            </div>

            <div className="rounded-lg border bg-card px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3 text-blue-500" /> P95 延迟
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-base font-semibold">
                  {summary && summary.count > 0 ? fmtMs(summary.latencyMs.p95) : '—'}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  P50 {summary && summary.count > 0 ? fmtMs(summary.latencyMs.p50) : '—'}
                </span>
              </div>
            </div>

            <div className="rounded-lg border bg-card px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Cpu className="h-3 w-3 text-violet-500" /> 缓存命中
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-base font-semibold">
                  {summary && summary.tokens.prompt > 0
                    ? `${Math.round(summary.tokens.cacheHitRate * 100)}%`
                    : '—'}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {fmtTokens(summary?.tokens.total ?? 0)} tok
                </span>
              </div>
            </div>

            <div className="rounded-lg border bg-card px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Coins className="h-3 w-3 text-amber-500" /> 估算成本
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-base font-semibold">
                  {summary && summary.count > 0 ? `¥${summary.costCny.toFixed(3)}` : '—'}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  均 {summary ? summary.avgToolCalls.toFixed(1) : '0'} 工具
                </span>
              </div>
            </div>
          </div>

          {/* Tool health bars */}
          {toolFails.length > 0 && (
            <div className="rounded-lg border bg-card p-2.5">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                高频工具健康度
              </p>
              <div className="space-y-1.5">
                {toolFails.map(([name, st]) => (
                  <div key={name} className="flex items-center gap-2 font-mono text-[10px] tabular-nums">
                    <span className="w-24 truncate text-foreground">{name}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${st.errors > 0 ? 'bg-amber-500' : 'bg-emerald-500/80'}`}
                        style={{ width: `${Math.max(8, 100 - st.rate * 100)}%` }}
                      />
                    </div>
                    <span className="w-14 text-right text-muted-foreground">
                      {st.calls - st.errors}/{st.calls}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent traces list */}
          <div className="space-y-1.5">
            <p className="px-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              近期运行轨迹 ({items.length})
            </p>
            {items.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-card/50 px-3 py-6 text-center text-[11px] text-muted-foreground">
                暂无落盘轨迹。执行一次编码任务后，此处自动记录 OTel 风格 Span 瀑布流与 Token 成本账本。
              </div>
            ) : (
              <div className="space-y-1">
                {items.map((t) => (
                  <button
                    key={t.traceId}
                    onClick={() => openDetail(t.traceId)}
                    className="group w-full rounded-lg border bg-card px-2.5 py-2 text-left transition-colors hover:border-blue-500/40 hover:bg-accent/50"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.finished ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      />
                      <span className="truncate text-xs font-medium text-foreground">
                        {t.task || t.traceId.slice(0, 12)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-muted-foreground tabular-nums">
                      <span>{fmtMs(t.durationMs)}</span>
                      <span>·</span>
                      <span>{t.toolCalls} tools</span>
                      <span>·</span>
                      <span>{fmtTokens(t.totalTokens)} tok</span>
                      <span className="ml-auto rounded bg-muted px-1 text-[9px] uppercase">{t.bottleneck}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}
