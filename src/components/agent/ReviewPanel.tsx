'use client'

import { useState } from 'react'
import { Loader2, ScanSearch, ShieldAlert, ShieldCheck } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'

type Severity = 'blocker' | 'major' | 'minor' | 'nit'

interface Finding {
  severity: Severity
  category: string
  file: string
  line?: number
  title: string
  detail: string
  suggestion?: string
  source: 'static' | 'llm'
}

interface ReviewResult {
  findings: Finding[]
  summary: string
  riskScore: number
  stats: { files: number; added: number; removed: number; changedFiles: string[] }
  usedLlm: boolean
  durationMs: number
}

const SEVERITY_STYLE: Record<Severity, { label: string; cls: string }> = {
  blocker: { label: 'BLOCKER', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' },
  major: { label: 'MAJOR', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  minor: { label: 'MINOR', cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
  nit: { label: 'NIT', cls: 'bg-muted text-muted-foreground border-border' },
}

export function ReviewPanel({ sessionId }: { sessionId: string | null }) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ReviewResult | null>(null)
  const [error, setError] = useState('')

  const run = async () => {
    if (!sessionId) return
    setLoading(true)
    setError('')
    try {
      const r = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error ?? '评审失败')
      setResult(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Diff Code Review
        </span>
        <button
          onClick={run}
          disabled={!sessionId || loading}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanSearch className="h-3 w-3" />}
          {loading ? '扫描中…' : '评审当前改动'}
        </button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3">
          {!sessionId && (
            <div className="rounded-lg border border-dashed bg-card/40 p-5 text-center text-[11px] text-muted-foreground">
              请先创建或打开一个会话，随后可对工作区未提交的 Git Diff 运行静态规则 + 语义评审。
            </div>
          )}

          {error && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-400">
              {error}
            </div>
          )}

          {result && (
            <>
              <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
                <RiskRing score={result.riskScore} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    {result.riskScore >= 50 ? (
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                    <span className="text-xs font-semibold">
                      {result.findings.length} 项评审发现
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground tabular-nums">
                      {(result.durationMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">{result.summary}</p>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground tabular-nums">
                    <span>{result.stats.files} files</span>
                    <span className="text-emerald-500">+{result.stats.added}</span>
                    <span className="text-rose-500">-{result.stats.removed}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[9px]">
                      {result.usedLlm ? 'Static + LLM' : 'Static Only'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {result.findings.map((f, i) => {
                  const st = SEVERITY_STYLE[f.severity]
                  return (
                    <div key={i} className="rounded-lg border bg-card p-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{f.category}</span>
                        <span className="font-mono text-[10px] text-foreground/80">
                          {f.file}
                          {f.line ? `:${f.line}` : ''}
                        </span>
                        <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                          {f.source === 'static' ? 'RULE' : 'LLM'}
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium text-foreground">{f.title}</p>
                      {f.detail && (
                        <p className="mt-1 whitespace-pre-wrap text-[10.5px] leading-relaxed text-muted-foreground">
                          {f.detail}
                        </p>
                      )}
                      {f.suggestion && (
                        <div className="mt-1.5 rounded border border-emerald-500/20 bg-emerald-500/5 px-2 py-1 text-[10.5px] text-emerald-400">
                          建议：{f.suggestion}
                        </div>
                      )}
                    </div>
                  )
                })}

                {!result.findings.length && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-center text-xs text-emerald-400">
                    未发现阻塞或重要风险，改动符合合并标准。
                  </div>
                )}
              </div>
            </>
          )}

          {sessionId && !result && !loading && (
            <div className="rounded-lg border border-dashed bg-card/40 p-5 text-center text-[11px] leading-relaxed text-muted-foreground">
              直接调用 <code className="font-mono text-foreground">/api/review</code> 独立执行，不经过 Agent 规划循环，秒级输出静态安全扫描与语义风险评分。
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function RiskRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score))
  const r = 18
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamped / 100)
  const color = clamped >= 60 ? '#f43f5e' : clamped >= 30 ? '#f59e0b' : '#10b981'

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3.5" className="text-muted" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute font-mono text-xs font-semibold tabular-nums">{clamped}</span>
    </div>
  )
}
