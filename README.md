# kira-provider-bench

一个面向大模型服务（LLM Provider）的对比测试工具，帮助你用统一流程评估不同渠道/模型的稳定性、拒答率、截断率和速度表现。

📚 **[快速开始指南](QUICKSTART.md)** | [用户手册](USER_MANUAL.md) | [开发文档](AGENTS.md)**

这个项目既能给技术团队做批量压测，也适合业务同学做日常模型对比。

## 你可以用它做什么

- 对多个渠道做同一批问题的横向对比
- 追踪每次测试结果，观察趋势变化
- 输出可读报告（含建议项）
- 可选 AI 增强报告描述（未配置也可正常使用）

## 界面入口

服务启动后，浏览器访问：`http://localhost:3000`

- `通道管理`：新增/编辑/删除渠道，导入装配和用例
- `测试执行`：创建测试任务，实时查看进度，读取报告
- `历史趋势`：按通道查看时间趋势，对比不同阶段表现

## Docker 部署（推荐）

### 使用 Docker Compose（最简单）

```bash
# 构建并启动
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

### 使用 Docker 命令

```bash
# 构建镜像
docker build -t kira-provider-bench .

# 运行容器
docker run -d \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  --name kira-bench \
  kira-provider-bench
```

### 配置 AI 增强（可选）

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件填入你的配置
# 然后重启容器
docker-compose restart
```
## 快速开始（最短路径）

1. 安装依赖

```bash
bun install
```

2. 启动服务

```bash
bun run src/index.ts
```

3. 打开浏览器访问 `http://localhost:3000`

4. 按顺序完成：
   - 新增渠道
   - 导入装配目录
   - 导入 JSONL 用例
   - 在测试执行页发起一次测试

## 常用命令

```bash
# 启动本地服务
bun run src/index.ts

# 全量测试
bun test --run

# 单个测试文件
bun test --run src/engine/metrics.test.ts

# 按测试名过滤
bun test --run -t "calculateMetrics"

# TypeScript 类型检查
bunx tsc --noEmit

# 编译单文件可执行程序
bun build --compile src/index.ts --outfile kira-bench
```

## 文档导航

- 非技术用户手册：`USER_MANUAL.md`
- 代理开发说明：`AGENTS.md`

## 数据与安全说明

- 数据默认写入本地 `data/bench.db`（SQLite）
- API 密钥会以明文保存在本地数据库，请在受控环境使用
- 建议在测试专用账号下运行，避免混用生产密钥

## 可选 AI 增强（不配置也可用）

配置以下环境变量后，可启用槽位补全、改写和报告增强：

- `AI_ENHANCER_BASE_URL`
- `AI_ENHANCER_API_KEY`
- `AI_ENHANCER_MODEL`（默认 `gemini-2.5-flash`）

未配置时系统会自动降级，不影响核心测试流程。

## 常见问题

- 导入装配失败：检查目录名是否为 `name@version`，并确认目录内含 `platform.json`
- 导入用例失败：确认是合法 JSONL，每行一个 JSON
- 看不到报告：测试可能仍在运行，先等进度完成
- 趋势对比波动大：检查样本量是否一致，样本差异过大时可比性会降低
