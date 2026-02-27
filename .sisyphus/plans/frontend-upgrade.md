# 前端大升级 — Preact + Vite + Tailwind CSS

## TL;DR

> **Quick Summary**: 将 kira-provider-bench 的前端从内联 HTML/JS 全面迁移到 Preact + Vite + Tailwind CSS + Chart.js 的现代 SPA 架构，重写全部三个页面，增强交互体验。
> 
> **Deliverables**:
> - Vite + Preact 前端工程（`web/` 目录）
> - 三个页面完整重写：Channels、Test、Trends
> - 顶部导航栏 + 客户端路由
> - Chart.js 图表替换手写 bar chart
> - 拖拽排序、批量操作、搜索筛选、Toast 通知、表单校验
> - 构建脚本：Vite build → 替换 inline.ts → 保持单二进制部署
> 
> **Estimated Effort**: Large
> **Parallel Execution**: YES - 5 waves
> **Critical Path**: Task 1 → Task 2 → Task 5/6 → Task 10-12 → Task 16-18 → Final

---

## Context

### Original Request
用户认为当前应用的交互和 Web 前端效果太差，要求做一次大升级。

### Interview Summary
**Key Discussions**:
- **技术路线**: 选择 Preact（轻量）+ Vite（开发体验）+ Tailwind CSS（样式）+ Chart.js（图表）
- **视觉风格**: 清爽明亮，类似 Linear/Notion 的高级感
- **导航**: 从左侧固定导航改为顶部导航栏
- **交互增强**: 页面切换动画、loading 状态、拖拽排序、批量操作、搜索筛选、Toast 通知、表单校验
- **构建策略**: Vite 构建后替换 inline.ts，保持单二进制部署
- **响应式**: 基础响应式，小屏可用
- **语言**: 仅中文
- **测试**: 不写前端测试，靠 agent QA 场景验证

**Research Findings**:
- 当前 UI 通过 `src/ui/inline.ts` 用 Bun 的 `import with { type: "text" }` 编译时嵌入 HTML
- router.ts 有 4 个 HTML 路由（/, /channels, /test, /trends）和完整的 REST API + SSE
- 后端 API 设计合理，前端可直接对接，无需大改

### Metis Review
**Identified Gaps** (addressed):
- SSE 重连机制：前端需处理断线重连
- 拖拽排序需要后端排序字段支持（可能需要小幅 API 调整）
- SPA 模式下 404 处理：router.ts 需要 fallback 到 index.html
- 构建产物嵌入方式需要明确的脚本

---

## Work Objectives

### Core Objective
将前端从内联 HTML/JS 迁移到 Preact SPA，提供流畅、现代、美观的用户体验。

### Concrete Deliverables
- `web/` 目录：完整的 Vite + Preact 前端工程
- 重写的三个页面 + 首页 Dashboard
- 顶部导航组件 + 客户端路由
- 通用组件库（Table、Modal、Toast、Form、DragList）
- Chart.js 图表组件
- 构建脚本 `scripts/build-frontend.ts`
- 更新的 `src/ui/inline.ts`（嵌入 SPA 产物）
- 更新的 `src/router.ts`（SPA fallback）

### Definition of Done
- [x] `bun run build:web` 成功构建前端
- [x] `bun run build` 成功编译含前端的单二进制
- [x] 所有页面功能与原版一致且交互增强
- [x] 顶部导航 + 客户端路由无全页刷新
- [x] Chart.js 图表正常渲染带动画
- [x] 拖拽排序功能正常
- [x] 基础响应式在 768px 宽度下可用

### Must Have
- Preact + Vite + Tailwind CSS 技术栈
- 三个页面完整功能重写
- 顶部导航栏 + 客户端路由
- Chart.js 替换手写图表
- 拖拽排序（测试用例 + Channel 列表）
- 批量操作、搜索筛选、Toast 通知、表单校验
- 构建后嵌入 inline.ts 保持单二进制部署
- SSE 实时进度展示（含断线重连）

### Must NOT Have (Guardrails)
- 不引入 React（用 Preact，不要 preact/compat 之外的 React 依赖）
- 不引入重量级状态管理（Redux/MobX），用 Preact signals 或简单 context
- 不做多语言/i18n
- 不做用户认证/权限
- 不大改后端 API（小幅调整如排序字段可以）
- 不过度抽象（不要 design system、不要 monorepo）
- 不加 SSR/SSG
- 不写 JSDoc 注释墙
- CSS 不用 CSS-in-JS（用 Tailwind）

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES (bun:test)
- **Automated tests**: NO — 不写前端测试
- **Agent-Executed QA**: ALWAYS — 每个任务都有 Playwright QA 场景

### QA Policy
每个任务 MUST 包含 agent-executed QA 场景。
Evidence 保存到 `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`。

- **Frontend/UI**: Playwright — 导航、交互、断言 DOM、截图
- **Build**: Bash — 运行构建命令、验证产物
- **API**: Bash (curl) — 验证 API 响应

---

<!-- APPEND_EXECUTION -->

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (工程搭建 — 立即开始):
└── Task 1: Vite + Preact 工程脚手架 [quick]

Wave 2 (基础设施 — Task 1 后, 3 parallel):
├── Task 2: Tailwind CSS + 设计 Token [visual-engineering]
├── Task 3: API 客户端 + 类型定义 [quick]
└── Task 4: 通用 UI 组件库 [visual-engineering]

Wave 3 (布局 + 路由 — Wave 2 后):
└── Task 5: 布局组件 + 顶部导航 + 路由 [visual-engineering]

Wave 4 (页面重写 — Wave 3 后, 4 parallel):
├── Task 6: Channels 页面 [visual-engineering]
├── Task 7: Test 页面 - 配置与执行 [visual-engineering]
├── Task 8: Test 页面 - 报告展示 [visual-engineering]
└── Task 9: Trends 页面 + Chart.js [visual-engineering]

Wave 5 (交互增强 — Wave 4 后, 2 parallel):
├── Task 10: 拖拽排序功能 [unspecified-high]
└── Task 11: 用例管理增强 [visual-engineering]

