'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Folder,
  FolderOpen,
  Pencil,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react'
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/prism-async-light'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import bash from 'react-syntax-highlighter/dist/esm/languages/prism/bash'
import css from 'react-syntax-highlighter/dist/esm/languages/prism/css'
import javascript from 'react-syntax-highlighter/dist/esm/languages/prism/javascript'
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json'
import jsx from 'react-syntax-highlighter/dist/esm/languages/prism/jsx'
import markdown from 'react-syntax-highlighter/dist/esm/languages/prism/markdown'
import markup from 'react-syntax-highlighter/dist/esm/languages/prism/markup'
import python from 'react-syntax-highlighter/dist/esm/languages/prism/python'
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx'
import typescript from 'react-syntax-highlighter/dist/esm/languages/prism/typescript'
import yaml from 'react-syntax-highlighter/dist/esm/languages/prism/yaml'

SyntaxHighlighter.registerLanguage('javascript', javascript)
SyntaxHighlighter.registerLanguage('typescript', typescript)
SyntaxHighlighter.registerLanguage('jsx', jsx)
SyntaxHighlighter.registerLanguage('tsx', tsx)
SyntaxHighlighter.registerLanguage('json', json)
SyntaxHighlighter.registerLanguage('markup', markup)
SyntaxHighlighter.registerLanguage('css', css)
SyntaxHighlighter.registerLanguage('bash', bash)
SyntaxHighlighter.registerLanguage('python', python)
SyntaxHighlighter.registerLanguage('markdown', markdown)
SyntaxHighlighter.registerLanguage('yaml', yaml)

interface FileNode {
  name: string
  path: string
  type: 'dir' | 'file'
  size?: number
  children?: FileNode[]
}

const BINARY_RE = /\.(docx?|pptx?|xlsx?|pdf|zip|gz|png|jpe?g|gif|webp|ico|woff2?|ttf|mp4)$/i

const EXT_LANG: Record<string, string> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', mts: 'typescript',
  jsx: 'jsx', tsx: 'tsx',
  json: 'json', jsonc: 'json',
  html: 'markup', xml: 'markup', svg: 'markup',
  css: 'css', scss: 'css',
  sh: 'bash', bash: 'bash', zsh: 'bash',
  py: 'python',
  md: 'markdown', mdx: 'markdown',
  yml: 'yaml', yaml: 'yaml',
}

function langOf(path: string): string | undefined {
  const ext = path.split('.').pop()?.toLowerCase()
  return ext ? EXT_LANG[ext] : undefined
}

function filterTree(nodes: FileNode[], query: string): FileNode[] {
  if (!query) return nodes
  const q = query.toLowerCase()
  const out: FileNode[] = []
  for (const n of nodes) {
    if (n.type === 'file') {
      if (n.path.toLowerCase().includes(q)) out.push(n)
    } else {
      const kids = filterTree(n.children ?? [], q)
      if (kids.length > 0 || n.name.toLowerCase().includes(q)) {
        out.push({ ...n, children: kids })
      }
    }
  }
  return out
}

