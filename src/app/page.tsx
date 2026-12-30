'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { ToolCallCard } from '@/components/agent/ToolCallCard'
import { WorkspacePanel } from '@/components/agent/WorkspacePanel'
import { EvalPanel } from '@/components/agent/EvalPanel'
import { ReviewPanel } from '@/components/agent/ReviewPanel'
import { TracesPanel } from '@/components/agent/TracesPanel'
import { CommandPalette } from '@/components/agent/CommandPalette'
import { HostBadge } from '@/components/agent/HostBadge'
import { ConversationNav } from '@/components/agent/ConversationNav'
import { MarkdownView } from '@/components/agent/MarkdownView'
import { HealthBanner, HealthPill } from '@/components/agent/HealthPill'
import { ThemeToggle } from '@/components/agent/ThemeToggle'
import { useStickToBottom } from '@/lib/hooks/use-stick-to-bottom'
import type {
  AgentStats,
  HealthInfo,
  PermissionModeUI,
  SessionInfo,
  SSEEvent,
  TodoItemUI,
  UIMessage,
} from '@/components/agent/types'
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Brain,
  Check,
  ChevronRight,
  Command,
  FlaskConical,
  FolderCode,
  ListChecks,
  Play,
  Plus,
  ScanSearch,
  Search,
  Shield,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react'

const STARTER_TASKS: { tag: string; title: string; prompt: string }[] = [
  {
    tag: 'BUG FIX',
    title: '定位并修复 mathutils 边界缺陷',
    prompt: '修复 mathutils.js 中的 bug，使全部测试通过并提交 Git',
  },
  {
    tag: 'FEATURE',
    title: '新增工具函数与单元测试',
    prompt: '新增 clamp(x, lo, hi) 函数并补充边界值测试用例，运行测试验证',
  },
  {
    tag: 'REFACTOR',
    title: '迭代重构与性能安全校验',
    prompt: '将 fibonacci 重构为 O(n) 迭代实现，修正 n=0 边界并做代码评审',
  },
  {
    tag: 'AUDIT',
    title: '全仓依赖与代码质量体检',
    prompt: '遍历工作区文件，检查潜在边界错误与异常处理缺口，输出结构化整改清单',
  },
]

const PERM_OPTIONS: { id: PermissionModeUI; label: string; hint: string }[] = [
  { id: 'plan', label: '只读', hint: '仅读取分析，禁止写入与命令执行' },
  { id: 'default', label: '审批', hint: '文件修改与终端命令需人工审批确认' },
  { id: 'acceptEdits', label: '自动改', hint: '自动放行文件编辑，终端命令仍需审批' },
  { id: 'bypassPermissions', label: '全放行', hint: '沙箱无拦截自动执行（仅限隔离环境）' },
]

