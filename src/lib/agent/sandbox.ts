/**
 * 沙箱执行模式：本地（默认）与容器（可选，真正的隔离边界）。
 *
 * 设计原则：
 *  - 默认本地模式只做「路径校验 + 命令白名单 + 最小环境变量」，它**不是**安全边界；
 *  - 设置 DEVMATE_SANDBOX=container 后，命令通过 Docker 在独立容器内执行：
 *    只挂载当前会话目录到 /workspace，禁网、只读根文件系统、丢弃全部 capability、
 *    限制内存 / CPU / 进程数 / 文件描述符；
 *  - 容器模式不可用时 **fail-closed**（返回错误，绝不静默回退到宿主执行）。
 */
import os from 'node:os'

export type SandboxMode = 'local' | 'container'

export const DEFAULT_SANDBOX_IMAGE = 'node:22'
export const CONTAINER_WORKDIR = '/workspace'

export function sandboxMode(env: NodeJS.ProcessEnv = process.env): SandboxMode {
  return env.DEVMATE_SANDBOX === 'container' ? 'container' : 'local'
}

export interface ContainerOptions {
  image?: string
  name?: string
  env?: NodeJS.ProcessEnv
}

/**
 * 构造 `docker run ...` 的完整参数（不含 docker 可执行文件本身）。
 *
 * 安全边界由这些参数构成：
 *  - `--network none`：容器内无网络；
 *  - `--read-only` + `--tmpfs /tmp`：根文件系统只读，只有临时目录可写；
 *  - `--cap-drop ALL` + `--security-opt no-new-privileges`：不可提权；
 *  - `--memory/--cpus/--pids-limit/--ulimit`：资源上限；
 *  - 唯一可写挂载是当前会话目录 → `/workspace`。
 */
export function buildContainerCommand(
  sessionDir: string,
  cmd: string[],
  opts: ContainerOptions = {},
): string[] {
  const env = opts.env ?? process.env
  const image = opts.image ?? env.DEVMATE_SANDBOX_IMAGE ?? DEFAULT_SANDBOX_IMAGE
  const name = opts.name ?? `devmate-sandbox-${process.pid}-${Date.now()}`
  const args = [
    'run',
    '--rm',
    '--name',
    name,
    '--network',
    'none',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--pids-limit',
    '128',
    '--memory',
    '512m',
    '--memory-swap',
    '512m',
    '--cpus',
    '1',
    '--ulimit',
    'nofile=256:256',
    '-v',
    `${sessionDir}:${CONTAINER_WORKDIR}:rw`,
    '-w',
    CONTAINER_WORKDIR,
  ]
  // POSIX 上让容器内 uid/gid 与宿主当前用户一致，避免挂载目录读写权限错位；
  // Windows 的 Docker Desktop 由文件共享层处理权限，不传 --user。
  const uid = typeof process.getuid === 'function' ? process.getuid() : undefined
  if (uid !== undefined && os.platform() !== 'win32') {
    const gid = typeof process.getgid === 'function' ? process.getgid() : uid
    args.push('--user', `${uid}:${gid}`)
  }
  args.push(image, ...cmd)
  return args
}
