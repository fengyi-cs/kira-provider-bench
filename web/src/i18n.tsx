import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

export type Locale = 'zh' | 'en';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'kira.locale';

const messages: Record<Locale, Record<string, string>> = {
  zh: {
    'nav.brand': 'Kira Bench',
    'nav.test': '测试执行',
    'nav.channels': '渠道管理',
    'nav.trends': '趋势分析',
    'nav.openMenu': '打开主菜单',
    'nav.language': '语言',
    'lang.zh': '中文',
    'lang.en': 'English',

    'common.add': '新增',
    'common.save': '保存',
    'common.cancel': '取消',
    'common.close': '关闭',
    'common.edit': '编辑',
    'common.delete': '删除',
    'common.import': '导入',
    'common.refresh': '刷新',
    'common.error': '错误',
    'common.retry': '重试',
    'common.loading': '加载中...',
    'common.selectAll': '全选',
    'common.deselectAll': '取消全选',
    'common.invert': '反选',

    'channels.title': '渠道管理',
    'channels.add': '新增渠道',
    'channels.edit': '编辑渠道',
    'channels.searchPlaceholder': '搜索渠道...',
    'channels.noData': '暂无渠道',
    'channels.noDataDesc': '创建一个新渠道开始使用。',
    'channels.noSearch': '未找到匹配渠道',
    'channels.noSearchDesc': '请尝试调整搜索关键词。',
    'channels.deleteSelected': '删除选中 ({count})',
    'channels.active': '可用',
    'channels.model': '模型',
    'channels.baseUrl': 'Base URL',
    'channels.importAssembly': '导入 Assembly',
    'channels.validateFile': '1. 校验 Assembly 文件（前端）',
    'channels.validateFileDesc': '上传 platform.json 先验证格式，再执行导入。',
    'channels.validTemplate': 'Assembly 模板格式有效',
    'channels.invalidTemplate': '格式无效：缺少 header_template/footer_template/user_content_template',
    'channels.parseFailed': 'JSON 解析失败',
    'channels.readFailed': '文件读取失败',
    'channels.importPath': '2. 从服务端路径导入',
    'channels.importPathDesc': '输入服务器可访问的 Assembly 目录绝对或相对路径。',
    'channels.importPathPlaceholder': '例如：../Mira-Story-Creater/dist/kira.M.gemini-3.0@1.8.0',
    'channels.importSuccess': 'Assembly 导入成功',
    'channels.importFailed': '导入失败',
    'channels.importPathRequired': '请输入路径',
    'channels.formRequired': '名称、Provider、Base URL、API Key、模型均为必填项',
    'channels.name': '名称',
    'channels.provider': 'Provider 名称',
    'channels.apiKey': 'API Key',
    'channels.modelSelect': '模型（自动发现）',
    'channels.modelSelectPlaceholder': '先填写 Base URL 与 API Key 以自动拉取模型',
    'channels.modelManual': '模型（手动输入兜底）',
    'channels.modelManualPlaceholder': '例如：gpt-4o-mini / claude-3-5-sonnet / gemini-2.5-pro',
    'channels.modelRefresh': '刷新模型',
    'channels.modelLoading': '正在拉取模型列表...',
    'channels.modelEmpty': '未获取到模型，可手动输入',
    'channels.modelSource': '识别来源：{provider}',
    'channels.modelDiscoverFailed': '模型自动识别失败，可手动输入模型后保存',
    'channels.dragReorder': '拖拽排序',
    'channels.reorderAria': '重排渠道 {name}',

    'test.title': '测试执行',
    'test.new': '新建测试',
    'test.configuration': '测试配置',
    'test.assembly': 'Assembly',
    'test.assemblyPlaceholder': '请选择 Assembly...',
    'test.channels': '渠道',
    'test.noChannels': '暂无可用渠道。',
    'test.cases': '测试用例',
    'test.selectedCount': '({selected}/{total} 已选)',
    'test.importJsonl': '导入 JSONL',
    'test.removeSelected': '移除 ({count})',
    'test.searchCases': '按 ID、Suite 或内容搜索...',
    'test.noAssembly': '尚未选择 Assembly',
    'test.noAssemblyDesc': '请先选择 Assembly 以加载测试用例。',
    'test.noCases': '暂无测试用例',
    'test.noCasesDesc': '当前 Assembly 没有用例，请先导入 JSONL。',
    'test.noMatch': '无匹配结果',
    'test.noMatchDesc': '没有匹配 “{query}” 的用例，请更换关键词。',
    'test.advanced': '高级设置',
    'test.precheck': '预检数量',
    'test.formal': '正式',
    'test.count': '正式测试数量',
    'test.concurrent': '并发请求数',
    'test.timeout': '超时（秒）',
    'test.retryCount': '重试次数',
    'test.skipOnPrecheckFail': '预检失败跳过',
    'test.retryOnFailure': '失败重试',
    'test.start': '开始测试',
    'test.running': '测试进行中...',
    'test.progress': '执行进度',
    'test.globalStatus': '全局状态',
    'test.channelProgress': '渠道进度',
    'test.report': '测试报告',
    'test.importModalTitle': '导入测试用例（JSONL）',
    'test.dragJsonl': '拖拽 JSONL 文件到这里可自动填充路径',
    'test.browse': '浏览文件',
    'test.serverPath': '服务端文件路径',
    'test.serverPathHint': '请输入服务端可访问的 JSONL 文件路径。',
    'test.importOk': '导入成功',
    'test.importErr': '导入失败',
    'test.importStats': '导入：{imported} | 跳过：{skipped} | 总计：{total}',
    'test.errorSelectAssembly': '请选择 Assembly',
    'test.errorSelectChannel': '请至少选择一个渠道',
    'test.errorSelectCase': '请至少选择一个测试用例',
    'test.errorLoadInit': '初始化数据加载失败',
    'test.errorLoadCases': '用例加载失败',
    'test.errorLoadReport': '报告加载失败',
    'test.errorReportUnavailable': '当前运行暂未生成可用报告',

    'trends.title': '历史趋势',
    'trends.channels': '渠道',
    'trends.metric': '指标',
    'trends.dateRange': '时间范围',
    'trends.clear': '清除',
    'trends.chart': '趋势图',
    'trends.table': '数据表',
    'trends.noData': '暂无数据',
    'trends.noDataDesc': '请先运行测试或调整筛选条件。',
    'trends.loadError': '趋势加载失败',
    'trends.loading': '正在加载趋势数据...',
    'trends.line': '折线',
    'trends.bar': '柱状',
    'trends.metric.connectivity': '连通率',
    'trends.metric.refusal': '业务拒绝率',
    'trends.metric.truncation': '截断率',
    'trends.metric.avg': '平均响应时间',
    'trends.metric.p95': 'P95 响应时间',
    'trends.column.date': '时间',
    'trends.column.channel': '渠道',
    'trends.column.connectivity': '连通率',
    'trends.column.refusal': '拒绝率',
    'trends.column.truncation': '截断率',
    'trends.column.avg': '平均耗时(ms)',
    'trends.column.p95': 'P95 耗时(ms)',
    'trends.column.status': '状态',
    'trends.completed': '已完成',
  },
  en: {
    'nav.brand': 'Kira Bench',
    'nav.test': 'Test Execution',
    'nav.channels': 'Channels',
    'nav.trends': 'Trends',
    'nav.openMenu': 'Open main menu',
    'nav.language': 'Language',
    'lang.zh': '中文',
    'lang.en': 'English',

    'common.add': 'Add',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.edit': 'Edit',
    'common.delete': 'Delete',
    'common.import': 'Import',
    'common.refresh': 'Refresh',
    'common.error': 'Error',
    'common.retry': 'Retry',
    'common.loading': 'Loading...',
    'common.selectAll': 'Select All',
    'common.deselectAll': 'Deselect All',
    'common.invert': 'Invert',

    'channels.title': 'Channels',
    'channels.add': 'Add Channel',
    'channels.edit': 'Edit Channel',
    'channels.searchPlaceholder': 'Search channels...',
    'channels.noData': 'No channels found',
    'channels.noDataDesc': 'Get started by adding a new channel.',
    'channels.noSearch': 'No matching channels',
    'channels.noSearchDesc': 'Try adjusting your search query.',
    'channels.deleteSelected': 'Delete Selected ({count})',
    'channels.active': 'Active',
    'channels.model': 'Model',
    'channels.baseUrl': 'Base URL',
    'channels.importAssembly': 'Import Assembly',
    'channels.validateFile': '1. Validate Assembly File (Client-side)',
    'channels.validateFileDesc': 'Upload a platform.json file to verify format before importing.',
    'channels.validTemplate': 'Valid Assembly Platform Template',
    'channels.invalidTemplate': 'Invalid format: missing header_template, footer_template, or user_content_template',
    'channels.parseFailed': 'Failed to parse JSON file',
    'channels.readFailed': 'Failed to read file',
    'channels.importPath': '2. Import from Server Path',
    'channels.importPathDesc': 'Enter the absolute or relative path to the assembly directory on the server.',
    'channels.importPathPlaceholder': 'e.g. ../Mira-Story-Creater/dist/kira.M.gemini-3.0@1.8.0',
    'channels.importSuccess': 'Assembly imported successfully',
    'channels.importFailed': 'Import failed',
    'channels.importPathRequired': 'Please enter a path',
    'channels.formRequired': 'Name, Provider, Base URL, API Key and Model are required',
    'channels.name': 'Name',
    'channels.provider': 'Provider Name',
    'channels.apiKey': 'API Key',
    'channels.modelSelect': 'Model (auto discovery)',
    'channels.modelSelectPlaceholder': 'Fill Base URL and API Key to discover models',
    'channels.modelManual': 'Model (manual fallback)',
    'channels.modelManualPlaceholder': 'e.g. gpt-4o-mini / claude-3-5-sonnet / gemini-2.5-pro',
    'channels.modelRefresh': 'Refresh Models',
    'channels.modelLoading': 'Loading model list...',
    'channels.modelEmpty': 'No models discovered; manual input is available',
    'channels.modelSource': 'Detected source: {provider}',
    'channels.modelDiscoverFailed': 'Model auto-discovery failed; you can still input model manually',
    'channels.dragReorder': 'Drag to reorder',
    'channels.reorderAria': 'Reorder channel {name}',

    'test.title': 'Test Execution',
    'test.new': 'New Test',
    'test.configuration': 'Test Configuration',
    'test.assembly': 'Assembly',
    'test.assemblyPlaceholder': 'Select an assembly...',
    'test.channels': 'Channels',
    'test.noChannels': 'No channels available.',
    'test.cases': 'Test Cases',
    'test.selectedCount': '({selected}/{total} selected)',
    'test.importJsonl': 'Import JSONL',
    'test.removeSelected': 'Remove ({count})',
    'test.searchCases': 'Search by ID, suite, or content...',
    'test.noAssembly': 'No assembly selected',
    'test.noAssemblyDesc': 'Please select an assembly to load test cases.',
    'test.noCases': 'No test cases',
    'test.noCasesDesc': 'This assembly has no test cases yet. Import a JSONL file to get started.',
    'test.noMatch': 'No matches',
    'test.noMatchDesc': 'No test cases match "{query}". Try a different keyword.',
    'test.advanced': 'Advanced Settings',
    'test.precheck': 'Precheck Count',
    'test.formal': 'Formal',
    'test.count': 'Test Count',
    'test.concurrent': 'Concurrent Requests',
    'test.timeout': 'Timeout (s)',
    'test.retryCount': 'Retry Count',
    'test.skipOnPrecheckFail': 'Skip on Precheck Fail',
    'test.retryOnFailure': 'Retry on Failure',
    'test.start': 'Start Test',
    'test.running': 'Test Running...',
    'test.progress': 'Execution Progress',
    'test.globalStatus': 'Global Status',
    'test.channelProgress': 'Channel Progress',
    'test.report': 'Test Report',
    'test.importModalTitle': 'Import Test Cases (JSONL)',
    'test.dragJsonl': 'Drag a JSONL file here to auto-fill the path',
    'test.browse': 'Browse files',
    'test.serverPath': 'Server file path',
    'test.serverPathHint': 'Enter the JSONL file path accessible from the server.',
    'test.importOk': 'Import successful',
    'test.importErr': 'Import failed',
    'test.importStats': 'Imported: {imported} | Skipped: {skipped} | Total: {total}',
    'test.errorSelectAssembly': 'Please select an assembly',
    'test.errorSelectChannel': 'Please select at least one channel',
    'test.errorSelectCase': 'Please select at least one test case',
    'test.errorLoadInit': 'Failed to load initial data',
    'test.errorLoadCases': 'Failed to load cases',
    'test.errorLoadReport': 'Failed to load report',
    'test.errorReportUnavailable': 'Report is not available for this run yet',

    'trends.title': 'Historical Trends',
    'trends.channels': 'Channels',
    'trends.metric': 'Metric',
    'trends.dateRange': 'Date Range',
    'trends.clear': 'Clear',
    'trends.chart': 'Trend Chart',
    'trends.table': 'Data Table',
    'trends.noData': 'No Data Available',
    'trends.noDataDesc': 'Try adjusting your filters or run some tests first.',
    'trends.loadError': 'Error Loading Trends',
    'trends.loading': 'Loading trends data...',
    'trends.line': 'Line',
    'trends.bar': 'Bar',
    'trends.metric.connectivity': 'Connectivity Rate',
    'trends.metric.refusal': 'Business Refusal Rate',
    'trends.metric.truncation': 'Truncation Rate',
    'trends.metric.avg': 'Avg Response Time',
    'trends.metric.p95': 'P95 Response Time',
    'trends.column.date': 'Date',
    'trends.column.channel': 'Channel',
    'trends.column.connectivity': 'Connectivity',
    'trends.column.refusal': 'Refusal',
    'trends.column.truncation': 'Truncation',
    'trends.column.avg': 'Avg Time (ms)',
    'trends.column.p95': 'P95 Time (ms)',
    'trends.column.status': 'Status',
    'trends.completed': 'COMPLETED',
  },
};

const I18nContext = createContext<I18nContextValue | null>(null);

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key];
    return value === undefined ? `{${key}}` : String(value);
  });
}

export function LanguageProvider({ children }: { children: ComponentChildren }) {
  const [locale, setLocale] = useState<Locale>(() => {
    if (typeof window === 'undefined') return 'zh';
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'en' || stored === 'zh' ? stored : 'zh';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, locale);
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    setLocale,
    t: (key, vars) => {
      const localized = messages[locale]?.[key];
      if (localized) return interpolate(localized, vars);
      const zhFallback = messages.zh[key];
      return interpolate(zhFallback ?? key, vars);
    },
  }), [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within LanguageProvider');
  }
  return context;
}
