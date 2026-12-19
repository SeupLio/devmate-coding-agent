# 事实清单（Single Source of Truth）

> 本文件是仓库数字与状态的**唯一事实来源**。README、docs 与简历表述中的数字以本文件为准；
> 变更代码后请先跑下面的核对命令，再同步本文件与 README。
> 最近核对：**2026-12-19**（Windows 11 / Node 22 / bun 1.4.2）。

## 1. 规模与质量

| 事实 | 当前值 | 核对方式 |
|---|---|---|
| 内置工具数 | **18 个** | `grep -c "name: '" src/lib/agent/tools.ts` |
| 单元测试数 | **214 条**，全部通过 | `bun test tests/agent.test.ts` |
| 类型检查 | 通过 | `bun run typecheck` |
| 端到端自检 | 57 项断言 | `bun run e2e` |
| Agent 核心代码 | 约 5,000 行（`src/lib/agent/`） | `wc -l src/lib/agent/*.ts` |
| CI | **提供了 CI 配置（`docs/ci.yml`），尚未在 GitHub Actions 启用** | 见 `docs/ci.yml` 文件头；本地已验证：`bun run typecheck && bun test tests/agent.test.ts && bun run build` 全部通过（2026-12-19） |

### 18 个内置工具（`src/lib/agent/tools.ts`）

`list_files` / `read_file` / `edit_file` / `multi_edit` / `write_file` / `glob` / `grep` /
`search_ast` / `search_semantic` / `run_command` / `run_tests` / `git_operation` /
`generate_docx` / `generate_pptx` / `todo_write` / `task` / `review_diff` / `search_knowledge`

> 外部 MCP 工具在运行时动态发现（`mcp__<server>__<tool>`），不计入上述 18 个内置工具。

## 2. 评测结果与边界（每个数字都要能回答“不能说明什么”）

| 指标 | 结果 | 样本与条件 | 不能说明什么 |
|---|---|---|---|
| 自建常规任务集 | 4/4（100%） | 单文件 mathutils，强模型 | 任务太简单、区分度不足；不能证明 Agent 能力强 |
| 自建 held-out 集 | 4/4（100%） | 单文件 stringutils，预置失败测试 | 样本仅 4 个，不能代表泛化 |
| 自建难任务集 | 3/3（100%） | 多文件 hard-project，需环境反馈 | 仅 3 个自制任务，不能对标 SWE-bench |
| 评测灵敏度 | 11/11 变异体检出 | 删测试 / 删断言 / 伪造期望值 / 逻辑退化 | 证明“评测不过松”，不证明模型能力 |
| BFCL v4 适配 | 75.0%（150/200） | 自建适配与判分器，`qwen3.8-max`，200 题子集 | **不是官方榜单成绩**；prompt/解码/通道与官方不同 |
| Aider polyglot（JS） | 93.9%（46/49） | Exercism JavaScript 49 题，`jest` 判分 | 仅 JavaScript 子集，不代表全部语言/真实工业仓库 |
| 真实修复任务基准 | 6 条任务（2 个开源库） | 真实修复提交推导 FAIL_TO_PASS/PASS_TO_PASS | 样本仅 6 条，无统计显著性，不是 SWE-bench |
| 自建电商评测 | 回归集全对；挑战集 3 处已知边界失败 | 24 条回归 + 10 条挑战（合成数据） | 不是真实业务数据，无业务效果指标 |

## 3. 安全边界

| 项 | 当前状态 |
|---|---|
| 默认执行模式 | `local`：宿主进程内执行；有路径校验、命令白名单、最小环境变量、超时强杀；**不是安全边界** |
| 容器模式 | 可选：`DEVMATE_SANDBOX=container`；禁网、只读根、capability 全丢、内存/CPU/进程数/文件描述符上限、只挂载当前会话目录；容器不可用时 **fail-closed** |
| 路径保护 | `..` / 绝对路径 / 符号链接逃逸均拒绝（realpath 校验） |
| 环境变量 | 子进程只继承最小环境变量，不继承宿主 API key 等密钥 |
| 敏感文件 | `.env*` / `*.pem` / `id_rsa` / `.aws/` / `.ssh/` / `credentials.*` 等硬拦截 |
| 审批 | `ask` 时挂起等待人工决定，超时按拒绝；审计日志 |
| 已验证 | 单元测试覆盖：路径逃逸、符号链接、环境变量不泄漏、容器参数构造、容器不可用 fail-closed |
| 未验证 | 真实 Docker 守护进程上的端到端容器执行（开发机 Docker daemon 未启动）；公网多租户部署 |

## 4. 文档口径约定

- 单元测试数量只写 **214 条**（2026-12-19 核对）；历史快照（如 2026-09-26 的 53 条）必须标注日期，不能当作当前值。
- 内置工具数量只写 **18 个**；架构图、目录树、特性表不得再出现 9 / 13 / 15 等旧值。
- CI 只写“**配置已提供（`docs/ci.yml`），尚未在 GitHub Actions 启用**”；不得写“CI 持续通过”或指向 `.github/workflows/ci.yml`。
- 外部基准必须带“自建适配 / 子集 / 非官方榜单”限定；自建任务集不得与公开基准混写。
- 修改 README 后运行 `bun test tests/agent.test.ts`，其中“文档口径一致性”测试会拦住旧数字回潮。
