/**
 * 测试配置模块
 * 提供测试运行的配置类型、默认值、验证和摘要生成
 */

export interface TestConfig {
  /** 预检次数 */
  precheckCount: number;
  /** 测试次数 */
  testCount: number;
  /** 预检失败时跳过 */
  skipOnPrecheckFail: boolean;
  /** 请求超时（秒） */
  requestTimeout: number;
  /** 并发请求数 */
  concurrentRequests: number;
  /** 失败时重试 */
  retryOnFailure: boolean;
  /** 重试次数 */
  retryCount: number;
}

/** 配置字段的中文显示名称映射 */
const FIELD_DISPLAY_NAMES: Record<keyof TestConfig, string> = {
  precheckCount: "预检次数",
  testCount: "测试次数",
  skipOnPrecheckFail: "预检失败时跳过",
  requestTimeout: "请求超时",
  concurrentRequests: "并发请求数",
  retryOnFailure: "失败时重试",
  retryCount: "重试次数",
};

/**
 * 获取默认测试配置
 */
export function getDefaultConfig(): TestConfig {
  return {
    precheckCount: 5,
    testCount: 40,
    skipOnPrecheckFail: true,
    requestTimeout: 60,
    concurrentRequests: 3,
    retryOnFailure: false,
    retryCount: 1,
  };
}

/**
 * 验证配置有效性
 * @throws Error 当配置无效时抛出错误
 */
export function validateConfig(config: TestConfig): void {
  if (config.precheckCount <= 0) {
    throw new Error("预检次数必须大于 0");
  }
  if (config.testCount <= 0) {
    throw new Error("测试次数必须大于 0");
  }
  if (config.requestTimeout <= 0) {
    throw new Error("请求超时必须大于 0");
  }
  if (config.concurrentRequests < 1) {
    throw new Error("并发请求数必须至少为 1");
  }
  if (config.retryCount < 0) {
    throw new Error("重试次数不能为负数");
  }
}

/**
 * 生成配置的简洁中文摘要
 */
export function configToSummary(config: TestConfig): string {
  const parts: string[] = [
    `预检 ${config.precheckCount} 次`,
    `测试 ${config.testCount} 次`,
    `并发 ${config.concurrentRequests}`,
    `超时 ${config.requestTimeout}s`,
  ];

  if (config.skipOnPrecheckFail) {
    parts.push("预检失败跳过");
  }

  if (config.retryOnFailure) {
    parts.push(`重试 ${config.retryCount} 次`);
  }

  return parts.join(" | ");
}
