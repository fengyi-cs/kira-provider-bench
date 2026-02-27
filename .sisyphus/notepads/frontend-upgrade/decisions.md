## Task 1: 脚手架配置决策 (2026-02-26)

### 1. 为什么选择 `base: './'`
- **原因**：相对路径部署更灵活，可部署到任意子路径（如 `/admin/`, `/dashboard/`）
- **影响**：所有资源引用使用相对路径，不依赖绝对路径

### 2. 为什么添加 `@/` 路径别名
- **原因**：
  - 对齐项目现有风格（根 `tsconfig.json` 已使用 `@/*` -> `src/*`）
  - 避免深层嵌套时的相对路径地狱（`../../../utils/foo`）
- **实现**：`baseUrl: "."` + `paths: { "@/*": ["./src/*"] }`

### 3. 为什么添加 `noUncheckedIndexedAccess` 和 `noImplicitOverride`
- **原因**：对齐项目根 `tsconfig.json` 的 strict 配置
- **影响**：
  - 索引访问返回 `T | undefined`，强制空值检查
  - 子类覆盖方法必须显式使用 `override` 关键字

### 4. 为什么保留 Preact compat 别名
- **原因**：
  - Vite 模板默认配置，允许使用 React 生态库
  - 未来可能需要集成 React 生态组件（如 `react-router`）
- **实现**：`react` 和 `react-dom` 指向 `preact/compat/`

### 5. 为什么选择 `dist/` 作为输出目录
- **原因**：
  - Vite 默认约定
  - 与项目根 `.gitignore` 规则一致（通常忽略 `dist/`）
- **路径**：`web/dist/`


## Task 1 修复：tsconfig.json 结构决策 (2026-02-26)

### 决策：在项目引用模式下添加基础 compilerOptions
- **背景**：Vite 默认使用 TypeScript 项目引用（project references）模式
- **问题**：计划要求 `web/tsconfig.json` 明确配置 strict 和 path alias
- **方案**：在 `web/tsconfig.json` 中添加 `compilerOptions`，同时保持 `references` 结构

### 为什么不移除项目引用
- **原因**：
  - Vite 官方推荐的标准结构
  - 分离应用代码（`tsconfig.app.json`）和构建工具代码（`tsconfig.node.json`）的类型检查
  - 提升大型项目的 TypeScript 编译性能
- **影响**：保持与 Vite 生态的兼容性

### 为什么在父配置中定义 strict 和 path alias
- **原因**：
  - 满足计划明确要求（`web/tsconfig.json` 必须包含这些配置）
  - 作为基础配置，子配置自动继承
  - 避免在多个子配置中重复定义
- **实现**：父配置定义基础，子配置扩展特定选项（如 `jsx`, `lib`, `types`）

### 配置继承关系
```
web/tsconfig.json (基础配置)
├── strict: true
├── baseUrl: "."
├── paths: { "@/*": ["./src/*"] }
└── references:
    ├── tsconfig.app.json (应用代码，继承基础 + 添加 Preact/Vite 特定配置)
    └── tsconfig.node.json (构建工具代码，继承基础 + 添加 Node 特定配置)
```

- Decided to use the @theme directive in index.css for defining design tokens as per Tailwind v4's CSS-first approach.
- Created a separate animations.css file and imported it into index.css to keep the main stylesheet clean.


### Task 9: Trends Page Implementation
- **Chart Library**: Chose direct `chart.js` integration over React wrappers (like `react-chartjs-2`) to minimize dependencies and maintain full control over the chart instance lifecycle, as requested.
- **Data Filtering**: Implemented date range filtering on the frontend side using the `run_created_at` timestamps, as the backend API (`/api/trends`) does not support date range query parameters.