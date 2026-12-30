'use client'

import { AlertTriangle, Loader2 } from 'lucide-react'
import type { HealthInfo } from './types'

export function HealthPill({ health }: { health: HealthInfo | null }) {
  if (!health) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        probe
      </span>
    )
  }

  const configured = health.llm.configured
  const dbOk = health.db
  const healthy = configured && dbOk

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 font-mono text-[10px] text-foreground/90"
      title={
        configured
          ? `provider: ${health.llm.provider} · model: ${health.llm.model}${dbOk ? '' : ' · DB offline'}`
          : '未配置 LLM 凭证：请设置 OPENAI_API_KEY 或点击演示回放'
      }
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          healthy ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]' : 'bg-amber-500'
        }`}
      />
      <span className="max-w-[120px] truncate">{configured ? health.llm.model : 'Demo / No Key'}</span>
      {health.mcp.servers > 0 && (
        <span className="hidden text-muted-foreground sm:inline">· MCP {health.mcp.servers}</span>
      )}
    </span>
  )
}

export function HealthBanner({
  health,
  onRunDemo,
}: {
  health: HealthInfo | null
  onRunDemo?: () => void
}) {
  if (!health || health.llm.configured) return null
  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-amber-500/8 px-4 py-1.5 text-[11px] text-amber-500 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span>
        当前实例未配置 <code className="rounded bg-amber-500/15 px-1 font-mono text-[10.5px]">OPENAI_API_KEY</code>
        （支持 OpenAI / DeepSeek / GLM 兼容接口）
      </span>
      {onRunDemo && (
        <button
          onClick={onRunDemo}
          className="ml-auto rounded border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium transition-colors hover:bg-amber-500/25"
        >
          体验交互式任务回放 →
        </button>
      )}
    </div>
  )
}
