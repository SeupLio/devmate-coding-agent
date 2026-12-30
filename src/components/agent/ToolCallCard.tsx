'use client'

import { useState } from 'react'
import {
  BookOpen,
  Bot,
  Braces,
  Check,
  ChevronRight,
  FilePenLine,
  FilePlus,
  FileSearch,
  FileStack,
  FileText,
  FlaskConical,
  FolderTree,
  GitBranch,
  GitPullRequest,
  ListTodo,
  Loader2,
  Presentation,
  Search,
  SearchCode,
  Sparkles,
  Terminal,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { UIToolCall } from './types'

interface ToolMeta {
  label: string
  icon: LucideIcon
  accent: string
}

const TOOL_META: Record<string, ToolMeta> = {
  list_files: { label: 'List Files', icon: FolderTree, accent: 'text-sky-400' },
  read_file: { label: 'Read File', icon: FileText, accent: 'text-sky-400' },
  write_file: { label: 'Write File', icon: FilePlus, accent: 'text-emerald-400' },
  edit_file: { label: 'Edit File', icon: FilePenLine, accent: 'text-emerald-400' },
  multi_edit: { label: 'Multi Edit', icon: FileStack, accent: 'text-emerald-400' },
  search_code: { label: 'Search', icon: Search, accent: 'text-violet-400' },
  grep: { label: 'Grep', icon: SearchCode, accent: 'text-violet-400' },
  glob: { label: 'Glob', icon: FileSearch, accent: 'text-violet-400' },
  search_ast: { label: 'AST Query', icon: Braces, accent: 'text-violet-400' },
  search_semantic: { label: 'Semantic Search', icon: Sparkles, accent: 'text-violet-400' },
  search_knowledge: { label: 'Knowledge', icon: BookOpen, accent: 'text-violet-400' },
  run_command: { label: 'Shell', icon: Terminal, accent: 'text-amber-400' },
  run_tests: { label: 'Run Tests', icon: FlaskConical, accent: 'text-amber-400' },
  git_operation: { label: 'Git', icon: GitBranch, accent: 'text-rose-400' },
  review_diff: { label: 'Review Diff', icon: GitPullRequest, accent: 'text-rose-400' },
  todo_write: { label: 'Todo', icon: ListTodo, accent: 'text-zinc-400' },
  task: { label: 'Subagent', icon: Bot, accent: 'text-blue-400' },
  generate_docx: { label: 'DOCX', icon: FileText, accent: 'text-cyan-400' },
  generate_pptx: { label: 'PPTX', icon: Presentation, accent: 'text-cyan-400' },
}

function metaFor(name: string): ToolMeta {
  const direct = TOOL_META[name]
  if (direct) return direct
  if (name.startsWith('mcp__')) {
    const server = name.split('__')[1] ?? 'mcp'
    return { label: `MCP · ${server}`, icon: Wrench, accent: 'text-violet-400' }
  }
  return { label: name, icon: Wrench, accent: 'text-muted-foreground' }
}

function formatDuration(ms?: number): string | null {
  if (ms == null) return null
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`
}

function summarizeArgs(name: string, args: unknown): string {
  try {
    const a = (args ?? {}) as Record<string, unknown>
    if (name === 'git_operation') {
      const action = typeof a.action === 'string' ? a.action : ''
      const detail = typeof a.args === 'string' ? ` ${a.args}` : ''
      return action + detail
    }
    if (typeof a.path === 'string') return a.path
    if (typeof a.query === 'string') return a.query
    if (typeof a.pattern === 'string') return a.pattern
    if (typeof a.glob === 'string') return a.glob
    if (typeof a.regex === 'string') return a.regex
    if (typeof a.description === 'string') return a.description.slice(0, 64)
    if (Array.isArray(a.command)) return (a.command as string[]).join(' ').slice(0, 64)
    if (typeof a.command === 'string') return a.command.slice(0, 64)
    if (typeof a.action === 'string') return a.action
    return JSON.stringify(a).slice(0, 48)
  } catch {
    return ''
  }
}

export function ToolCallCard({ tool }: { tool: UIToolCall }) {
  const [userOpen, setUserOpen] = useState<boolean | null>(null)
  const running = tool.status === 'running'
  const failed = tool.status === 'done' && tool.ok === false
  const isDiffTool = tool.name === 'edit_file' || tool.name === 'multi_edit'
  const meta = metaFor(tool.name)
  const Icon = meta.icon
  const duration = formatDuration(tool.durationMs)
  const open = userOpen ?? (failed || isDiffTool)
  const toggle = () => setUserOpen(!open)

  const subject = summarizeArgs(tool.name, tool.args)
  const isTerminal = tool.name === 'run_command' || tool.name === 'run_tests'
  const isGitDiff = tool.name === 'git_operation' && (tool.args as { action?: string })?.action === 'diff'

  return (
    <div
      className={`overflow-hidden rounded-lg border bg-card/80 transition-colors ${
        failed ? 'border-rose-500/40' : running ? 'border-blue-500/40' : 'border-border'
      }`}
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-accent/40"
        onClick={toggle}
        aria-expanded={open}
      >
        <ChevronRight
          className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.accent}`} />
        <span className="shrink-0 font-mono text-[11px] font-medium text-foreground">{meta.label}</span>
        {subject && (
          <span className="truncate rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
            {subject}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10px] tabular-nums">
          {duration && !running && <span className="text-muted-foreground/75">{duration}</span>}
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" aria-label="执行中" />
          ) : failed ? (
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
              <X className="h-2.5 w-2.5" />
            </span>
          ) : (
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
              <Check className="h-2.5 w-2.5" />
            </span>
          )}
        </span>
      </button>

      {open && (
        <div className="space-y-2 border-t bg-background/40 px-3 py-2.5">
          <ToolBody tool={tool} isTerminal={isTerminal} isGitDiff={isGitDiff} />
          {tool.result !== undefined && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
                  {isGitDiff ? 'Git Diff' : isTerminal ? 'Terminal Output' : 'Result'}
                </span>
              </div>
              {isGitDiff ? (
                <DiffText text={tool.result} />
              ) : isTerminal ? (
                <div className="overflow-hidden rounded-md border border-white/10 bg-[#0a0b0f]">
                  <div className="flex items-center gap-1.5 border-b border-white/8 px-2.5 py-1 font-mono text-[10px] text-zinc-500">
                    <span className="text-emerald-500">$</span>
                    <span className="truncate">{subject || tool.name}</span>
                  </div>
                  <pre className="max-h-60 overflow-auto p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-200">
                    {tool.result}
                  </pre>
                </div>
              ) : (
                <pre className="max-h-56 overflow-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/90">
                  {tool.result}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ToolBody({ tool, isTerminal, isGitDiff }: { tool: UIToolCall; isTerminal: boolean; isGitDiff: boolean }) {
  if (isTerminal || isGitDiff) {
    return (
      <details>
        <summary className="cursor-pointer select-none font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70 hover:text-muted-foreground">
          Arguments
        </summary>
        <pre className="mt-1 max-h-36 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap">
          {JSON.stringify(tool.args, null, 2)}
        </pre>
      </details>
    )
  }

  const a = (tool.args ?? {}) as Record<string, unknown>

  if (tool.name === 'edit_file' && typeof a.old_string === 'string' && typeof a.new_string === 'string') {
    return <DiffView oldText={a.old_string} newText={a.new_string} path={String(a.path ?? '')} />
  }

  if (tool.name === 'multi_edit' && Array.isArray(a.edits)) {
    return (
      <div className="space-y-2">
        {(a.edits as { old_string?: string; new_string?: string }[]).map((e, i) => (
          <DiffView
            key={i}
            oldText={e.old_string ?? ''}
            newText={e.new_string ?? ''}
            path={String(a.path ?? '')}
            index={i + 1}
          />
        ))}
      </div>
    )
  }

  if (tool.name === 'write_file' && typeof a.content === 'string') {
    return <DiffView oldText="" newText={a.content} path={String(a.path ?? '')} write />
  }

  return (
    <div>
      <p className="mb-1 font-mono text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
        Arguments
      </p>
      <pre className="max-h-36 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap">
        {JSON.stringify(tool.args, null, 2)}
      </pre>
    </div>
  )
}

function DiffView({
  oldText,
  newText,
  path,
  index,
  write,
}: {
  oldText: string
  newText: string
  path: string
  index?: number
  write?: boolean
}) {
  const oldLines = oldText ? oldText.split('\n') : []
  const newLines = newText ? newText.split('\n') : []
  const LIMIT = 60
  const truncated = oldLines.length + newLines.length > LIMIT

  return (
    <div className="overflow-hidden rounded-md border border-white/10 bg-[#0b0c10]">
      <div className="flex items-center justify-between border-b border-white/8 bg-[#121319] px-2.5 py-1">
        <span className="truncate font-mono text-[10.5px] text-zinc-300">
          {path || '(file)'} {index != null && <span className="text-zinc-500">#{index}</span>}
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
          {!write && oldLines.length > 0 && <span className="text-rose-400">-{oldLines.length}</span>}
          <span className="text-emerald-400">+{newLines.length}</span>
        </span>
      </div>
      <div className="max-h-72 overflow-auto font-mono text-[11px] leading-[1.55]">
        {oldLines.slice(0, LIMIT).map((line, i) => (
          <div key={`o${i}`} className="flex bg-rose-500/12 px-2.5">
            <span className="w-4 shrink-0 select-none text-rose-400/80">-</span>
            <span className="whitespace-pre-wrap break-all text-rose-200">{line || ' '}</span>
          </div>
        ))}
        {newLines.slice(0, LIMIT).map((line, i) => (
          <div key={`n${i}`} className="flex bg-emerald-500/12 px-2.5">
            <span className="w-4 shrink-0 select-none text-emerald-400/80">+</span>
            <span className="whitespace-pre-wrap break-all text-emerald-200">{line || ' '}</span>
          </div>
        ))}
        {truncated && (
          <div className="border-t border-white/8 px-2.5 py-1 text-[10px] text-zinc-500">
            ⋯ 内容过长已截断，完整内容请在右侧工作区查看
          </div>
        )}
      </div>
    </div>
  )
}

export function DiffText({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <pre className="max-h-72 overflow-auto rounded-md border border-white/10 bg-[#0b0c10] p-2.5 font-mono text-[11px] leading-[1.55] whitespace-pre">
      {lines.slice(0, 300).map((line, i) => {
        let cls = 'text-zinc-400'
        if (line.startsWith('+')) cls = 'text-emerald-300 bg-emerald-500/10'
        else if (line.startsWith('-')) cls = 'text-rose-300 bg-rose-500/10'
        else if (line.startsWith('@@')) cls = 'text-blue-400'
        else if (line.startsWith('diff ') || line.startsWith('index ')) cls = 'text-zinc-500'
        return (
          <div key={i} className={`px-1 ${cls}`}>
            {line || ' '}
          </div>
        )
      })}
      {lines.length > 300 && <div className="text-zinc-600">⋯ 已截断（{lines.length} 行）</div>}
    </pre>
  )
}
