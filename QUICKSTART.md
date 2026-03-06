# 快速开始指南

## 使用 Docker（推荐）

### 1. 启动服务
```bash
docker-compose up -d
```

### 2. 访问 Web UI
打开浏览器访问：http://localhost:3000

### 3. 配置测试渠道
在 Web UI 中添加你的 LLM Provider 配置：
- 名称：例如 "GPT-4"
- Base URL：例如 "https://api.openai.com/v1"
- API Key：你的密钥
- Model：例如 "gpt-4"

### 4. 导入测试用例
```bash
# 准备测试用例 JSONL 文件
cat > test-cases.jsonl << 'EOF'
{"prompt":"你好，请介绍一下自己"}
{"prompt":"解释什么是机器学习"}
EOF

# 通过 API 导入
curl -X POST http://localhost:3000/api/cases/import \
  -H "Content-Type: application/json" \
  -d '{"name":"基础测试","cases":[{"prompt":"你好"},{"prompt":"解释机器学习"}]}'
```

### 5. 运行基准测试
在 Web UI 中：
1. 选择测试用例集
2. 选择要对比的渠道
3. 点击"开始测试"
4. 实时查看进度和结果

### 6. 查看报告
测试完成后自动生成报告，包含：
- 性能指标（TTFB、吞吐量、延迟）
- 拒答率和截断率
- 各渠道对比分析

## 本地开发模式

```bash
# 安装依赖
bun install

# 启动开发服务器
bun run start

# 运行测试
bun test --run
```

## 常见问题

**Q: 如何配置 AI 增强报告？**
```bash
cp .env.example .env
# 编辑 .env 填入你的 AI API 配置
docker-compose restart
```

**Q: 数据存储在哪里？**
数据存储在 `./data` 目录的 SQLite 数据库中。

**Q: 如何查看日志？**
```bash
docker-compose logs -f
```

**Q: 如何停止服务？**
```bash
docker-compose down
```