export default function Home() {
  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [sessionFilter, setSessionFilter] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<UIMessage[]>([])
  const [task, setTask] = useState('')
  const [running, setRunning] = useState(false)
  const [stats, setStats] = useState<AgentStats | null>(null)
  const [todos, setTodos] = useState<TodoItemUI[]>([])
  const [showReasoning, setShowReasoning] = useState(true)
  const [planMode, setPlanMode] = useState<'auto' | 'on' | 'off'>('auto')
  const [deepThinking, setDeepThinking] = useState(true)
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [permissionMode, setPermissionMode] = useState<PermissionModeUI>('default')
  const [rightTab, setRightTab] = useState<'files' | 'review' | 'traces' | 'eval'>('files')
  const [cmdOpen, setCmdOpen] = useState(false)
  const reasoningOpenRef = useRef(false)
  const [fileRefreshKey, setFileRefreshKey] = useState(0)
  const demoTimersRef = useRef<number[]>([])

  const abortRef = useRef<AbortController | null>(null)

  const clearDemoTimers = () => {
    for (const id of demoTimersRef.current) window.clearTimeout(id)
    demoTimersRef.current = []
  }

  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions')
      const data = await res.json()
      setSessions(data.sessions ?? [])
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    loadSessions()
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((h: HealthInfo | null) => setHealth(h))
      .catch(() => setHealth(null))
    return () => clearDemoTimers()
  }, [loadSessions])

  const decideApproval = async (
    msgId: string,
    approvalId: string,
    decision: 'allow' | 'deny',
    remember = false,
  ) => {
    setMessages((ms) =>
      ms.map((m) =>
        m.id === msgId && m.approval
          ? { ...m, approval: { ...m.approval, status: decision === 'allow' ? 'allowed' : 'denied' } }
          : m,
      ),
    )
    if (approvalId.startsWith('demo-')) return
    try {
      const r = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: approvalId, decision, remember }),
      })
      if (!r.ok) {
        setMessages((ms) =>
          ms.map((m) =>
            m.id === msgId && m.approval ? { ...m, approval: { ...m.approval, status: 'expired' } } : m,
          ),
        )
      }
    } catch {
      /* keep local decision on network error */
    }
  }

  const deleteSession = async (id: string) => {
    await fetch(`/api/sessions/${id}`, { method: 'DELETE' }).catch(() => null)
    if (activeId === id) {
      setActiveId(null)
      setMessages([])
      setStats(null)
      setTodos([])
    }
    loadSessions()
  }

  const dep = messages.length + (messages[messages.length - 1]?.text?.length ?? 0)
  const { containerRef, pinned, showJumpButton, scrollToBottom } = useStickToBottom<HTMLDivElement>(dep)

  const openSession = async (id: string) => {
    clearDemoTimers()
    const res = await fetch(`/api/sessions/${id}`)
    if (!res.ok) return
    const { session } = await res.json()
    setActiveId(id)
    setStats(null)
    setTodos([])
    const ui: UIMessage[] = []
    let msgIdx = 0
    for (const m of (session.messages ?? []) as Record<string, unknown>[]) {
      const mid = `h${msgIdx++}`
      if (m.role === 'user') {
        ui.push({ id: mid, kind: 'user', text: String(m.content) })
      } else if (m.role === 'assistant') {
        const text = String(m.content)
        if (text) ui.push({ id: mid, kind: text.startsWith('[执行异常]') ? 'error' : 'assistant', text })
      } else if (m.role === 'plan') {
        ui.push({ id: mid, kind: 'plan', steps: JSON.parse(String(m.content || '[]')) as string[] })
      } else if (m.role === 'tool_call') {
        ui.push({
          id: mid,
          kind: 'tool',
          tool: {
            id: mid,
            name: String(m.content),
            args: JSON.parse(String(m.meta ?? '{}')),
            status: 'running',
          },
        })
      } else if (m.role === 'tool_result') {
        let meta: { result?: string; ok?: boolean; durationMs?: number } = {}
        try {
          meta = JSON.parse(String(m.meta ?? '{}'))
        } catch {
          /* legacy format */
        }
        for (let j = ui.length - 1; j >= 0; j--) {
          const prev = ui[j]
          if (prev.kind === 'tool' && prev.tool && prev.tool.status === 'running') {
            ui[j] = {
              ...prev,
              tool: {
                ...prev.tool,
                result: meta.result,
                ok: meta.ok ?? true,
                durationMs: meta.durationMs,
                status: 'done',
              },
            }
            break
          }
        }
      }
    }
    setMessages(ui)
    setFileRefreshKey((k) => k + 1)
  }

  const newSession = async () => {
    clearDemoTimers()
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '新任务' }),
    })
    const { session } = await res.json()
    await loadSessions()
    setActiveId(session.id)
    setMessages([])
    setStats(null)
    setTodos([])
    setFileRefreshKey((k) => k + 1)
  }

  /** Interactive Demo Replay for visitors without an LLM key configured */
  const runDemoReplay = () => {
    if (running) return
    clearDemoTimers()
    setActiveId(null)
    setStats(null)
    setRunning(true)
    setMessages([
      { id: 'demo-u1', kind: 'user', text: '修复 mathutils.js 中 average([]) 返回 NaN 的边界 bug，补齐测试并提交 Git' },
    ])
    setTodos([
      { content: '读取 mathutils.js 与测试文件定位根因', status: 'in_progress', activeForm: '正在读取 mathutils.js' },
      { content: '修复空数组边界并返回 0', status: 'pending' },
      { content: '补充单元测试并全量验证', status: 'pending' },
      { content: '执行代码自检并提交 Git', status: 'pending' },
    ])

    const schedule = (ms: number, fn: () => void) => {
      demoTimersRef.current.push(window.setTimeout(fn, ms))
    }

    schedule(350, () => {
      setMessages((ms) => [
        ...ms,
        {
          id: 'demo-p1',
          kind: 'plan',
          steps: [
            '读取 src/mathutils.js 与 tests/mathutils.test.js，确认空数组输入路径',
            '使用 edit_file 在 average() 入口增加空数组守卫',
            '运行 run_tests 验证回归并通过新增边界用例',
            '调用 git_operation 生成规范 commit 并记录 trace 指标',
          ],
        },
      ])
    })

    schedule(850, () => {
      setMessages((ms) => [
        ...ms,
        {
          id: 'demo-t1',
          kind: 'tool',
          tool: {
            id: 'dt1',
            name: 'read_file',
            args: { path: 'src/mathutils.js' },
            status: 'done',
            ok: true,
            durationMs: 14,
            result:
              'export function average(nums) {\n  const sum = nums.reduce((a, b) => a + b, 0);\n  return sum / nums.length; // bug: empty array => 0 / 0 => NaN\n}',
          },
        },
      ])
      setTodos([
        { content: '读取 mathutils.js 与测试文件定位根因', status: 'completed' },
        { content: '修复空数组边界并返回 0', status: 'in_progress', activeForm: '正在精确编辑 src/mathutils.js' },
        { content: '补充单元测试并全量验证', status: 'pending' },
        { content: '执行代码自检并提交 Git', status: 'pending' },
      ])
    })

    schedule(1450, () => {
      setMessages((ms) => [
        ...ms,
        {
          id: 'demo-t2',
          kind: 'tool',
          tool: {
            id: 'dt2',
            name: 'edit_file',
            args: {
              path: 'src/mathutils.js',
              old_string: 'export function average(nums) {\n  const sum = nums.reduce((a, b) => a + b, 0);\n  return sum / nums.length;\n}',
              new_string:
                'export function average(nums) {\n  if (!Array.isArray(nums) || nums.length === 0) return 0;\n  const sum = nums.reduce((a, b) => a + b, 0);\n  return sum / nums.length;\n}',
            },
            status: 'done',
            ok: true,
            durationMs: 22,
            result: '已精确替换 1 处（唯一性校验通过）',
          },
        },
      ])
    })

    schedule(2100, () => {
      setTodos([
        { content: '读取 mathutils.js 与测试文件定位根因', status: 'completed' },
        { content: '修复空数组边界并返回 0', status: 'completed' },
        { content: '补充单元测试并全量验证', status: 'in_progress', activeForm: '正在沙箱中执行测试套件' },
        { content: '执行代码自检并提交 Git', status: 'pending' },
      ])
      setMessages((ms) => [
        ...ms,
        {
          id: 'demo-t3',
          kind: 'tool',
          tool: {
            id: 'dt3',
            name: 'run_tests',
            args: { command: 'npm test' },
            status: 'done',
            ok: true,
            durationMs: 642,
            result:
              'PASS tests/mathutils.test.js\n  ✓ average([2, 4, 6]) === 4 (2ms)\n  ✓ average([]) === 0 (1ms)\n  ✓ clamp bounds check (1ms)\n\nTest Suites: 1 passed, 1 total\nTests:       12 passed, 12 total',
          },
        },
      ])
    })

    schedule(2750, () => {
      setTodos([
        { content: '读取 mathutils.js 与测试文件定位根因', status: 'completed' },
        { content: '修复空数组边界并返回 0', status: 'completed' },
        { content: '补充单元测试并全量验证', status: 'completed' },
        { content: '执行代码自检并提交 Git', status: 'completed' },
      ])
      setMessages((ms) => [
        ...ms,
        {
          id: 'demo-t4',
          kind: 'tool',
          tool: {
            id: 'dt4',
            name: 'git_operation',
            args: { action: 'commit', args: '-m "fix(mathutils): guard empty array in average()"' },
            status: 'done',
            ok: true,
            durationMs: 118,
            result: '[main 9c4e2a1] fix(mathutils): guard empty array in average()\n 2 files changed, 8 insertions(+), 1 deletion(-)',
          },
        },
        {
          id: 'demo-tr',
          kind: 'trace',
          trace: {
            traceId: 'demo-9c4e2a10f8b3',
            durationMs: 3180,
            costCny: 0.004,
            totalTokens: 2840,
            usageSource: 'api',
            timeByKind: { plan: 420, llm: 1964, tool: 796 },
          },
        },
        {
          id: 'demo-a1',
          kind: 'assistant',
          text:
            '已完成修复并提交到沙箱仓库：\n\n- **根因**：`average([])` 执行 `0 / 0` 产出 `NaN`。\n- **修改**：在 `src/mathutils.js` 中为非数组与空数组增加前置守卫，稳定返回 `0`。\n- **验证**：12/12 单元测试全部通过，提交哈希 `9c4e2a1`。',
        },
      ])
      setStats({ steps: 4, toolCalls: 4, tokensUsed: 2840, durationMs: 3180, finished: true })
      setRunning(false)
    })
  }

  const stop = () => {
    clearDemoTimers()
    abortRef.current?.abort()
    setRunning(false)
  }

  const runTask = async () => {
    const text = task.trim()
    if (!text || running) return
    clearDemoTimers()
    let sid = activeId
    if (!sid) {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: text.slice(0, 40) }),
      })
      const { session } = await res.json()
      sid = session.id
      setActiveId(sid)
      await loadSessions()
    }
    setTask('')
    setRunning(true)
    setTodos([])
    reasoningOpenRef.current = false
    setMessages((ms) => [...ms, { id: `u${Date.now()}`, kind: 'user', text }])

    const controller = new AbortController()
    abortRef.current = controller
    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sid,
          task: text,
          plan: planMode === 'on' ? true : planMode === 'off' ? false : 'auto',
          thinking: deepThinking,
          permissionMode,
        }),
        signal: controller.signal,
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        throw new Error(err.error ?? `请求失败 (${res.status})`)
      }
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
          let ev: SSEEvent
          try {
            ev = JSON.parse(line.slice(5).trim()) as SSEEvent
          } catch {
            continue
          }
          applyEvent(ev)
        }
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setMessages((ms) => [
          ...ms,
          { id: `e${Date.now()}`, kind: 'error', text: e instanceof Error ? e.message : String(e) },
        ])
      }
    } finally {
      setRunning(false)
      abortRef.current = null
      setFileRefreshKey((k) => k + 1)
      loadSessions()
    }

    function applyEvent(ev: SSEEvent) {
      const now = Date.now()
      switch (ev.type) {
        case 'reasoning':
          setMessages((ms) => {
            const last = ms[ms.length - 1]
            if (reasoningOpenRef.current && last?.kind === 'reasoning') {
              return [...ms.slice(0, -1), { ...last, text: (last.text ?? '') + ev.text }]
            }
            reasoningOpenRef.current = true
            return [...ms, { id: `r${now}`, kind: 'reasoning', text: ev.text }]
          })
          break
        case 'plan':
          reasoningOpenRef.current = false
          setMessages((ms) => [...ms, { id: `p${now}`, kind: 'plan', steps: ev.steps }])
          break
        case 'token':
          reasoningOpenRef.current = false
          setMessages((ms) => {
            const last = ms[ms.length - 1]
            if (last?.kind === 'assistant') {
              return [...ms.slice(0, -1), { ...last, text: (last.text ?? '') + ev.text }]
            }
            return [...ms, { id: `a${now}`, kind: 'assistant', text: ev.text }]
          })
          break
        case 'tool_call':
          reasoningOpenRef.current = false
          setMessages((ms) => [
            ...ms,
            { id: `t${now}`, kind: 'tool', tool: { id: ev.id, name: ev.name, args: ev.args, status: 'running' } },
          ])
          break
        case 'tool_result':
          setMessages((ms) =>
            ms.map((m) =>
              m.kind === 'tool' && m.tool?.id === ev.id
                ? { ...m, tool: { ...m.tool, result: ev.result, ok: ev.ok, durationMs: ev.durationMs, status: 'done' } }
                : m,
            ),
          )
          setFileRefreshKey((k) => k + 1)
          break
        case 'todos':
          setTodos(ev.todos)
          break
        case 'context':
          setMessages((ms) => [
            ...ms,
            {
              id: `c${now}`,
              kind: 'context',
              text: `上下文压缩：${ev.tokensBefore} → ${ev.tokensAfter} tokens（折叠 ${ev.compressedCount} 条工具输出）`,
            },
          ])
          break
        case 'permission':
          if (ev.action === 'deny') {
            setMessages((ms) => [
              ...ms,
              { id: `pd${now}`, kind: 'permission_denied', text: `${ev.tool}（${ev.risk}）：${ev.reason}` },
            ])
          }
          break
        case 'approval_required':
          setMessages((ms) => [
            ...ms,
            {
              id: `ap${now}`,
              kind: 'approval',
              approval: {
                id: ev.id,
                tool: ev.tool,
                args: ev.args,
                risk: ev.risk,
                reason: ev.reason,
                status: 'pending',
              },
            },
          ])
          break
        case 'trace':
          setMessages((ms) => [
            ...ms,
            {
              id: `tr${now}`,
              kind: 'trace',
              trace: {
                traceId: ev.traceId,
                durationMs: ev.durationMs,
                costCny: ev.costCny,
                totalTokens: ev.usage.totalTokens,
                usageSource: ev.usage.source,
                timeByKind: ev.timeByKind,
              },
            },
          ])
          break
        case 'final':
          setStats(ev.stats)
          setMessages((ms) => {
            const last = ms[ms.length - 1]
            if (last?.kind === 'assistant') {
              return [...ms.slice(0, -1), { ...last, text: ev.summary || last.text }]
            }
            return [...ms, { id: `f${now}`, kind: 'assistant', text: ev.summary }]
          })
          break
        case 'error':
          setMessages((ms) => [...ms, { id: `x${now}`, kind: 'error', text: ev.message }])
          break
      }
    }
  }

  const filteredSessions = useMemo(() => {
    const q = sessionFilter.trim().toLowerCase()
    if (!q) return sessions
    return sessions.filter((s) => s.title.toLowerCase().includes(q))
  }, [sessions, sessionFilter])

  const inspectorNode = (
    <Tabs
      value={rightTab}
      onValueChange={(v) => setRightTab(v as 'files' | 'review' | 'traces' | 'eval')}
      className="flex h-full min-h-0 flex-col bg-sidebar/50"
    >
      <div className="shrink-0 border-b px-2.5 pt-2">
        <TabsList className="grid h-8 w-full grid-cols-4 bg-muted/60 p-0.5">
          <TabsTrigger value="files" className="gap-1 text-[11px] data-[state=active]:bg-background">
            <FolderCode className="h-3 w-3" /> 工作区
          </TabsTrigger>
          <TabsTrigger value="review" className="gap-1 text-[11px] data-[state=active]:bg-background">
            <ScanSearch className="h-3 w-3" /> 评审
          </TabsTrigger>
          <TabsTrigger value="traces" className="gap-1 text-[11px] data-[state=active]:bg-background">
            <Activity className="h-3 w-3" /> 轨迹
          </TabsTrigger>
          <TabsTrigger value="eval" className="gap-1 text-[11px] data-[state=active]:bg-background">
            <FlaskConical className="h-3 w-3" /> 评测
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="files" className="mt-0 min-h-0 flex-1">
        <WorkspacePanel sessionId={activeId} refreshKey={fileRefreshKey} />
      </TabsContent>
      <TabsContent value="review" className="mt-0 min-h-0 flex-1">
        <ReviewPanel sessionId={activeId} />
      </TabsContent>
      <TabsContent value="traces" className="mt-0 min-h-0 flex-1">
        <TracesPanel refreshKey={fileRefreshKey} />
      </TabsContent>
      <TabsContent value="eval" className="mt-0 min-h-0 flex-1">
        <EvalPanel />
      </TabsContent>
    </Tabs>
  )

  return (
    <div className="flex h-screen min-h-0 flex-col overflow-hidden bg-background">
      {/* Precision 44px IDE Titlebar */}
      <header className="flex h-11 shrink-0 items-center gap-3 border-b bg-sidebar px-3.5">
        <div className="flex items-center gap-2">
          <DevMateMark />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">DevMate</span>
          <span className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground sm:inline">
            WORKBENCH
          </span>
        </div>

        {/* Center Command Palette Trigger */}
        <button
          onClick={() => setCmdOpen(true)}
          className="mx-auto hidden h-7 w-full max-w-xs items-center gap-2 rounded-md border bg-background/80 px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground md:flex"
        >
          <Search className="h-3 w-3 opacity-70" />
          <span className="truncate">搜索会话、切换权限、跳转面板…</span>
          <kbd className="ml-auto inline-flex items-center gap-0.5 rounded border bg-muted px-1 font-mono text-[9.5px]">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        {/* Right Telemetry + Actions */}
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {stats && (
            <div className="hidden items-center gap-2 rounded-md border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums xl:flex">
              <span>{stats.steps} steps</span>
              <span className="opacity-35">/</span>
              <span>{stats.toolCalls} tools</span>
              <span className="opacity-35">/</span>
              <span>{stats.tokensUsed} tok</span>
              <span className="opacity-35">/</span>
              <span className="text-foreground">{(stats.durationMs / 1000).toFixed(1)}s</span>
            </div>
          )}
          <HostBadge />
          <HealthPill health={health} />
          <ThemeToggle />
          <button
            onClick={newSession}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-foreground px-2.5 text-[11px] font-medium text-background transition-opacity hover:opacity-90"
          >
            <Plus className="h-3 w-3" /> 新任务
          </button>
        </div>
      </header>

      <HealthBanner health={health} onRunDemo={runDemoReplay} />

      {/* Desktop 3-Pane Resizable IDE Shell */}
      <div className="hidden min-h-0 flex-1 md:block">
        <ResizablePanelGroup direction="horizontal" className="h-full">
          {/* Left: Session Sidebar */}
          <ResizablePanel defaultSize={17} minSize={13} maxSize={26} className="flex min-h-0 flex-col bg-sidebar">
            <div className="space-y-2 border-b p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Sessions ({sessions.length})
                </span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground/60" />
                <input
                  value={sessionFilter}
                  onChange={(e) => setSessionFilter(e.target.value)}
                  placeholder="检索历史会话…"
                  className="h-7 w-full rounded-md border bg-background/70 pl-6 pr-2 text-[11px] outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-blue-500/60"
                />
              </div>
            </div>

            <ScrollArea className="min-h-0 flex-1 p-1.5">
              {filteredSessions.length === 0 ? (
                <p className="px-2 py-6 text-center text-[11px] text-muted-foreground">
                  {sessionFilter ? '无匹配会话' : '暂无历史会话'}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {filteredSessions.map((s) => (
                    <li key={s.id} className="group relative">
                      <button
                        onClick={() => openSession(s.id)}
                        className={`w-full rounded-md px-2 py-1.5 pr-6 text-left transition-colors ${
                          activeId === s.id
                            ? 'bg-accent text-foreground'
                            : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs">
                          <SessionStatusDot status={s.status} />
                          <span className="truncate font-medium">{s.title}</span>
                        </span>
                        <span className="mt-0.5 block truncate pl-3 font-mono text-[9.5px] opacity-60 tabular-nums">
                          {relTime(s.updatedAt)}
                        </span>
                      </button>
                      <button
                        onClick={() => deleteSession(s.id)}
                        className="absolute right-1.5 top-1.5 hidden rounded p-1 text-muted-foreground hover:bg-rose-500/15 hover:text-rose-500 group-hover:block"
                        title="删除会话与沙箱"
                        aria-label={`删除会话 ${s.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>

            <div className="border-t px-3 py-2 font-mono text-[10px] text-muted-foreground">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Shield className="h-3 w-3 text-blue-500" /> 护栏策略
                </span>
                <span className="text-foreground">{PERM_OPTIONS.find((p) => p.id === permissionMode)?.label}</span>
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle className="bg-border/80 transition-colors hover:bg-blue-500/50" />

          {/* Center: Linear Engineering Activity Stream + Composer Dock */}
          <ResizablePanel defaultSize={49} minSize={32} className="flex min-h-0 flex-col bg-background">
            <div ref={containerRef} className="relative min-h-0 flex-1">
              <ScrollArea className="h-full">
                <div className="mx-auto max-w-3xl px-5 py-5">
                  {todos.length > 0 && <TodoPanel todos={todos} />}
                  {messages.length === 0 ? (
                    <EmptyState
                      onPick={(t) => setTask(t)}
                      onRunDemo={runDemoReplay}
                      health={health}
                    />
                  ) : (
                    <div className="space-y-3.5">
                      {messages
                        .filter((m) => showReasoning || m.kind !== 'reasoning')
                        .map((m) => (
                          <MessageRow key={m.id} message={m} onDecide={decideApproval} />
                        ))}
                      {running && !messages.some((m) => m.kind === 'tool' && m.tool?.status === 'running') && (
                        <div className="flex items-center gap-2 pl-1 font-mono text-[11px] text-muted-foreground">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
                          Agent 正在推理与规划下一步工具调用…
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </ScrollArea>

              <ConversationNav messages={messages} containerRef={containerRef} />

              {!pinned && (
                <button
                  onClick={scrollToBottom}
                  className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-popover/95 px-3 py-1 font-mono text-[10.5px] text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent"
                >
                  ↓ {showJumpButton ? '有新输出' : '回到底部'}
                </button>
              )}
            </div>

            {/* Unified Elevated IDE Composer Dock */}
            <div className="shrink-0 border-t bg-background/95 px-4 py-3">
              <div className="mx-auto max-w-3xl overflow-hidden rounded-xl border bg-card shadow-xs transition-colors focus-within:border-blue-500/50">
                <textarea
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault()
                      runTask()
                    }
                  }}
                  placeholder="下达编码指令，如：重构认证中间件并补充边界单元测试…（⌘/Ctrl + Enter 执行）"
                  rows={2}
                  disabled={running}
                  className="w-full resize-none bg-transparent px-3.5 pt-3 pb-2 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/65"
                />
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-muted/25 px-2.5 py-1.5">
                  {/* Segmented Permission Gate */}
                  <div
                    className="inline-flex items-center rounded-md border bg-background p-0.5"
                    title="执行权限护栏"
                  >
                    {PERM_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPermissionMode(opt.id)}
                        title={opt.hint}
                        className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                          permissionMode === opt.id
                            ? opt.id === 'bypassPermissions'
                              ? 'bg-rose-600 text-white'
                              : 'bg-blue-600 text-white'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeepThinking((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] transition-colors ${
                      deepThinking
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-500 dark:text-amber-300'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                    title="开启后启用深度推理链"
                  >
                    <Zap className="h-3 w-3" />
                    {deepThinking ? '深度思考' : '快速'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowReasoning((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] transition-colors ${
                      showReasoning
                        ? 'border-violet-500/35 bg-violet-500/10 text-violet-500 dark:text-violet-300'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Brain className="h-3 w-3" />
                    推理链
                  </button>

                  <div className="inline-flex items-center rounded-md border bg-background p-0.5 text-[10.5px]">
                    {(
                      [
                        ['auto', '自动规划'],
                        ['on', '强规划'],
                        ['off', '直连'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPlanMode(k)}
                        className={`rounded px-1.5 py-0.5 transition-colors ${
                          planMode === k ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="ml-auto flex items-center gap-1.5">
                    {running ? (
                      <button
                        type="button"
                        onClick={stop}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-rose-600 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-rose-500"
                      >
                        <Square className="h-3 w-3 fill-current" /> 中止
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={runTask}
                        disabled={!task.trim()}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-600 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-35"
                      >
                        执行 <ArrowUp className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle className="bg-border/80 transition-colors hover:bg-blue-500/50" />

          {/* Right: 4-Tab Coding Agent Inspector */}
          <ResizablePanel defaultSize={34} minSize={24} maxSize={48} className="min-h-0">
            {inspectorNode}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Mobile stacked fallback */}
      <div className="flex min-h-0 flex-1 flex-col md:hidden">
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {messages.length === 0 ? (
            <EmptyState onPick={(t) => setTask(t)} onRunDemo={runDemoReplay} health={health} />
          ) : (
            <div className="space-y-3">
              {messages
                .filter((m) => showReasoning || m.kind !== 'reasoning')
                .map((m) => (
                  <MessageRow key={m.id} message={m} onDecide={decideApproval} />
                ))}
            </div>
          )}
        </div>
        <div className="border-t p-2.5">
          <div className="flex gap-2">
            <input
              value={task}
              onChange={(e) => setTask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runTask()}
              placeholder="输入编码任务…"
              className="flex-1 rounded-md border bg-card px-3 py-1.5 text-xs outline-none"
            />
            <button
              onClick={running ? stop : runTask}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"
            >
              {running ? '停止' : '执行'}
            </button>
          </div>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        sessions={sessions}
        onNewSession={newSession}
        onOpenSession={openSession}
        onRunDemoReplay={runDemoReplay}
        onSetPermission={setPermissionMode}
        onToggleThinking={() => setDeepThinking((v) => !v)}
        onToggleReasoning={() => setShowReasoning((v) => !v)}
        onSelectTab={setRightTab}
        deepThinking={deepThinking}
        showReasoning={showReasoning}
      />
    </div>
  )
}

function DevMateMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" className="fill-blue-600/15 stroke-blue-500/60" strokeWidth="1.5" />
      <path d="M8 9L11.5 12L8 15" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 15H16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function SessionStatusDot({ status }: { status: string }) {
  if (status === 'running') {
    return <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500" title="执行中" />
  }
  if (status === 'error') {
    return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" title="出错" />
  }
  return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" title="就绪" />
}

function relTime(iso: string): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const diff = Date.now() - t
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}

function EmptyState({
  onPick,
  onRunDemo,
  health,
}: {
  onPick: (t: string) => void
  onRunDemo: () => void
  health: HealthInfo | null
}) {
  return (
    <div className="ide-grid-backdrop rounded-2xl border bg-card/40 px-6 py-10">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-widest text-blue-500">
          <Terminal className="h-3.5 w-3.5" />
          Autonomous Sandbox Runtime · 18 Tools
        </div>
        <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground">
          让编码任务在可观察、可审批的沙箱中闭环落地。
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          输入目标后，DevMate 将自动生成执行计划、在隔离工作区精确修改代码、运行测试套件验收，并在危险写操作前弹出人工审批闸门。
          {health?.llm.configured && (
            <span className="ml-1 font-mono text-[11px] text-foreground/80">
              [{health.llm.provider} · {health.llm.model}]
            </span>
          )}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            onClick={onRunDemo}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Play className="h-3 w-3 fill-current" /> 交互式回放完整编码轨迹
          </button>
          <span className="font-mono text-[10.5px] text-muted-foreground">
            无需配置 API Key 即可体验 Plan → Diff → Test → Trace 全流程
          </span>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {STARTER_TASKS.map((item) => (
            <button
              key={item.title}
              onClick={() => onPick(item.prompt)}
              className="group rounded-xl border bg-card p-3 text-left transition-all hover:border-blue-500/45 hover:bg-accent/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9.5px] font-semibold tracking-wider text-blue-500">
                  {item.tag}
                </span>
                <ChevronRight className="h-3 w-3 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
              <p className="mt-1 text-xs font-medium text-foreground">{item.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{item.prompt}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function TodoPanel({ todos }: { todos: TodoItemUI[] }) {
  const done = todos.filter((t) => t.status === 'completed').length
  const pct = todos.length ? Math.round((done / todos.length) * 100) : 0
  return (
    <div className="mb-4 rounded-xl border bg-card p-3">
      <div className="flex items-center gap-2">
        <ListChecks className="h-3.5 w-3.5 text-blue-500" />
        <span className="text-xs font-semibold">执行清单</span>
        <div className="mx-2 h-1 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
          {done}/{todos.length}
        </span>
      </div>
      <ul className="mt-2 space-y-1 text-xs">
        {todos.map((t, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center font-mono text-[10px]">
              {t.status === 'completed' ? (
                <Check className="h-3 w-3 text-emerald-500" />
              ) : t.status === 'in_progress' ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
              )}
            </span>
            <span
              className={
                t.status === 'completed'
                  ? 'text-muted-foreground line-through'
                  : t.status === 'in_progress'
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground'
              }
            >
              {t.status === 'in_progress' && t.activeForm ? t.activeForm : t.content}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MessageRow({
  message,
  onDecide,
}: {
  message: UIMessage
  onDecide?: (msgId: string, approvalId: string, decision: 'allow' | 'deny', remember?: boolean) => void
}) {
  const [rememberChoice, setRememberChoice] = useState(false)

  /* Directive Card instead of chat bubble */
  if (message.kind === 'user') {
    return (
      <div
        data-msg-id={message.id}
        className="rounded-lg border border-blue-500/25 border-l-2 border-l-blue-500 bg-card px-3.5 py-2.5"
      >
        <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-blue-500">
          Directive
        </div>
        <p className="whitespace-pre-wrap break-words text-[13px] font-medium leading-relaxed text-foreground">
          {message.text}
        </p>
      </div>
    )
  }

  /* Clean editorial canvas response */
  if (message.kind === 'assistant') {
    return (
      <div data-msg-id={message.id} className="rounded-lg border bg-card/50 px-4 py-3 text-[12.5px] leading-relaxed">
        <MarkdownView text={message.text ?? ''} />
      </div>
    )
  }

  if (message.kind === 'reasoning') {
    return (
      <details className="rounded-lg border bg-card/40 px-3 py-2">
        <summary className="flex cursor-pointer select-none items-center gap-2 font-mono text-[10.5px] text-muted-foreground">
          <Brain className="h-3.5 w-3.5 text-violet-400" />
          <span>Reasoning Trace</span>
          <span className="ml-auto text-[10px] opacity-60">点击展开</span>
        </summary>
        <div className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words border-t pt-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
          {message.text}
        </div>
      </details>
    )
  }

  if (message.kind === 'tool' && message.tool) {
    return <ToolCallCard tool={message.tool} />
  }

  if (message.kind === 'approval' && message.approval) {
    const a = message.approval
    const destructive = a.risk === 'destructive'
    return (
      <div
        className={`rounded-lg border p-3 ${
          destructive
            ? 'border-rose-500/40 bg-rose-500/8'
            : 'border-amber-500/40 bg-amber-500/8'
        }`}
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className={`h-4 w-4 ${destructive ? 'text-rose-500' : 'text-amber-500'}`} />
          <span className="text-xs font-semibold">人工审批闸门 · {a.risk.toUpperCase()}</span>
          <span className="ml-auto font-mono text-[10px] text-muted-foreground">{a.tool}</span>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{a.reason}</p>
        <pre className="mt-2 max-h-32 overflow-auto rounded-md border border-white/10 bg-[#0b0c10] p-2 font-mono text-[10.5px] leading-relaxed text-zinc-200">
          {JSON.stringify(a.args, null, 2)}
        </pre>
        {a.status === 'pending' ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onDecide?.(message.id, a.id, 'allow', rememberChoice)}
              className="rounded-md bg-blue-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-blue-500"
            >
              允许执行{rememberChoice ? '并记住' : ''}
            </button>
            <button
              onClick={() => onDecide?.(message.id, a.id, 'deny', rememberChoice)}
              className="rounded-md border bg-background px-3 py-1 text-[11px] font-medium hover:bg-accent"
            >
              拒绝
            </button>
            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[10.5px] text-muted-foreground">
              <input
                type="checkbox"
                className="h-3 w-3 accent-blue-600"
                checked={rememberChoice}
                onChange={(e) => setRememberChoice(e.target.checked)}
              />
              同类 <span className="font-mono">{a.tool}</span> 免问
            </label>
          </div>
        ) : (
          <p className="mt-2 font-mono text-[11px] font-medium">
            {a.status === 'allowed' ? '✓ ALLOWED' : a.status === 'denied' ? '✗ DENIED' : '⚠ EXPIRED (DENIED)'}
          </p>
        )}
      </div>
    )
  }

  if (message.kind === 'permission_denied') {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/8 px-3 py-2">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
        <p className="text-xs text-rose-400">权限护栏已拦截：{message.text}</p>
      </div>
    )
  }

  if (message.kind === 'trace' && message.trace) {
    const t = message.trace
    const kinds = Object.entries(t.timeByKind).sort((a, b) => b[1] - a[1])
    const total = kinds.reduce((a, [, v]) => a + v, 0) || 1
    return (
      <details className="rounded-lg border bg-card/50 px-3 py-2">
        <summary className="flex cursor-pointer select-none items-center gap-2 font-mono text-[10.5px] text-muted-foreground tabular-nums">
          <Activity className="h-3 w-3 text-blue-500" />
          <span>trace {t.traceId.slice(0, 10)}</span>
          <span>·</span>
          <span>{(t.durationMs / 1000).toFixed(2)}s</span>
          <span>·</span>
          <span>{t.totalTokens} tok</span>
          {t.usageSource !== 'api' && <span>({t.usageSource})</span>}
        </summary>
        <div className="mt-2 space-y-1.5 border-t pt-2 font-mono text-[10px] text-muted-foreground tabular-nums">
          {kinds.map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-10 uppercase">{k}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-blue-500/80" style={{ width: `${(v / total) * 100}%` }} />
              </div>
              <span className="w-12 text-right">{(v / 1000).toFixed(2)}s</span>
            </div>
          ))}
        </div>
      </details>
    )
  }

  if (message.kind === 'plan') {
    return (
      <div className="rounded-lg border bg-card p-3">
        <div className="mb-1.5 flex items-center gap-2">
          <ListChecks className="h-3.5 w-3.5 text-blue-500" />
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-foreground">
            Execution Plan
          </span>
        </div>
        <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed text-muted-foreground marker:font-mono marker:text-blue-500">
          {(message.steps ?? []).map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
    )
  }

  if (message.kind === 'context') {
    return (
      <div className="rounded-md border border-amber-500/25 bg-amber-500/8 px-3 py-1.5 font-mono text-[11px] text-amber-400">
        ⤴ {message.text}
      </div>
    )
  }

  if (message.kind === 'error') {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{message.text}</span>
      </div>
    )
  }

  return null
}
