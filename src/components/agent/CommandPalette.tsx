'use client'

import { useEffect } from 'react'
import {
  Activity,
  Brain,
  FolderCode,
  FlaskConical,
  Moon,
  Play,
  Plus,
  ScanSearch,
  Shield,
  Sun,
  Zap,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import type { PermissionModeUI, SessionInfo } from './types'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessions: SessionInfo[]
  onNewSession: () => void
  onOpenSession: (id: string) => void
  onRunDemoReplay: () => void
  onSetPermission: (mode: PermissionModeUI) => void
  onToggleThinking: () => void
  onToggleReasoning: () => void
  onSelectTab: (tab: 'files' | 'review' | 'traces' | 'eval') => void
  deepThinking: boolean
  showReasoning: boolean
}

export function CommandPalette({
  open,
  onOpenChange,
  sessions,
  onNewSession,
  onOpenSession,
  onRunDemoReplay,
  onSetPermission,
  onToggleThinking,
  onToggleReasoning,
  onSelectTab,
  deepThinking,
  showReasoning,
}: CommandPaletteProps) {
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  const act = (fn: () => void) => {
    onOpenChange(false)
    fn()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="DevMate 命令面板"
      description="快速切换会话、权限模式、检查面板或回放演示"
    >
      <CommandInput placeholder="输入命令、搜索会话或切换工作台面板…" />
      <CommandList>
        <CommandEmpty>未找到匹配的命令</CommandEmpty>

        <CommandGroup heading="工作流操作">
          <CommandItem onSelect={() => act(onNewSession)}>
            <Plus className="h-3.5 w-3.5" />
            <span>新建编码任务</span>
            <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => act(onRunDemoReplay)}>
            <Play className="h-3.5 w-3.5 text-blue-500" />
            <span>运行交互式轨迹回放示例（无需 API Key）</span>
          </CommandItem>
          <CommandItem onSelect={() => act(onToggleThinking)}>
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            <span>切换思考深度：当前为{deepThinking ? '深度思考' : '快速模式'}</span>
          </CommandItem>
          <CommandItem onSelect={() => act(onToggleReasoning)}>
            <Brain className="h-3.5 w-3.5 text-violet-500" />
            <span>{showReasoning ? '隐藏推理链过程' : '显示推理链过程'}</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="权限护栏模式">
          {(
            [
              ['default', '标准审批（写文件与命令需人工确认）'],
              ['acceptEdits', '自动接受编辑（仅命令执行需确认）'],
              ['plan', '只读规划模式（禁止一切写入）'],
              ['bypassPermissions', '全放行模式（仅限隔离沙箱）'],
            ] as [PermissionModeUI, string][]
          ).map(([mode, label]) => (
            <CommandItem key={mode} onSelect={() => act(() => onSetPermission(mode))}>
              <Shield className="h-3.5 w-3.5" />
              <span>{label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="检查器面板">
          <CommandItem onSelect={() => act(() => onSelectTab('files'))}>
            <FolderCode className="h-3.5 w-3.5" />
            <span>切换到 工作区文件与编辑器</span>
          </CommandItem>
          <CommandItem onSelect={() => act(() => onSelectTab('review'))}>
            <ScanSearch className="h-3.5 w-3.5" />
            <span>切换到 代码变更评审</span>
          </CommandItem>
          <CommandItem onSelect={() => act(() => onSelectTab('traces'))}>
            <Activity className="h-3.5 w-3.5" />
            <span>切换到 轨迹瀑布流观测台</span>
          </CommandItem>
          <CommandItem onSelect={() => act(() => onSelectTab('eval'))}>
            <FlaskConical className="h-3.5 w-3.5" />
            <span>切换到 自动化基准评测</span>
          </CommandItem>
          <CommandItem
            onSelect={() => act(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))}
          >
            {resolvedTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>切换外观主题（当前：{resolvedTheme === 'dark' ? '暗黑曜石' : '极简浅灰'}）</span>
          </CommandItem>
        </CommandGroup>

        {sessions.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="历史会话">
              {sessions.slice(0, 8).map((s) => (
                <CommandItem key={s.id} onSelect={() => act(() => onOpenSession(s.id))}>
                  <span className="truncate">{s.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  )
}