function fmtSize(bytes?: number): string {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes}B`
  return `${(bytes / 1024).toFixed(1)}KB`
}

export function WorkspacePanel({ sessionId, refreshKey }: { sessionId: string | null; refreshKey: number }) {
  const [tree, setTree] = useState<FileNode[]>([])
  const [query, setQuery] = useState('')
  const [file, setFile] = useState<{ path: string; content: string; binary?: boolean } | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)

  const loadTree = useCallback(async () => {
    if (!sessionId) {
      setTree([])
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/workspace/${sessionId}`)
      const data = await res.json()
      setTree(data.tree ?? [])
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFile(null)
    setEditing(false)
    setSaveMsg(null)
    loadTree()
  }, [loadTree, refreshKey])

  const openFile = async (path: string) => {
    if (!sessionId) return
    setEditing(false)
    setSaveMsg(null)
    if (BINARY_RE.test(path)) {
      setFile({ path, content: '', binary: true })
      return
    }
    const res = await fetch(`/api/workspace/${sessionId}?file=${encodeURIComponent(path)}`)
    const data = await res.json().catch(() => ({}))
    const content = data.content ?? `（无法预览：${data.error ?? res.status}）`
    setFile({ path, content })
    setDraft(content)
  }

  const saveEdit = async () => {
    if (!sessionId || !file || file.binary) return
    setSaving(true)
    setSaveMsg(null)
    try {
      const res = await fetch(`/api/workspace/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: file.path, content: draft }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
      setFile({ ...file, content: draft })
      setEditing(false)
      setSaveMsg('已保存到沙箱')
      setTimeout(() => setSaveMsg(null), 2000)
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const copyFile = async () => {
    if (!file?.content) return
    try {
      await navigator.clipboard.writeText(file.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* ignore */
    }
  }

  const filteredTree = useMemo(() => filterTree(tree, query.trim()), [tree, query])
  const downloadUrl = (path: string) => `/api/workspace/${sessionId}?file=${encodeURIComponent(path)}&download=1`
  const lineCount = file?.content ? file.content.split('\n').length : 0
  const isDirty = editing && file && draft !== file.content

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Explorer header + filter */}
      <div className="space-y-1.5 border-b px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Sandbox Explorer
          </span>
          <button
            onClick={loadTree}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="刷新文件树"
            title="刷新文件树"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground/70" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="过滤文件名…"
            className="h-6 w-full rounded-md border bg-background pl-6 pr-2 font-mono text-[11px] outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-blue-500/60"
          />
        </div>
      </div>

      {/* File Tree */}
      <ScrollArea className="max-h-48 shrink-0 border-b px-2 py-1.5">
        {!sessionId ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">启动任务后自动挂载独立工作区</p>
        ) : filteredTree.length === 0 && !loading ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            {query ? '无匹配文件' : '工作区为空'}
          </p>
        ) : (
          <FileTreeNode nodes={filteredTree} onOpen={openFile} activePath={file?.path ?? null} />
        )}
      </ScrollArea>

      {/* Code Viewer / Inline Editor */}
      <div className="flex min-h-0 flex-1 flex-col">
        {file ? (
          <>
            <div className="flex items-center gap-1.5 border-b bg-card/60 px-2.5 py-1.5">
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              <span className="truncate font-mono text-[11px] font-medium text-foreground">{file.path}</span>
              {isDirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" title="未保存修改" />}
              {!file.binary && (
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                  {lineCount}L
                </span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {saveMsg && <span className="text-[10px] text-emerald-500">{saveMsg}</span>}
                {!file.binary && !editing && (
                  <>
                    <button
                      onClick={copyFile}
                      className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      title="复制全文"
                    >
                      {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    </button>
                    <button
                      onClick={() => {
                        setDraft(file.content)
                        setEditing(true)
                      }}
                      className="flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      title="在浏览器内直接编辑保存"
                    >
                      <Pencil className="h-2.5 w-2.5" /> 编辑
                    </button>
                  </>
                )}
                {editing && (
                  <>
                    <button
                      onClick={saveEdit}
                      disabled={saving || !isDirty}
                      className="flex items-center gap-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
                    >
                      <Save className="h-2.5 w-2.5" /> {saving ? '保存中' : '保存'}
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="取消编辑"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                )}
                <a
                  href={downloadUrl(file.path)}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  download
                  title="下载文件"
                >
                  <Download className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto bg-[#0c0d11]">
              {file.binary ? (
                <div className="p-4 text-[11px] text-muted-foreground">
                  二进制产物（如 `.docx` / `.pptx` / 图片），请点击右上角下载图标在本地打开。
                </div>
              ) : editing ? (
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key.toLowerCase() === 's' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault()
                      saveEdit()
                    }
                  }}
                  spellCheck={false}
                  className="h-full w-full resize-none bg-[#0c0d11] p-3 font-mono text-[11.5px] leading-relaxed text-zinc-200 outline-none"
                />
              ) : langOf(file.path) ? (
                <SyntaxHighlighter
                  language={langOf(file.path)}
                  style={oneDark}
                  showLineNumbers
                  lineNumberStyle={{ minWidth: '2.25em', paddingRight: '1em', color: '#4b5060', userSelect: 'none' }}
                  customStyle={{
                    margin: 0,
                    background: 'transparent',
                    fontSize: '11.5px',
                    lineHeight: '1.6',
                    padding: '10px 12px',
                  }}
                  codeTagProps={{ style: { fontFamily: 'var(--font-geist-mono), monospace' } }}
                >
                  {file.content}
                </SyntaxHighlighter>
              ) : (
                <pre className="p-3 font-mono text-[11.5px] leading-relaxed text-zinc-300">{file.content}</pre>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 p-6 text-center text-muted-foreground">
            <FileCode2 className="h-6 w-6 opacity-30" />
            <p className="text-xs">选择上方任意文件查看或实时编辑</p>
            <p className="font-mono text-[10px] opacity-60">支持语法高亮 · ⌘S 沙箱写入 · 原始产物下载</p>
          </div>
        )}
      </div>
    </div>
  )
}

function FileTreeNode({
  nodes,
  onOpen,
  activePath,
  depth = 0,
}: {
  nodes: FileNode[]
  onOpen: (path: string) => void
  activePath: string | null
  depth?: number
}) {
  return (
    <ul className="space-y-0.5">
      {nodes.map((n) =>
        n.type === 'dir' ? (
          <DirNode key={n.path} node={n} onOpen={onOpen} activePath={activePath} depth={depth} />
        ) : (
          <li key={n.path}>
            <button
              onClick={() => onOpen(n.path)}
              style={{ paddingLeft: 8 + depth * 12 }}
              className={`group flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left transition-colors ${
                activePath === n.path
                  ? 'bg-blue-500/12 font-medium text-blue-400'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <FileCode2 className="h-3 w-3 shrink-0 opacity-70" />
              <span className="truncate font-mono text-[11px]">{n.name}</span>
              {n.size != null && (
                <span className="ml-auto shrink-0 font-mono text-[9px] opacity-50 tabular-nums">
                  {fmtSize(n.size)}
                </span>
              )}
            </button>
          </li>
        ),
      )}
    </ul>
  )
}

function DirNode({
  node,
  onOpen,
  activePath,
  depth,
}: {
  node: FileNode
  onOpen: (path: string) => void
  activePath: string | null
  depth: number
}) {
  const [open, setOpen] = useState(true)
  return (
    <li>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{ paddingLeft: 8 + depth * 12 }}
        className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-expanded={open}
      >
        {open ? (
          <FolderOpen className="h-3 w-3 shrink-0 text-amber-500/80" />
        ) : (
          <Folder className="h-3 w-3 shrink-0 text-amber-500/80" />
        )}
        <span className="truncate font-mono text-[11px]">{node.name}</span>
      </button>
      {open && node.children && (
        <FileTreeNode nodes={node.children} onOpen={onOpen} activePath={activePath} depth={depth + 1} />
      )}
    </li>
  )
}