Wave 6 (适配 + 集成 — Wave 5 后):
├── Task 12: 响应式适配 [visual-engineering]
├── Task 13: 后端 SPA 适配 [unspecified-high]
├── Task 14: 构建嵌入脚本 [quick]
└── Task 15: 端到端集成验证 [deep]

Wave 7 (打磨 — Wave 6 后):
└── Task 16: 视觉打磨 + 动画细节 [visual-engineering]

Wave FINAL (验证 — 全部完成后, 4 parallel):
├── Task F1: Plan compliance audit (oracle)
├── Task F2: Code quality review (unspecified-high)
├── Task F3: Real manual QA — Playwright (unspecified-high)
└── Task F4: Scope fidelity check (deep)

Critical Path: T1 → T2/3/4 → T5 → T6/7/8/9 → T10/11 → T13 → T14 → T15 → T16 → F1-F4
Parallel Speedup: ~60% faster than sequential
Max Concurrent: 4 (Wave 4)
```

### Dependency Matrix

| Task | Depends On | Blocks |
|------|-----------|--------|
| 1 | — | 2,3,4 |
| 2 | 1 | 5,6,7,8,9,12,16 |
| 3 | 1 | 5,6,7,8,9 |
| 4 | 1 | 5,6,7,8,9 |
| 5 | 1,2,4 | 6,7,8,9,13 |
| 6 | 2,3,4,5 | 10,14,16 |
| 7 | 2,3,4,5 | 8,9,10,11,14,16 |
| 8 | 2,3,4,5 | 14,16 |
| 9 | 2,3,4,5 | 14,16 |
| 10 | 6,7 | 14,16 |
| 11 | 7 | 14,16 |
| 12 | 6,7,8,9 | 14,16 |
| 13 | 5 | 14,15,16 |
| 14 | 12,13 | 15,16 |
| 15 | 14 | 16, F1-F4 |
| 16 | 15 | F1-F4 |

### Agent Dispatch Summary

- **Wave 1**: 1 task — T1 `quick`
- **Wave 2**: 3 tasks — T2 `visual-engineering`, T3 `quick`, T4 `visual-engineering`
- **Wave 3**: 1 task — T5 `visual-engineering`
- **Wave 4**: 4 tasks — T6 `visual-engineering`, T7 `visual-engineering`, T8 `visual-engineering`, T9 `visual-engineering`
- **Wave 5**: 2 tasks — T10 `unspecified-high`, T11 `visual-engineering`
- **Wave 6**: 4 tasks — T12 `visual-engineering`, T13 `unspecified-high`, T14 `quick`, T15 `deep`
- **Wave 7**: 1 task — T16 `visual-engineering`
- **FINAL**: 4 tasks — F1 `oracle`, F2 `unspecified-high`, F3 `unspecified-high`, F4 `deep`

---

## TODOs

---

<!-- APPEND_TODOS -->

- [x] 1. Vite + Preact 工程脚手架

  **What to do**:
  - 在项目根目录创建 `web/` 目录
  - 初始化 Vite 项目：`bun create vite web --template preact-ts`
  - 配置 `web/vite.config.ts`：设置 base、build output 到 `web/dist/`
  - 配置 `web/tsconfig.json`：strict mode、path alias `@/` → `src/`
  - 创建基础目录结构：
    ```
    web/src/
    ├── main.tsx          # 入口
    ├── app.tsx           # 根组件 + 路由
    ├── index.css         # Tailwind 入口
    ├── api/              # API 客户端
    ├── components/       # 通用组件
    ├── pages/            # 页面组件
    ├── hooks/            # 自定义 hooks
    └── utils/            # 工具函数
    ```
  - 添加 `web/index.html` 入口 HTML
  - 验证 `cd web && bun install && bun run dev` 能启动

  **Must NOT do**:
  - 不要安装 React（用 Preact）
  - 不要添加状态管理库（Redux/Zustand 等）
  - 不要添加 CSS-in-JS 库

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []
  - Reason: 纯脚手架搭建，命令行操作为主

  **Parallelization**:
  - **Can Run In Parallel**: NO（Wave 1 起点）
  - **Parallel Group**: Wave 1
  - **Blocks**: Tasks 2,3,4,5,6,7,8
  - **Blocked By**: None

  **References**:
  - `package.json` — 当前项目依赖结构，确认无冲突
  - `tsconfig.json` — 参考现有 TS 配置风格（strict、path alias）
  - `src/ui/inline.ts` — 了解当前嵌入方式，后续 Task 15 会替换

  **Acceptance Criteria**:
  - [ ] `web/` 目录存在且包含完整 Vite+Preact 项目
  - [ ] `cd web && bun install` 成功
  - [ ] `cd web && bun run build` 生成 `web/dist/index.html`

  **QA Scenarios**:
  ```
  Scenario: Vite dev server 启动
    Tool: Bash
    Preconditions: web/ 目录已创建
    Steps:
      1. cd web && bun install
      2. bun run build
      3. ls dist/index.html dist/assets/
    Expected Result: dist/index.html 存在，dist/assets/ 下有 .js 和 .css 文件
    Failure Indicators: build 命令报错或 dist/ 为空
    Evidence: .sisyphus/evidence/task-1-vite-build.txt
  ```

  **Commit**: YES
  - Message: `feat(web): scaffold Vite + Preact project`
  - Files: `web/*`
  - Pre-commit: `cd web && bun run build`

- [x] 2. Tailwind CSS + 设计 Token 配置
  **What to do**:
  - 安装 Tailwind CSS v4 + @tailwindcss/vite 插件
  - 配置 `web/src/index.css` 引入 Tailwind：`@import "tailwindcss"`
  - 在 `web/src/index.css` 中定义设计 Token（CSS 变量 + Tailwind @theme）：
    - 主色调：蓝色系（类似 Linear）
    - 背景色：纯白 + 浅灰
    - 文字色：深灰层级（标题/正文/辅助）
    - 圆角：统一 8px
    - 阴影：轻柔阴影（sm/md/lg 三级）
    - 间距：基于 4px 网格
    - 过渡动画：统一 150ms ease
  - 创建 `web/src/styles/animations.css`：页面切换、fade-in、slide-up 动画类
  - 验证 Tailwind 类在组件中生效
  **Must NOT do**:
  - 不要用 Tailwind v3 的 tailwind.config.js 方式（用 v4 CSS-first 配置）
  - 不要引入额外 CSS 框架（如 DaisyUI）
  - 不要写大量自定义 CSS（优先用 Tailwind 工具类）
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: []
  - Reason: 设计 Token 和视觉风格定义，需要审美判断
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 3,4 并行）
  - **Parallel Group**: Wave 1
  - **Blocks**: Tasks 5,6,9,10,11,12,13,16,17
  - **Blocked By**: Task 1
  **References**:
  - `src/ui/channels.html` — 当前 CSS 变量定义（--primary-color 等），参考现有配色
  - Tailwind CSS v4 官方文档 — @theme 配置语法
  **Acceptance Criteria**:
  - [ ] `web/src/index.css` 包含完整 Tailwind @theme 定义
  - [ ] `web/src/styles/animations.css` 包含页面切换动画
  - [ ] `cd web && bun run build` 成功，产物 CSS 包含 Tailwind 工具类
  **QA Scenarios**:
  ```
  Scenario: Tailwind 类正确编译
    Tool: Bash
    Steps:
      1. cd web && bun run build
      2. grep -l 'background-color' dist/assets/*.css
    Expected Result: CSS 产物中包含 Tailwind 生成的样式
    Evidence: .sisyphus/evidence/task-2-tailwind-build.txt
  ```
  **Commit**: YES
  - Message: `feat(web): configure Tailwind CSS v4 with design tokens`
  - Files: `web/src/index.css, web/src/styles/`

- [x] 3. API 客户端层 + TypeScript 类型定义
  **What to do**:
  - 创建 `web/src/api/client.ts`：封装 fetch 请求（GET/POST/PUT/DELETE）
    - 统一错误处理：非 2xx 抛出带 status + message 的 ApiError
    - 统一 JSON 解析
    - 支持 SSE 连接（用于测试进度）
  - 创建 `web/src/api/channels.ts`：Channel CRUD API
  - 创建 `web/src/api/cases.ts`：Case 列表 + 导入 API
  - 创建 `web/src/api/assemblies.ts`：Assembly 列表 + 导入 API
  - 创建 `web/src/api/test-runs.ts`：创建测试 + SSE 进度 + 报告 API
  - 创建 `web/src/api/trends.ts`：趋势数据 API
  - 创建 `web/src/types/index.ts`：所有共享类型定义
    - Channel, Assembly, TestCase, TestRun, TestConfig
    - ProgressEvent, Report, TrendData
    - 参考后端已有类型，保持一致
  **Must NOT do**:
  - 不要用 axios 或其他 HTTP 库（用原生 fetch）
  - 不要引入 GraphQL 或 tRPC
  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []
  - Reason: 类型定义 + fetch 封装，逻辑简单明确
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 2,4 并行）
  - **Parallel Group**: Wave 1
  - **Blocks**: Tasks 5,6,7,8,9,10,11,12,13,14
  - **Blocked By**: Task 1
  **References**:
  - `src/router.ts` — 所有 API 端点定义，请求/响应格式
  - `src/channels.ts` — Channel 类型（id, name, baseUrl, apiKey, model 等）
  - `src/cases.ts` — TestCase 类型
  - `src/assemblies.ts` — Assembly 类型
  - `src/test-config.ts` — TestConfig 接口
  - `src/engine/orchestrator.ts` — ProgressEvent 类型和 SSE 格式
  - `src/engine/metrics.ts` — 指标结果类型
  **Acceptance Criteria**:
  - [ ] `web/src/types/index.ts` 包含所有共享类型
  - [ ] `web/src/api/` 下 6 个文件完整封装所有 API
  - [ ] `cd web && bunx tsc --noEmit` 无类型错误
  **QA Scenarios**:
  ```
  Scenario: API 客户端类型检查
    Tool: Bash
    Steps:
      1. cd web && bunx tsc --noEmit
    Expected Result: 零错误退出
    Evidence: .sisyphus/evidence/task-3-typecheck.txt
  ```
  **Commit**: YES
  - Message: `feat(web): add API client layer and shared types`
  - Files: `web/src/api/*, web/src/types/*`
- [x] 4. 通用 UI 组件库
  **What to do**:
  - 创建 `web/src/components/` 下的基础组件：
    - `Button.tsx` — 主要/次要/危险/幽灵变体，支持 loading
    - `Input.tsx` — 文本输入，支持校验错误显示
    - `Select.tsx` — 下拉选择，支持多选
    - `Modal.tsx` — 模态弹窗，标题/内容/底部操作栏
    - `Toast.tsx` + `useToast.ts` — Toast 通知系统
    - `Table.tsx` — 数据表格，支持排序、多选、空状态
    - `Card.tsx` — 卡片容器
    - `Badge.tsx` — 状态标签（成功/失败/进行中）
    - `SearchInput.tsx` — 带 debounce 的搜索输入框
    - `EmptyState.tsx` — 空数据占位
    - `Loading.tsx` — spinner + skeleton
    - `Tabs.tsx` — 选项卡切换
    - `ProgressBar.tsx` — 进度条
  - 用 Tailwind 工具类实现，风格统一清爽明亮
  **Must NOT do**:
  - 不要引入组件库（Headless UI、Radix 等）
  - 不要过度抽象，保持简单直接
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: []
  - Reason: UI 组件需要视觉审美和交互细节
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 2,3 并行）
  - **Parallel Group**: Wave 1
  - **Blocks**: Tasks 5,6,7,8,9,10,11,12,13,14
  - **Blocked By**: Task 1
  **References**:
  - `src/ui/channels.html` — 当前按钮/表单/表格/模态框 HTML 结构
  - `src/ui/test.html` — 进度条、报告卡片当前实现
  - `src/ui/trends.html` — 表格和筛选器当前实现
  **Acceptance Criteria**:
  - [ ] 15 个组件文件存在且导出正确
  - [ ] `cd web && bunx tsc --noEmit` 无类型错误
  **QA Scenarios**:
  ```
  Scenario: 组件库类型检查
    Tool: Bash
    Steps:
      1. cd web && bunx tsc --noEmit
      2. ls src/components/*.tsx | wc -l
    Expected Result: tsc 无错误，组件文件数 >= 15
    Evidence: .sisyphus/evidence/task-4-components.txt
  ```
  **Commit**: YES
  - Message: `feat(web): add shared UI component library`
  - Files: `web/src/components/*`
- [x] 5. 布局组件 + 顶部导航 + 路由配置
  **What to do**:
  - 创建 `web/src/components/Layout.tsx`：
    - 顶部导航栏：logo + 导航链接（测试、Channel、趋势）+ 当前页面高亮
    - 主内容区域：居中布局，max-width 约束
    - 页面切换动画：fade + slide 过渡
  - 配置 `web/src/app.tsx` 路由：
    - `/` → 重定向到 `/test`
    - `/test` → TestPage
    - `/channels` → ChannelsPage
    - `/trends` → TrendsPage
    - 用 preact-router 实现客户端路由
  - 创建页面占位组件（空壳）：
    - `web/src/pages/TestPage.tsx`
    - `web/src/pages/ChannelsPage.tsx`
    - `web/src/pages/TrendsPage.tsx`
  **Must NOT do**:
  - 不要用左侧导航（已确认用顶部导航）
  - 不要实现页面内容（只做布局壳 + 路由）
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: []
  - Reason: 导航栏设计和页面过渡动画需要视觉判断
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2
  - **Blocks**: Tasks 6,7,8,9,10,11,12,13,14
  - **Blocked By**: Tasks 1,2,4
  **References**:
  - `src/ui/channels.html` — 当前左侧导航 HTML 结构，提取导航项
  - `src/router.ts:129-132` — 当前 HTML 路由定义
  - preact-router 文档 — 路由配置语法
  **Acceptance Criteria**:
  - [ ] 顶部导航栏渲染正确，包含 3 个导航链接
  - [ ] 路由切换无页面刷新
  - [ ] `cd web && bun run build` 成功
  **QA Scenarios**:
  ```
  Scenario: SPA 路由切换
    Tool: Playwright
    Steps:
      1. 导航到 http://localhost:3000/
      2. 点击导航栏 "Channel" 链接
      3. 检查 URL 变为 /channels
      4. 点击 "测试" 链接
      5. 检查 URL 变为 /test
    Expected: 无页面刷新，URL 正确切换
    Evidence: .sisyphus/evidence/task-5-routing.png
  ```
  **Commit**: YES
  - Message: `feat(web): add layout, top nav, and routing`
  - Files: `web/src/components/Layout.tsx, web/src/app.tsx, web/src/pages/*`
- [x] 6. Channels 页面完整实现
  **What to do**:
  - 实现 `web/src/pages/ChannelsPage.tsx`：
    - Channel 列表：卡片式布局，显示 name/baseUrl/model/状态
    - 搜索筛选：按名称搜索，debounce 300ms
    - 新建/编辑 Channel：Modal 表单，字段校验（name/baseUrl 必填）
    - 批量操作：多选 + 批量删除
    - 拖拽排序：支持拖拽调整 Channel 顺序
    - 单个删除：点击删除按钮直接删除（无确认弹窗）
    - 导入 Assembly：文件上传 + 解析反馈
    - 空状态：无 Channel 时显示引导提示
    - Loading 状态：骨架屏加载
  - 创建 `web/src/hooks/useChannels.ts`：
    - 封装 Channel CRUD 状态管理
    - loading/error 状态处理
    - 乐观更新（先更新 UI，失败回滚）
  **Must NOT do**:
  - 不要加确认弹窗（用户明确不要）
  - 不要改后端 API
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 页面实现需要视觉审美，Playwright 用于 QA
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 7,8 并行）
  - **Parallel Group**: Wave 3
  - **Blocks**: Task 14,16
  - **Blocked By**: Tasks 2,3,4,5
  **References**:
  - `src/ui/channels.html` — 当前完整实现，提取所有功能需求
  - `src/channels.ts` — Channel CRUD 后端逻辑，了解数据结构
  - `src/router.ts:14-50` — Channel API 端点定义
  - `web/src/api/channels.ts` — Task 3 创建的 API 客户端
  - `web/src/components/` — Task 4 创建的通用组件
  **Acceptance Criteria**:
  - [ ] Channel 列表正确加载并显示
  - [ ] 新建/编辑/删除 Channel 功能正常
  - [ ] 搜索筛选实时生效
  - [ ] 拖拽排序可用
  - [ ] 批量删除可用
  **QA Scenarios**:
  ```
  Scenario: Channel CRUD 完整流程
    Tool: Playwright
    Steps:
      1. 导航到 /channels
      2. 点击 "新建 Channel" 按钮
      3. 填写表单：name="Test Provider", baseUrl="http://localhost:8080"
      4. 点击保存
      5. 验证列表中出现 "Test Provider" 卡片
      6. 点击该卡片的编辑按钮，修改 name 为 "Updated Provider"
      7. 保存并验证列表更新
      8. 点击删除按钮，验证卡片消失
    Expected: CRUD 全流程顺畅，Toast 通知正确弹出
    Evidence: .sisyphus/evidence/task-6-channels-crud.png

  Scenario: 搜索筛选
    Tool: Playwright
    Steps:
      1. 在搜索框输入 "Test"
      2. 验证列表只显示名称包含 "Test" 的 Channel
      3. 清空搜索框，验证所有 Channel 重新显示
    Expected: 筛选实时生效，无延迟感
    Evidence: .sisyphus/evidence/task-6-channels-search.png
  ```
  **Commit**: YES
  - Message: `feat(web): implement Channels page`
  - Files: `web/src/pages/ChannelsPage.tsx, web/src/hooks/useChannels.ts`
- [x] 7. Test 页面 - 配置与执行
  **What to do**:
  - 实现 `web/src/pages/TestPage.tsx`：
    - 测试配置区域：
      - Assembly 选择器（下拉）
      - Channel 多选器（勾选卡片）
      - 测试用例列表（可搜索、拖拽排序、批量选择）
      - 参数配置：concurrentRequests、maxRetries、timeout 等
    - 执行控制：
      - "开始测试" 按钮（表单校验通过后可点）
      - 执行中显示实时进度（SSE 连接）
      - 进度条 + 当前状态文字 + 已完成/总数
      - 每个 Channel 的独立进度显示
    - 表单校验：
      - 至少选择 1 个 Channel
      - 至少有 1 个测试用例
      - 校验失败显示具体错误信息
  - 创建 `web/src/hooks/useTestRun.ts`：
    - 管理测试执行状态（idle/running/done）
    - SSE 连接管理（连接/断开/重连）
    - 进度事件解析和状态更新
  **Must NOT do**:
  - 不要实现报告显示（Task 8 负责）
  - 不要改后端 SSE 实现
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 复杂表单交互 + 实时进度显示
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 6,8 并行）
  - **Parallel Group**: Wave 3
  - **Blocks**: Task 9,14,16
  - **Blocked By**: Tasks 2,3,4,5
  **References**:
  - `src/ui/test.html` — 当前测试页面完整实现
  - `src/test-config.ts` — TestConfig 接口定义
  - `src/engine/orchestrator.ts` — ProgressEvent 类型和 SSE 格式
  - `src/router.ts:80-128` — SSE 端点实现
  - `web/src/api/test-runs.ts` — Task 3 的 API 客户端
  **Acceptance Criteria**:
  - [ ] 测试配置表单完整可用
  - [ ] SSE 进度实时更新
  - [ ] 表单校验正确拦截无效提交
  **QA Scenarios**:
  ```
  Scenario: 测试执行完整流程
    Tool: Playwright
    Steps:
      1. 导航到 /test
      2. 选择 Assembly，勾选 Channel
      3. 点击 "开始测试"
      4. 观察进度条从 0% 到 100%
    Expected: 进度实时更新，无卡顿
    Evidence: .sisyphus/evidence/task-7-test-progress.png
  Scenario: 表单校验
    Tool: Playwright
    Steps:
      1. 不选 Channel，点击 "开始测试"
      2. 验证显示错误提示
    Expected: 表单不提交，错误信息清晰
    Evidence: .sisyphus/evidence/task-7-validation.png
  ```
  **Commit**: YES
  - Message: `feat(web): implement Test page config and execution`
  - Files: `web/src/pages/TestPage.tsx, web/src/hooks/useTestRun.ts`
- [x] 8. Test 页面 - 报告展示
  **What to do**:
  - 在 TestPage 中添加报告展示区域（测试完成后显示）：
    - 总体概览卡片：成功率、平均响应时间、总耗时
    - 每个 Channel 的详细指标卡片：
      - TTFB、总时间、tokens/s、成功率
      - 拒绝率、截断率
    - 每个测试用例的结果表格：
      - 状态标签（成功/失败/拒绝/截断）
      - 响应时间、token 数
      - 可展开查看完整响应文本
    - 支持按 Channel 筛选查看
    - 支持按状态筛选（只看失败/拒绝）
  - 创建 `web/src/components/ReportCard.tsx`：指标卡片组件
  - 创建 `web/src/components/ResultTable.tsx`：结果表格组件
  **Must NOT do**:
  - 不要用 Chart.js（报告用卡片+表格，图表在 Trends 页）
  - 不要改后端报告 API 返回格式
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 数据展示需要视觉设计
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 6,7 并行）
  - **Parallel Group**: Wave 3
  - **Blocks**: Task 14,16
  - **Blocked By**: Tasks 2,3,4,5
  **References**:
  - `src/ui/test.html` — 当前报告渲染逻辑（loadReport 函数）
  - `src/report.ts` — 报告生成逻辑，了解数据结构
  - `src/engine/metrics.ts` — 指标计算结果类型
  - `src/engine/refusal.ts` — 拒绝检测类型（explicit/empty/failure）
  - `src/engine/truncation.ts` — 截断检测类型
  **Acceptance Criteria**:
  - [ ] 测试完成后报告自动显示
  - [ ] 指标卡片数据正确
  - [ ] 结果表格可筛选、可展开
  **QA Scenarios**:
  ```
  Scenario: 报告展示完整性
    Tool: Playwright
    Steps:
      1. 执行一次测试（复用 Task 7 流程）
      2. 等待测试完成
      3. 验证报告区域可见
      4. 检查指标卡片显示成功率、平均响应时间
      5. 点击结果表格中一行，展开查看完整响应
    Expected: 数据完整显示，展开/收起动画流畅
    Evidence: .sisyphus/evidence/task-8-report.png
  ```
  **Commit**: YES
  - Message: `feat(web): implement test report display`
  - Files: `web/src/pages/TestPage.tsx, web/src/components/ReportCard.tsx, web/src/components/ResultTable.tsx`
- [x] 9. Trends 页面 - Chart.js 图表 + 数据表格
  **What to do**:
  - 安装 Chart.js + chartjs-adapter-date-fns
  - 实现 `web/src/pages/TrendsPage.tsx`：
    - 筛选栏：
      - Channel 多选器（勾选要对比的 Channel）
      - 指标选择（成功率/TTFB/响应时间/tokens等）
      - 时间范围（最近 N 次测试）
    - 图表区域：
      - 折线图：多 Channel 对比趋势
      - 柱状图：单次测试各 Channel 对比
      - 支持切换图表类型
      - 动画过渡效果
      - Tooltip 悬浮显示详细数据
    - 数据表格：
      - 图表下方显示原始数据表格
      - 支持排序
  - 创建 `web/src/components/TrendChart.tsx`：Chart.js 封装组件
  - 创建 `web/src/hooks/useTrends.ts`：趋势数据获取和筛选状态
  **Must NOT do**:
  - 不要用 ECharts 或 Recharts（用 Chart.js）
  - 不要实现数据导出功能
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 图表可视化需要视觉判断和动画调优
  **Parallelization**:
  - **Can Run In Parallel**: YES（与 Task 6,7,8 并行）
  - **Parallel Group**: Wave 3
  - **Blocks**: Task 14,16
  - **Blocked By**: Tasks 2,3,4,5
  **References**:
  - `src/ui/trends.html` — 当前趋势页完整实现，提取功能需求
  - `src/trends.ts` — 趋势数据后端逻辑，了解数据结构
  - `src/router.ts` — GET /api/trends 端点参数和响应格式
  - `web/src/api/trends.ts` — Task 3 的 API 客户端
  - Chart.js 官方文档 — Line/Bar chart 配置和动画
  **Acceptance Criteria**:
  - [ ] 图表正确渲染多 Channel 对比数据
  - [ ] 筛选切换后图表动画更新
  - [ ] Tooltip 悬浮显示详细数据
  - [ ] 数据表格与图表数据一致
  **QA Scenarios**:
  ```
  Scenario: 趋势图表渲染
    Tool: Playwright
    Steps:
      1. 导航到 /trends
      2. 勾选 2 个 Channel
      3. 选择指标 "成功率"
      4. 验证 canvas 元素存在（Chart.js 渲染）
      5. 悬浮图表数据点，验证 tooltip 显示
    Expected: 图表流畅渲染，tooltip 数据正确
    Evidence: .sisyphus/evidence/task-9-trends-chart.png
  Scenario: 图表类型切换
    Tool: Playwright
    Steps:
      1. 点击切换为柱状图
      2. 验证图表动画过渡
      3. 切回折线图
    Expected: 切换动画平滑，数据一致
    Evidence: .sisyphus/evidence/task-9-chart-switch.png
  ```
  **Commit**: YES
  - Message: `feat(web): implement Trends page with Chart.js`
  - Files: `web/src/pages/TrendsPage.tsx, web/src/components/TrendChart.tsx, web/src/hooks/useTrends.ts`
- [x] 10. 拖拽排序功能
  **What to do**:
  - 实现轻量级拖拽排序（不引入库，用原生 HTML5 Drag & Drop API）：
  - 创建 `web/src/hooks/useDragSort.ts`：
    - 通用拖拽排序 hook
    - 支持 dragstart/dragover/drop 事件
    - 拖拽时显示占位线/阴影效果
    - 拖拽完成后回调新顺序
  - 集成到 ChannelsPage：Channel 卡片拖拽排序
  - 集成到 TestPage：测试用例列表拖拽排序
  - 拖拽手柄图标（≡ 样式）
  **Must NOT do**:
  - 不要引入 dnd-kit、react-beautiful-dnd 等库
  - 不要在拖拽时发起 API 请求（只在前端排序）
  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
  - **Skills**: [`playwright`]
  - Reason: 拖拽交互逻辑复杂，需要细致的事件处理
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 4
  - **Blocks**: Task 14,16
  - **Blocked By**: Tasks 6,7（需要页面已实现）
  **References**:
  - `web/src/pages/ChannelsPage.tsx` — Task 6 实现的 Channel 列表
  - `web/src/pages/TestPage.tsx` — Task 7 实现的用例列表
  - HTML5 Drag and Drop API 文档
  **Acceptance Criteria**:
  - [ ] Channel 卡片可拖拽排序
  - [ ] 测试用例可拖拽排序
  - [ ] 拖拽时有视觉反馈（占位线/阴影）
  **QA Scenarios**:
  ```
  Scenario: Channel 拖拽排序
    Tool: Playwright
    Steps:
      1. 导航到 /channels
      2. 拖拽第一个 Channel 卡片到第三个位置
      3. 验证顺序已变更
      4. 刷新页面，验证顺序保持（如果持久化）或重置（如果仅前端）
    Expected: 拖拽动画流畅，顺序正确更新
    Evidence: .sisyphus/evidence/task-10-drag-sort.png
  ```
  **Commit**: YES
  - Message: `feat(web): add drag-and-drop sorting`
  - Files: `web/src/hooks/useDragSort.ts, web/src/pages/ChannelsPage.tsx, web/src/pages/TestPage.tsx`
- [x] 11. 用例管理增强（导入 + 批量操作）
  **What to do**:
  - 在 TestPage 中增强测试用例管理：
    - JSONL 文件导入：拖拽上传或点击上传
    - 导入进度显示 + 成功/失败反馈
    - 批量选择：全选/反选 checkbox
    - 批量删除选中用例
    - 搜索筛选：按用例名称/内容搜索
    - 空状态：无用例时显示导入引导
  **Must NOT do**:
  - 不要实现用例编辑功能（只做导入+删除）
  - 不要改后端导入 API
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 文件上传交互 + 批量操作 UI
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 4
  - **Blocks**: Task 14,16
  - **Blocked By**: Task 7
  **References**:
  - `src/ui/test.html` — 当前用例导入实现（importCases 函数）
  - `src/cases.ts` — 用例 CRUD + JSONL 解析后端逻辑
  - `src/router.ts` — POST /api/cases/import 端点
  - `web/src/api/cases.ts` — Task 3 的 API 客户端
  **Acceptance Criteria**:
  - [ ] JSONL 拖拽上传成功
  - [ ] 批量选择 + 删除可用
  - [ ] 搜索筛选实时生效
  **QA Scenarios**:
  ```
  Scenario: JSONL 导入
    Tool: Playwright
    Steps:
      1. 导航到 /test，点击导入按钮，选择 JSONL 文件
      2. 验证导入进度显示，用例列表更新
    Expected: 导入成功，Toast 显示导入数量
    Evidence: .sisyphus/evidence/task-11-import.png
  Scenario: 批量删除
    Tool: Playwright
    Steps:
      1. 勾选全选，点击批量删除
      2. 验证列表清空，显示空状态
    Expected: 所有用例删除，空状态显示
    Evidence: .sisyphus/evidence/task-11-batch-delete.png
  ```
  **Commit**: YES
  - Message: `feat(web): enhance test case management`
  - Files: `web/src/pages/TestPage.tsx`
- [x] 12. 响应式适配
  **What to do**:
  - 为所有页面添加响应式断点：
    - 顶部导航：小屏折叠为汉堡菜单
    - 卡片布局：小屏单列，大屏多列
    - 表格：小屏横向滚动
    - Modal：小屏全屏显示
    - 图表：自适应容器宽度
  - 用 Tailwind 响应式前缀实现（sm:/md:/lg:）
  **Must NOT do**:
  - 不要做专门移动端优化
  - 不要添加触摸手势
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 5
  - **Blocks**: Task 14,16
  - **Blocked By**: Tasks 6,7,8,9
  **References**:
  - `web/src/components/Layout.tsx` — 导航栏组件
  - `web/src/pages/*.tsx` — 所有页面组件
  - Tailwind CSS 响应式设计文档
  **Acceptance Criteria**:
  - [ ] 768px 宽度下所有页面可用
  - [ ] 导航栏小屏折叠正确
  **QA Scenarios**:
  ```
  Scenario: 小屏布局验证
    Tool: Playwright
    Steps:
      1. 设置 viewport 375x812
      2. 导航到 /channels，验证汉堡菜单可见
      3. 导航到 /trends，验证图表自适应
    Expected: 所有内容可见可交互，无溢出
    Evidence: .sisyphus/evidence/task-12-responsive.png
  ```
  **Commit**: YES
  - Message: `feat(web): add responsive layout`
  - Files: `web/src/components/Layout.tsx, web/src/pages/*.tsx`
- [x] 13. 后端 SPA 适配 + 静态文件服务
  **What to do**:
  - 修改 `src/router.ts`：
    - 所有非 /api/ 路径返回 SPA index.html
    - 保持 /api/* 和 SSE 端点不变
    - 添加 /assets/* 静态文件服务（JS/CSS）
    - 设置 Content-Type 和缓存头
  - 修改 `src/ui/inline.ts`：
    - 嵌入 Vite 构建产物（SPA HTML + JS + CSS）
    - 用 Bun `import with { type: "text" }` 嵌入
  - 删除旧 HTML：channels.html、test.html、trends.html
  **Must NOT do**:
  - 不要改 API 路由逻辑
  - 不要改 SSE 实现
  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
  - **Skills**: []
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 5
  - **Blocks**: Task 14,15,16
  - **Blocked By**: Task 5
  **References**:
  - `src/router.ts` — 完整路由实现
  - `src/ui/inline.ts` — 当前嵌入方式
  - `src/index.ts` — 服务器入口
  **Acceptance Criteria**:
  - [ ] / 和 /channels、/test、/trends 返回 SPA HTML
  - [ ] /api/* 路由正常
  - [ ] /assets/* 静态文件正确服务
  - [ ] `bun test --run` 后端测试通过
  **QA Scenarios**:
  ```
  Scenario: SPA fallback
    Tool: Bash (curl)
    Steps:
      1. curl -s localhost:3000/ | grep '<div id="app">'
      2. curl -s localhost:3000/channels | grep '<div id="app">'
      3. curl -s localhost:3000/api/health
    Expected: 前两个返回 SPA HTML，第三个返回 JSON
    Evidence: .sisyphus/evidence/task-13-spa-fallback.txt
  Scenario: 后端测试回归
    Tool: Bash
    Steps: bun test --run
    Expected: 所有测试通过
    Evidence: .sisyphus/evidence/task-13-backend-tests.txt
  ```
  **Commit**: YES
  - Message: `feat(server): adapt router for SPA mode`
  - Files: `src/router.ts, src/ui/inline.ts`
- [x] 14. 构建嵌入脚本 + 开发工作流
  **What to do**:
  - 创建 `scripts/build-web.ts`：
    - 运行 `cd web && bun run build`
    - 读取 `web/dist/` 产物
    - 生成新的 `src/ui/inline.ts`
  - 更新 `package.json` scripts：
    - `build:web`、`build`、`dev:web`
  - 更新 `.gitignore`：添加 `web/dist/`、`web/node_modules/`
  **Must NOT do**:
  - 不要把 web/dist/ 提交到 git
  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 6
  - **Blocks**: Task 15,16
  - **Blocked By**: Tasks 12,13
  **References**:
  - `package.json` — 当前 scripts
  - `src/ui/inline.ts` — 当前嵌入方式
  - `.gitignore` — 当前忽略规则
  **Acceptance Criteria**:
  - [ ] `bun run build:web` 生成 src/ui/inline.ts
  - [ ] `bun run build` 生成 kira-bench 二进制
  - [ ] 二进制启动后能服务 SPA
  **QA Scenarios**:
  ```
  Scenario: 完整构建流程
    Tool: Bash
    Steps:
      1. bun run build:web
      2. bun run build
      3. ./kira-bench &
      4. curl -s localhost:3000/ | grep '<div id="app">'
      5. kill %1
    Expected: 二进制服务 SPA 页面
    Evidence: .sisyphus/evidence/task-14-build.txt
  ```
  **Commit**: YES
  - Message: `feat(build): add web build pipeline`
  - Files: `scripts/build-web.ts, package.json, .gitignore`
- [x] 15. 端到端集成验证
  **What to do**:
  - 完整流程测试：
    - 构建前端 + 启动服务
    - Playwright 跑完整用户流程：创建 Channel → 导入用例 → 执行测试 → 查看报告 → 查看趋势
    - 验证后端测试：`bun test --run`
  - 修复集成中发现的问题
  **Must NOT do**:
  - 不要添加新功能
  **Recommended Agent Profile**:
  - **Category**: `deep`
  - **Skills**: [`playwright`]
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 6
  - **Blocks**: Task 16, Final Wave
  - **Blocked By**: Task 14
  **References**:
  - 所有前端文件 `web/src/`
  - 所有后端文件 `src/`
  - `e2e.test.ts` — 现有 E2E 测试参考
  **Acceptance Criteria**:
  - [ ] 完整用户流程无报错
  - [ ] `bun test --run` 通过
  **QA Scenarios**:
  ```
  Scenario: 完整用户流程
    Tool: Playwright
    Steps:
      1. /channels 创建 Channel
      2. /test 导入用例、执行测试、查看报告
      3. /trends 查看图表
    Expected: 全流程无报错
    Evidence: .sisyphus/evidence/task-15-e2e.png
  ```
  **Commit**: YES
  - Message: `fix(web): resolve integration issues`
  - Files: 视修复内容而定
- [x] 16. 视觉打磨 + 动画细节
  **What to do**:
  - 全局视觉审查和打磨：
    - 统一所有页面的间距、圆角、阴影
    - 检查颜色一致性（主色/辅助色/背景色）
    - 优化动画时序和缓动函数
    - 检查 loading 状态一致性（骨架屏/spinner）
    - 检查空状态一致性
    - 检查 Toast 通知样式一致性
    - 检查表单校验反馈样式一致性
  - 确保所有页面达到 Linear/Notion 风格的清爽明亮感
  **Must NOT do**:
  - 不要添加新功能
  - 不要改变布局结构
  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
  - **Skills**: [`playwright`]
  - Reason: 纯视觉打磨任务
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 7
  - **Blocks**: Final Wave
  - **Blocked By**: Task 15
  **References**:
  - `web/src/` — 所有前端文件
  - `web/src/index.css` — 设计 Token 定义
  **Acceptance Criteria**:
  - [ ] 所有页面视觉风格统一
  - [ ] 动画流畅无卡顿
  - [ ] 无视觉不一致问题
  **QA Scenarios**:
  ```
  Scenario: 视觉一致性审查
    Tool: Playwright
    Steps:
      1. 截图 /channels 页面
      2. 截图 /test 页面
      3. 截图 /trends 页面
      4. 对比三个页面的间距、圆角、颜色一致性
    Expected: 视觉风格统一，清爽明亮
    Evidence: .sisyphus/evidence/task-16-visual-*.png
  ```
  **Commit**: YES
  - Message: `style(web): visual polish and animation refinement`
  - Files: `web/src/`
---

## Final Verification Wave

- [x] F1. **Plan Compliance Audit** — `oracle`
  读取计划全文。对每个 "Must Have"：验证实现存在（读文件、curl 端点、运行命令）。对每个 "Must NOT Have"：搜索代码库中的禁止模式 — 发现则 reject 并给出 file:line。检查 .sisyphus/evidence/ 中的证据文件。对比交付物与计划。
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [x] F2. **Code Quality Review** — `unspecified-high`
  运行 `bunx tsc --noEmit` + `bun test --run`。审查所有变更文件：`as any`/`@ts-ignore`、空 catch、console.log、注释掉的代码、未使用的 import。检查 AI slop：过度注释、过度抽象、泛型命名。
  Output: `Build [PASS/FAIL] | Tests [N pass/N fail] | Files [N clean/N issues] | VERDICT`

- [x] F3. **Real Manual QA** — `unspecified-high` + `playwright` skill
  从干净状态开始。执行每个任务的每个 QA 场景 — 按精确步骤操作，截图取证。测试跨任务集成。测试边界情况：空状态、无效输入、快速操作。保存到 `.sisyphus/evidence/final-qa/`。
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [x] F4. **Scope Fidelity Check** — `deep`
  对每个任务：读 "What to do"，读实际 diff。验证 1:1 — spec 中的都已构建（无遗漏），spec 之外的未构建（无蔓延）。检查 "Must NOT do" 合规。检测跨任务污染。标记未说明的变更。
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **Wave 1**: `feat(web): scaffold Vite + Preact project` — web/\*
- **Wave 1**: `feat(web): configure Tailwind CSS + design tokens` — web/\*
- **Wave 1**: `feat(web): add API client module` — web/src/api/\*
- **Wave 1**: `feat(web): add base UI components` — web/src/components/\*
- **Wave 2**: `feat(web): add top nav + router + layout` — web/src/\*
- **Wave 2**: `feat(web): add advanced components (drag, table)` — web/src/components/\*
- **Wave 2**: `feat(web): add Chart.js wrapper components` — web/src/components/charts/\*
- **Wave 2**: `feat(web): add SSE client + progress component` — web/src/\*
- **Wave 3**: `feat(web): rewrite Channels page` — web/src/pages/channels/\*
- **Wave 3**: `feat(web): rewrite Test page` — web/src/pages/test/\*
- **Wave 3**: `feat(web): rewrite Trends page` — web/src/pages/trends/\*
- **Wave 3**: `feat(web): add Dashboard page` — web/src/pages/dashboard/\*
- **Wave 4**: `feat: adapt backend for SPA mode` — src/router.ts, src/ui/inline.ts
- **Wave 4**: `feat: add frontend build + embed script` — scripts/\*, package.json
- **Wave 5**: `feat(web): add animations + transitions` — web/src/\*
- **Wave 5**: `feat(web): responsive layout` — web/src/\*
- **Wave 5**: `fix(web): polish + edge cases` — web/src/\*

---

## Success Criteria

### Verification Commands
```bash
cd web && bun install && bun run build  # Expected: dist/ with index.html + assets
bun run build:web                        # Expected: src/ui/inline.ts updated
bun run build                            # Expected: kira-bench binary with embedded SPA
bun run start                            # Expected: server on :3000, SPA loads
bunx tsc --noEmit                        # Expected: 0 errors
```

### Final Checklist
- [x] Preact + Vite + Tailwind 工程正常构建
- [x] 三个页面功能完整，交互增强
- [x] 顶部导航 + 客户端路由无全页刷新
- [x] Chart.js 图表带动画
- [x] 拖拽排序正常
- [x] 批量操作、搜索筛选、Toast、表单校验
- [x] SSE 实时进度 + 断线重连
- [x] 基础响应式 768px 可用
- [x] 单二进制部署正常
- [x] 无 React 依赖、无重量级状态管理、无 i18n
