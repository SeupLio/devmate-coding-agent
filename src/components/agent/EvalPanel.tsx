'use client'

import { useState } from 'react'
import { Check, Loader2, Play, X } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { EvalReportUI, EvalSSEEvent, EvalTaskResultUI } from './types'

interface EvalProgressState {
  running: boolean
  currentTask: string | null
  plannedTotal: number
  doneTasks: EvalTaskResultUI[]
  report: EvalReportUI | null
  error: string | null
}

const SCOPES: { id: 'default' | 'holdout' | 'hard' | 'all'; label: string }[] = [
  { id: 'default', label: '常规' },
  { id: 'holdout', label: 'Holdout' },
  { id: 'hard', label: '难任务' },
  { id: 'all', label: '全量' },
]

export function EvalPanel() {
  const [scope, setScope] = useState<'default' | 'holdout' | 'hard' | 'all'>('default')
  const [state, setState] = useState<EvalProgressState>({
    running: false,
    currentTask: null,
    plannedTotal: 0,
    doneTasks: [],
    report: null,
    error: null,
  })

  const runEval = async () => {
    setState({ running: true, currentTask: null, plannedTotal: 0, doneTasks: [], report: null, error: null })
    try {
      const res = await fetch('/api/eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ only: scope }),
      })
      const reader = res.body?.getReader()
      if (!reader) throw new Error('无法建立流式连接')
      const decoder = new TextDecoder()
      let buf = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const parts = buf.split('\n\n')
        buf = parts.pop() ?? ''
        for (const part of parts) {
          const line = part.trim()
          if (!line.startsWith('data:')) continue
          try {
            const ev = JSON.parse(line.slice(5).trim()) as EvalSSEEvent
            if (ev.type === 'run_start') {
              setState((s) => ({ ...s, plannedTotal: ev.total }))
            } else if (ev.type === 'task_start') {
              setState((s) => ({ ...s, currentTask: ev.name ?? '' }))
            } else if (ev.type === 'task_done') {
              setState((s) => ({
                ...s,
                doneTasks: [...s.doneTasks, ev.result],
                currentTask: null,
              }))
            } else if (ev.type === 'run_done') {
              setState((s) => ({ ...s, report: ev.report, running: false }))
            } else if (ev.type === 'error') {
              setState((s) => ({ ...s, error: ev.message, running: false }))
            }
          } catch {
            /* ignore partial chunk */
          }
        }
      }
    } catch (e) {
      setState((s) => ({ ...s, running: false, error: e instanceof Error ? e.message : String(e) }))
    }
  }

  const total = state.plannedTotal || state.report?.total || 1
  const progress = state.running
    ? Math.min(99, Math.round((state.doneTasks.length / total) * 100))
    : state.report
      ? 100
      : 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="inline-flex rounded-md border bg-muted/50 p-0.5">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              onClick={() => setScope(s.id)}
              disabled={state.running}
              className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                scope === s.id
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <button
          onClick={runEval}
          disabled={state.running}
          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
        >
          {state.running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
          {state.running ? '运行中' : '运行评测'}
        </button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3">
          {state.running && (
            <div className="space-y-1.5 rounded-lg border bg-card p-2.5">
              <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                <span className="truncate text-foreground">{state.currentTask ?? '准备独立沙箱…'}</span>
                <span className="text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-1" />
            </div>
          )}

          {state.error && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-400">
              {state.error}
            </div>
          )}

          {state.report && (
            <div className="rounded-lg border bg-card p-3">
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <div>
                  <span className="block text-[10px] text-muted-foreground">PASS RATE</span>
                  <span
                    className={`text-xl font-semibold ${
                      state.report.passed === state.report.total ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {state.report.passRate}
                  </span>
                </div>
                <div className="text-right text-[11px] text-muted-foreground">
                  <div>
                    {state.report.passed} / {state.report.total} passed
                  </div>
                  <div>{(state.report.durationMs / 1000).toFixed(1)}s elapsed</div>
                </div>
              </div>
              {state.report.failureSummary && state.report.failureSummary.byMode.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1 border-t pt-2">
                  {state.report.failureSummary.byMode.map((m) => (
                    <span
                      key={m.mode}
                      className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-400"
                    >
                      {m.label} × {m.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {state.doneTasks.length === 0 && !state.running && !state.report && (
            <div className="rounded-lg border border-dashed bg-card/40 p-5 text-center text-[11px] leading-relaxed text-muted-foreground">
              每个任务在独立沙箱启动，校验最终文件内容与单元测试输出；失败自动归因到具体退化模式。
            </div>
          )}

          <div className="space-y-2">
            {state.doneTasks.map((t) => (
              <TaskResultCard key={t.taskId} task={t} />
            ))}
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

function TaskResultCard({ task }: { task: EvalTaskResultUI }) {
  return (
    <div className="rounded-lg border bg-card p-2.5">
      <div className="mb-1.5 flex items-center gap-2">
        {task.passed ? (
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <Check className="h-2.5 w-2.5" />
          </span>
        ) : (
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
            <X className="h-2.5 w-2.5" />
          </span>
        )}
        <span className="truncate text-xs font-medium">{task.name}</span>
        {task.stats && (
          <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
            {task.stats.steps}s · {task.stats.toolCalls}t
          </span>
        )}
      </div>
      <ul className="space-y-1 border-t pt-1.5">
        {task.assertionResults.map((a, i) => (
          <li key={i} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className={a.passed ? 'text-emerald-500' : 'text-rose-500'}>{a.passed ? '✓' : '✗'}</span>
            <span className="truncate">{a.name}</span>
          </li>
        ))}
      </ul>
      {!task.passed && task.diagnosis && (
        <p className="mt-2 rounded border border-amber-500/25 bg-amber-500/10 p-1.5 text-[10px] text-amber-400">
          归因：{task.diagnosis.label}
          {task.diagnosis.evidence.length > 0 && `（${task.diagnosis.evidence[0]}）`}
        </p>
      )}
    </div>
  )
}
