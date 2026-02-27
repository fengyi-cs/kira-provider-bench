# Decisions

## Task 1: 架构决策 (2026-02-25)

- **运行时选择**: Bun（原生 TypeScript 支持，无需编译步骤）
- **路由策略**: 使用 Bun.serve 的 fetch handler 手动路由（避免引入框架依赖）
- **配置管理**: 独立 `src/config.ts` 导出常量对象（便于后续扩展环境变量）
- **端口默认值**: 3000（标准开发端口，与 Express/Next.js 惯例一致）

## Task 1: 架构决策 (2026-02-25)

### 技术栈选择
- **运行时**: Bun（原生 TypeScript 支持，无需编译）
- **HTTP 服务器**: Bun.serve（内置，性能优异）
- **配置管理**: 简单导出对象（`config.ts`），避免过度工程化

### 目录结构
```
src/
├── index.ts       # 入口 + 路由
├── config.ts      # 配置
├── db/            # 数据库层（待实现）
├── engine/        # 核心引擎（待实现）
└── ui/            # UI 层（待实现）
data/              # 数据存储目录
```

### 设计原则
- **最小化**: 仅实现 health 接口，不添加额外功能
- **类型安全**: 使用 TypeScript strict 模式
- **可扩展**: 目录结构预留后续模块空间

## Task 2: 数据库层决策 (2026-02-25)

### 数据库选择
- **SQLite via bun:sqlite**: 零依赖，Bun 原生内置，无需 ORM
- **WAL 模式**: 启用 Write-Ahead Logging 提升并发读性能
- **外键约束**: `PRAGMA foreign_keys = ON` 确保引用完整性

### Schema 设计
- 7 张表：channels, assemblies, test_cases, test_runs, test_run_channels, test_results, test_run_metrics
- 主键使用 TEXT 类型（便于使用 UUID/nanoid）
- 时间戳使用 ISO 8601 格式字符串（SQLite 无原生日期类型）
- JSON 配置字段使用 TEXT + DEFAULT '{}'（SQLite 无原生 JSON 列类型）
- 所有表使用 `CREATE TABLE IF NOT EXISTS` 确保幂等初始化

### 数据访问层
- `src/db/index.ts`: 初始化 DB 连接 + WAL + schema 执行，导出 `db` 实例
- `src/db/queries.ts`: 21 个 prepared-statement helpers（CRUD 基线）
- `src/config.ts`: 新增 `dataDir` 字段，DB 文件路径为 `{dataDir}/bench.db`

## Task 2 Fix: Schema 合约对齐 (2026-02-25)

- 初版 schema 列名与 plan 合约不匹配，全部重写
- channels: provider_name/base_url/api_key 替代 provider/config
- test_results: 新增 phase/request_index/is_truncated/is_refusal/refusal_type 等 benchmark 专用列
- test_run_metrics: 从通用 metric_name/value 改为具体指标列（connectivity_rate 等）
- 布尔字段统一用 INTEGER（SQLite 无原生 BOOLEAN）
- queries.ts 从 21 个 helpers 扩展到 24 个（新增 updateChannel, updateTestRunChannel, getTestRunMetric）

## Task 3: Provider 渠道 CRUD 模块 (2026-02-25)

### 架构决策

**D3.1: 直接使用 prepared statements，不引入 ORM**
- 理由：保持简单，避免额外依赖
- 权衡：手动管理 SQL，但代码清晰可控

**D3.2: URL 规范化在应用层而非 DB 层**
- 理由：业务逻辑应在应用层，便于测试和修改
- 实现：在 insert/update 前调用 `normalizeBaseURL()`

**D3.3: 更新操作采用 merge 策略**
- 理由：允许部分更新，未提供的字段保持原值
- 实现：`updates.field ?? existing.field`
- 验证：merge 后的完整对象必须通过验证

**D3.4: FK 错误提供用户友好消息**
- 理由：原始 SQLite 错误对用户不友好
- 实现：捕获并重新抛出带上下文的错误
- 消息格式：明确说明原因和解决方案

**D3.5: 不实现软删除**
- 理由：需求未要求，保持简单
- 权衡：硬删除可能丢失历史数据，但符合当前需求
