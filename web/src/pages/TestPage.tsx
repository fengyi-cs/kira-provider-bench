import { useState, useEffect, useMemo, useCallback, useRef } from 'preact/hooks';
import { Card, Select, Checkbox, Input, Button, ProgressBar, Badge, SearchInput, ReportCard, ResultTable, Modal, EmptyState } from '../components';
import { listAssemblies } from '../api/assemblies';
import { listChannels } from '../api/channels';
import { listCases, importCases, createCase } from '../api/cases';
import { useTestRun } from '../hooks/useTestRun';
import { getTestRunReport } from '../api/test-runs';
import type { Assembly, Channel, TestCase, TestConfig, FullReport, ImportResult } from '../types';
import { useDragSort } from '../hooks/useDragSort';
import { useI18n } from '../i18n';

function collectTemplateStrings(node: unknown, output: string[]): void {
  if (typeof node === 'string') {
    output.push(node);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item) => collectTemplateStrings(item, output));
    return;
  }
  if (typeof node === 'object' && node !== null) {
    Object.values(node).forEach((value) => collectTemplateStrings(value, output));
  }
}

function extractTemplateSlots(platformJson: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(platformJson);
  } catch {
    return [];
  }

  const fragments: string[] = [];
  collectTemplateStrings(parsed, fragments);

  const slotRegex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const slots = new Set<string>();

  for (const fragment of fragments) {
    let match: RegExpExecArray | null = slotRegex.exec(fragment);
    while (match) {
      const slot = match[1]?.trim();
      if (slot) slots.add(slot);
      match = slotRegex.exec(fragment);
    }
    slotRegex.lastIndex = 0;
  }

  return Array.from(slots);
}

export function TestPage() {
  const { t } = useI18n();
  const [assemblies, setAssemblies] = useState<Assembly[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [cases, setCases] = useState<TestCase[]>([]);
  
  const [selectedAssembly, setSelectedAssembly] = useState<string>('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [selectedCases, setSelectedCases] = useState<string[]>([]);
  const [caseSearch, setCaseSearch] = useState('');
  
  const [config, setConfig] = useState<TestConfig>({
    precheckCount: 5,
    testCount: 40,
    skipOnPrecheckFail: true,
    requestTimeout: 60,
    concurrentRequests: 3,
    retryOnFailure: false,
    retryCount: 1,
  });

  const [, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const { status, runId, error: runError, globalProgress, channelProgress, startTest, reset } = useTestRun();
  
  const [report, setReport] = useState<FullReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Import modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importPath, setImportPath] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedAssemblyData = useMemo(
    () => assemblies.find((item) => item.id === selectedAssembly) ?? null,
    [assemblies, selectedAssembly],
  );

  const templateSlots = useMemo(
    () => selectedAssemblyData ? extractTemplateSlots(selectedAssemblyData.platform_json) : [],
    [selectedAssemblyData],
  );

  const [builderCaseId, setBuilderCaseId] = useState('');
  const [builderSuite, setBuilderSuite] = useState('default');
  const [builderUserInput, setBuilderUserInput] = useState('');
  const [builderSlots, setBuilderSlots] = useState<Record<string, string>>({});
  const [builderLoading, setBuilderLoading] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [builderSuccess, setBuilderSuccess] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        const [assembliesData, channelsData] = await Promise.all([
          listAssemblies(),
          listChannels()
        ]);
        setAssemblies(assembliesData);
        setChannels(channelsData);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t('test.errorLoadInit'));
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [t]);

  useEffect(() => {
    const loadCases = async () => {
      if (!selectedAssembly) {
        setCases([]);
        setSelectedCases([]);
        return;
      }
      try {
        const casesData = await listCases({ assembly_id: selectedAssembly });
        setCases(casesData);
        setSelectedCases(casesData.map(c => c.case_id)); // Auto-select all by default
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t('test.errorLoadCases'));
      }
    };
    loadCases();
  }, [selectedAssembly, t]);

  useEffect(() => {
    const initialSlots: Record<string, string> = {};
    templateSlots.forEach((slot) => {
      if (slot === 'user_input' || slot === 'userInput') return;
      initialSlots[slot] = '';
    });
    setBuilderSlots(initialSlots);
    setBuilderCaseId('');
    setBuilderSuite('default');
    setBuilderUserInput('');
    setBuilderError(null);
    setBuilderSuccess(null);
  }, [selectedAssembly, templateSlots]);

  useEffect(() => {
    if (status === 'done' && runId) {
      const loadReport = async () => {
        setReportLoading(true);
        try {
          const res = await getTestRunReport(runId);
          if (res.report) {
            setReport(res.report);
            setError(null);
          } else {
            setReport(null);
            setError(t('test.errorReportUnavailable'));
          }
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : t('test.errorLoadReport'));
        } finally {
          setReportLoading(false);
        }
      };
      loadReport();
    } else if (status === 'idle' || status === 'running') {
      setReport(null);
    }
  }, [status, runId, t]);

  const handleStartTest = async () => {
    if (!selectedAssembly) return setError(t('test.errorSelectAssembly'));
    if (selectedChannels.length === 0) return setError(t('test.errorSelectChannel'));
    if (selectedCases.length === 0) return setError(t('test.errorSelectCase'));
    
    setError(null);
    try {
      await startTest({
        assembly_id: selectedAssembly,
        channel_ids: selectedChannels,
        case_ids: selectedCases,
        config
      });
    } catch (err: unknown) {
      // Error is handled by the hook
    }
  };

  const assemblyOptions = useMemo(() => 
    assemblies.map((a) => ({
      label: `${a.name || a.id} (${a.version})`,
      value: a.id,
    })),
  [assemblies]);

  const updateBuilderSlot = (slot: string, value: string) => {
    setBuilderSlots((prev) => ({
      ...prev,
      [slot]: value,
    }));
  };

  const handleCreateCase = async () => {
    if (!selectedAssembly) {
      setBuilderError(t('test.caseBuilderNeedAssembly'));
      return;
    }

    const vars: Record<string, string> = {};
    Object.entries(builderSlots).forEach(([slot, value]) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      vars[slot] = trimmed;
    });

    setBuilderLoading(true);
    setBuilderError(null);
    setBuilderSuccess(null);
    try {
      await createCase({
        assembly_id: selectedAssembly,
        case_id: builderCaseId.trim() || undefined,
        suite: builderSuite.trim() || 'default',
        user_input: builderUserInput.trim(),
        vars,
      });

      const casesData = await listCases({ assembly_id: selectedAssembly });
      setCases(casesData);
      setSelectedCases(casesData.map((item) => item.case_id));
      setBuilderCaseId('');
      setBuilderUserInput('');
      setBuilderSuccess(t('test.caseBuilderCreated'));
    } catch (err: unknown) {
      setBuilderError(err instanceof Error ? err.message : t('test.importErr'));
    } finally {
      setBuilderLoading(false);
    }
  };

  const toggleChannel = (id: string) => {
    setSelectedChannels(prev => 
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const toggleCase = (id: string) => {
    setSelectedCases(prev => 
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const filteredCases = useMemo(() => {
    if (!caseSearch) return cases;
    const lowerSearch = caseSearch.toLowerCase();
    return cases.filter(c => 
      c.case_id.toLowerCase().includes(lowerSearch) || 
      (c.suite && c.suite.toLowerCase().includes(lowerSearch)) ||
      (c.user_input && c.user_input.toLowerCase().includes(lowerSearch))
    );
  }, [cases, caseSearch]);

  const toggleAllFilteredCases = () => {
    const filteredIds = filteredCases.map(c => c.case_id);
    const allSelected = filteredIds.every(id => selectedCases.includes(id));
    
    if (allSelected) {
      setSelectedCases(prev => prev.filter(id => !filteredIds.includes(id)));
    } else {
      setSelectedCases(prev => {
        const newSelection = new Set([...prev, ...filteredIds]);
        return Array.from(newSelection);
      });
    }
  };

  const invertSelection = () => {
    const allIds = new Set(cases.map(c => c.case_id));
    setSelectedCases(prev => {
      const prevSet = new Set(prev);
      return Array.from(allIds).filter(id => !prevSet.has(id));
    });
  };

  const removeSelectedFromList = () => {
    if (selectedCases.length === 0) return;
    const selectedSet = new Set(selectedCases);
    setCases(prev => prev.filter(c => !selectedSet.has(c.case_id)));
    setSelectedCases([]);
  };

  // Drag and drop sorting for test cases
  const getCaseId = useCallback((c: TestCase) => c.case_id, []);
  const handleCaseReorder = useCallback((newCases: TestCase[]) => {
    setCases(newCases);
    // Sync selectedCases order to match new visual order
    const newSelectedCases = newCases
      .filter(c => selectedCases.includes(c.case_id))
      .map(c => c.case_id);
    setSelectedCases(newSelectedCases);
  }, [selectedCases]);
  const { getDragProps: getCaseDragProps, isDragging: isCaseDragging, getDropPosition: getCaseDropPosition, performReorder: performCaseReorder } = useDragSort({
    getId: getCaseId,
    onReorder: handleCaseReorder,
  });

  const handleCaseDrop = (e: DragEvent) => {
    e.preventDefault();
    performCaseReorder(cases);
  };

  // Import handlers
  const handleImportOpen = () => {
    setImportPath('');
    setImportResult(null);
    setImportError(null);
    setImportModalOpen(true);
  };

  const handleImportSubmit = async () => {
    if (!importPath.trim()) {
      setImportError(t('channels.importPathRequired'));
      return;
    }
    setImportLoading(true);
    setImportError(null);
    setImportResult(null);
    try {
      const result = await importCases({
        path: importPath.trim(),
        assembly_id: selectedAssembly || undefined,
      });
      setImportResult(result);
      // Reload cases if an assembly is selected
      if (selectedAssembly) {
        const casesData = await listCases({ assembly_id: selectedAssembly });
        setCases(casesData);
        setSelectedCases(casesData.map(c => c.case_id));
      }
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : t('test.importErr'));
    } finally {
      setImportLoading(false);
    }
  };

  const handleFileDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files[0];
    if (file) {
      // Show the file name as a hint — user still needs to provide server path
      setImportPath(file.name);
    }
  };

  const handleFileSelect = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      setImportPath(file.name);
    }
  };

  const isRunning = status === 'running';

  const selectedCount = selectedCases.length;
  const totalCaseCount = cases.length;

  return (
    <div className="animate-page-transition space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{t('test.title')}</h1>
        {status === 'done' && (
          <Button variant="secondary" onClick={reset}>{t('test.new')}</Button>
        )}
      </div>

      {(error || runError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">{t('common.error')}</h3>
              <div className="mt-2 text-sm text-red-700">
                <p>{error || runError}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Configuration */}
        <div className="lg:col-span-2 space-y-6">
          <Card title={t('test.configuration')}>
            <div className="space-y-6">
              <div>
                <Select
                  label={t('test.assembly')}
                  options={assemblyOptions}
                  value={selectedAssembly}
                  onChange={(val) => setSelectedAssembly(val as string)}
                  placeholder={t('test.assemblyPlaceholder')}
                  fullWidth
                  disabled={isRunning}
                />
              </div>

              <div>
                <p className="block text-sm font-medium text-gray-700 mb-2">{t('test.channels')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto p-1">
                  {channels.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('test.noChannels')}</p>
                  ) : (
                    channels.map(channel => (
                      <button
                        type="button"
                        key={channel.id}
                        className={`cursor-pointer rounded-lg border p-3 transition-all duration-200 ease-out ${
                          selectedChannels.includes(channel.id) 
                            ? 'border-blue-500 bg-blue-50 shadow-sm' 
                            : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/40'
                        } ${isRunning ? 'opacity-50 cursor-not-allowed' : ''}`}
                        onClick={() => !isRunning && toggleChannel(channel.id)}
                        disabled={isRunning}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <Checkbox 
                              checked={selectedChannels.includes(channel.id)}
                              onChange={() => undefined}
                              disabled={isRunning}
                            />
                            <div>
                              <p className="text-sm font-medium text-gray-900">{channel.name}</p>
                              <p className="text-xs text-gray-500">{channel.model}</p>
                            </div>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-2 gap-2">
                  <p className="block text-sm font-medium text-gray-700">
                    {t('test.cases')}
                    {totalCaseCount > 0 && (
                      <span className="ml-2 text-xs font-normal text-gray-500">
                        {t('test.selectedCount', { selected: selectedCount, total: totalCaseCount })}
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isRunning && selectedAssembly && (
                      <Button variant="secondary" size="sm" onClick={handleImportOpen}>
                        {t('test.openAdvancedImport')}
                      </Button>
                    )}
                    {filteredCases.length > 0 && (
                      <>
                        <button 
                          type="button"
                          className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                          onClick={toggleAllFilteredCases}
                          disabled={isRunning}
                        >
                          {filteredCases.every(c => selectedCases.includes(c.case_id)) ? t('common.deselectAll') : t('common.selectAll')}
                        </button>
                        <button
                          type="button"
                          className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                          onClick={invertSelection}
                          disabled={isRunning}
                        >
                          {t('common.invert')}
                        </button>
                      </>
                    )}
                    {selectedCount > 0 && !isRunning && (
                      <button
                        type="button"
                        className="text-sm font-medium text-red-600 transition-colors hover:text-red-800"
                        onClick={removeSelectedFromList}
                      >
                        {t('test.removeSelected', { count: selectedCount })}
                      </button>
                    )}
                  </div>
                </div>
                <div className="mb-3">
                  <SearchInput 
                    placeholder={t('test.searchCases')} 
                    value={caseSearch}
                    onChange={setCaseSearch}
                    disabled={isRunning || cases.length === 0}
                  />
                </div>
                {selectedAssembly && (
                  <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900">{t('test.caseBuilderTitle')}</h4>
                        <p className="mt-1 text-xs text-gray-600">{t('test.caseBuilderDesc')}</p>
                      </div>
                      {!isRunning && (
                        <Button variant="secondary" size="sm" onClick={handleImportOpen}>
                          {t('test.importJsonl')}
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label={t('test.caseBuilderCaseId')}
                        placeholder={t('test.caseBuilderCaseIdPlaceholder')}
                        value={builderCaseId}
                        onChange={(e) => setBuilderCaseId(e.currentTarget.value)}
                        disabled={isRunning || builderLoading}
                        fullWidth
                      />
                      <Input
                        label={t('test.caseBuilderSuite')}
                        placeholder={t('test.caseBuilderSuitePlaceholder')}
                        value={builderSuite}
                        onChange={(e) => setBuilderSuite(e.currentTarget.value)}
                        disabled={isRunning || builderLoading}
                        fullWidth
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="builder-user-input">
                        {t('test.caseBuilderUserInput')}
                      </label>
                      <textarea
                        id="builder-user-input"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none transition-all duration-200 ease-out placeholder:text-gray-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        rows={3}
                        placeholder={t('test.caseBuilderUserInputPlaceholder')}
                        value={builderUserInput}
                        onInput={(e) => setBuilderUserInput((e.target as HTMLTextAreaElement).value)}
                        disabled={isRunning || builderLoading}
                      />
                    </div>

                    {Object.keys(builderSlots).length === 0 ? (
                      <p className="text-xs text-gray-500">{t('test.caseBuilderNoSlots')}</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Object.entries(builderSlots).map(([slot, value]) => (
                          <Input
                            key={slot}
                            label={t('test.caseBuilderSlotValue', { slot })}
                            value={value}
                            onChange={(e) => updateBuilderSlot(slot, e.currentTarget.value)}
                            disabled={isRunning || builderLoading}
                            fullWidth
                          />
                        ))}
                      </div>
                    )}

                    {builderError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {builderError}
                      </div>
                    )}
                    {builderSuccess && (
                      <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                        {builderSuccess}
                      </div>
                    )}

                    <Button
                      size="sm"
                      onClick={handleCreateCase}
                      isLoading={builderLoading}
                      disabled={isRunning || builderLoading}
                    >
                      {t('test.caseBuilderCreate')}
                    </Button>
                  </div>
                )}
                
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-gray-200 bg-white p-3">
                  {!selectedAssembly ? (
                    <EmptyState
                      title={t('test.noAssembly')}
                      description={t('test.noAssemblyDesc')}
                      className="border-0 bg-transparent py-6"
                    />
                  ) : totalCaseCount === 0 ? (
                    <EmptyState
                      title={t('test.noCases')}
                      description={t('test.noCasesDesc')}
                      className="border-0 bg-transparent py-6"
                    />
                  ) : filteredCases.length === 0 ? (
                    <EmptyState
                      title={t('test.noMatch')}
                      description={t('test.noMatchDesc', { query: caseSearch })}
                      className="border-0 bg-transparent py-6"
                    />
                  ) : (
                    filteredCases.map(c => {
                      const caseDragProps = getCaseDragProps(c);
                      const dragging = isCaseDragging(c);
                      const dropPos = getCaseDropPosition(c);
                      return (
                        <div
                          key={c.case_id}
                          className="relative"
                        >
                          {dropPos === 'before' && (
                            <div className="absolute -top-1 left-0 right-0 z-10 h-0.5 rounded-full bg-blue-500" />
                          )}
                          <button
                            type="button"
                            className={`flex w-full items-center space-x-3 rounded-lg p-2 text-left transition-all duration-200 ease-out hover:bg-gray-50 ${dragging ? 'opacity-40' : ''}`}
                            disabled={isRunning}
                            onClick={() => toggleCase(c.case_id)}
                            {...(isRunning ? {} : caseDragProps)}
                            onDrop={(e) => { if (!isRunning) { caseDragProps.onDrop(e); handleCaseDrop(e); } }}
                            aria-label={`Reorder case ${c.case_id}`}
                          >
                            <div className="text-gray-400 cursor-grab active:cursor-grabbing">
                              <svg className="w-4 h-4" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                              </svg>
                            </div>
                            <span
                              className={`h-4 w-4 rounded border flex-shrink-0 ${selectedCases.includes(c.case_id) ? 'border-blue-600 bg-blue-600' : 'border-gray-300 bg-white'}`}
                              aria-hidden="true"
                            />
                            <span className="text-sm text-gray-900">{c.case_id}</span>
                            {c.suite && (
                              <Badge variant="default" size="sm" className="ml-auto">
                                {c.suite}
                              </Badge>
                            )}
                          </button>
                          {dropPos === 'after' && (
                            <div className="absolute -bottom-1 left-0 right-0 z-10 h-0.5 rounded-full bg-blue-500" />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-medium text-gray-900 mb-4">{t('test.advanced')}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input 
                    label={t('test.precheck')} 
                    type="number" 
                    value={config.precheckCount}
                    onChange={(e) => setConfig({...config, precheckCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label={t('test.count')} 
                    type="number" 
                    value={config.testCount}
                    onChange={(e) => setConfig({...config, testCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label={t('test.concurrent')} 
                    type="number" 
                    value={config.concurrentRequests}
                    onChange={(e) => setConfig({...config, concurrentRequests: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label={t('test.timeout')} 
                    type="number" 
                    value={config.requestTimeout}
                    onChange={(e) => setConfig({...config, requestTimeout: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label={t('test.retryCount')} 
                    type="number" 
                    value={config.retryCount}
                    onChange={(e) => setConfig({...config, retryCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <div className="flex flex-col justify-center space-y-3 mt-6">
                    <Checkbox 
                      label={t('test.skipOnPrecheckFail')} 
                      checked={config.skipOnPrecheckFail}
                      onChange={(e) => setConfig({...config, skipOnPrecheckFail: e.currentTarget.checked})}
                      disabled={isRunning}
                    />
                    <Checkbox 
                      label={t('test.retryOnFailure')} 
                      checked={config.retryOnFailure}
                      onChange={(e) => setConfig({...config, retryOnFailure: e.currentTarget.checked})}
                      disabled={isRunning}
                    />
                  </div>
                </div>
              </div>

              <Button 
                fullWidth 
                size="lg" 
                onClick={handleStartTest}
                disabled={isRunning || !selectedAssembly || selectedChannels.length === 0 || selectedCases.length === 0}
                isLoading={isRunning}
              >
                {isRunning ? t('test.running') : t('test.start')}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right Column: Progress */}
        <div className="space-y-6">
          {(status !== 'idle' || runId) ? (
            <Card title={t('test.progress')}>
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium text-gray-700">{t('test.globalStatus')}</span>
                    <Badge variant={status === 'done' ? 'success' : status === 'error' ? 'danger' : 'primary'}>
                      {status === 'running' ? (globalProgress.phase === 'precheck' ? t('test.precheck') : t('test.formal')) : status.toUpperCase()}
                    </Badge>
                  </div>
                  <ProgressBar 
                    value={globalProgress.current} 
                    max={globalProgress.total || 1} 
                    showValue 
                    label={`${globalProgress.current} / ${globalProgress.total}`}
                    color={status === 'done' ? 'success' : status === 'error' ? 'danger' : 'primary'}
                  />
                </div>

                {Object.keys(channelProgress).length > 0 && (
                  <div className="space-y-4 pt-4 border-t">
                    <h4 className="text-sm font-medium text-gray-900">{t('test.channelProgress')}</h4>
                    {Object.entries(channelProgress).map(([channelName, progress]) => (
                      <div key={channelName} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-gray-700">{channelName}</span>
                          <span className="text-gray-500">{progress.current} / {progress.total}</span>
                        </div>
                        <ProgressBar 
                          value={progress.current} 
                          max={progress.total || 1} 
                          size="sm"
                          color={progress.status === 'error' ? 'danger' : progress.status === 'done' ? 'success' : 'primary'}
                        />
                        <div className="text-[10px] text-gray-400 text-right">
                          {progress.phase === 'precheck' ? t('test.precheck') : t('test.formal')} - {progress.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              </div>
            </Card>
          ) : (
            <Card title={t('test.streamPanel')}>
              <p className="text-sm text-gray-600">{t('test.streamHint')}</p>
            </Card>
          )}
        </div>
      </div>

      {/* Report Section */}
      {status === 'done' && reportLoading && (
        <Card>
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        </Card>
      )}

      {report && !reportLoading && (
        <div className="space-y-6 animate-fade-in mt-8">
          <h2 className="text-xl font-bold text-gray-900 border-b pb-2">{t('test.report')}</h2>
          <ReportCard report={report} />
          <ResultTable
            data={report.case_correlation.rows}
            channels={report.channel_metrics_table.map((row) => ({ id: row.channel_id, name: row.channel_name }))}
          />
        </div>
      )}

      {/* Import JSONL Modal */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title={t('test.importModalTitle')}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportModalOpen(false)}>
              {importResult ? t('common.close') : t('common.cancel')}
            </Button>
            {!importResult && (
              <Button
                onClick={handleImportSubmit}
                isLoading={importLoading}
                disabled={!importPath.trim() || importLoading}
              >
                {t('common.import')}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <button
            type="button"
            className={`relative rounded-xl border-2 border-dashed p-8 text-center transition-all duration-200 ease-out ${
              isDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-300 bg-gray-50/40 hover:border-gray-400'
            }`}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleFileDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <svg className="mx-auto h-10 w-10 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-sm text-gray-600 mb-1">
              {t('test.dragJsonl')}
            </p>
            <p className="text-xs text-gray-400 mb-3">
              {t('test.browse')}
            </p>
            <span className="text-sm font-medium text-blue-600 underline transition-colors hover:text-blue-800">
              {t('test.browse')}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".jsonl,.json"
            className="hidden"
            onChange={handleFileSelect}
          />

          <div>
            <label htmlFor="import-server-path" className="block text-sm font-medium text-gray-700 mb-1">
              {t('test.serverPath')}
            </label>
            <Input
              id="import-server-path"
              placeholder={t('channels.importPathPlaceholder')}
              value={importPath}
              onChange={(e) => setImportPath(e.currentTarget.value)}
              disabled={importLoading}
              fullWidth
            />
            <p className="mt-1 text-xs text-gray-400">
              {t('test.serverPathHint')}
            </p>
          </div>

          {importResult && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4">
              <div className="flex items-start">
                <svg className="h-5 w-5 text-green-500 mt-0.5 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <div className="text-sm text-green-800">
                  <p className="font-medium">{t('test.importOk')}</p>
                  <p className="mt-1">
                    {t('test.importStats', {
                      imported: importResult.imported,
                      skipped: importResult.skipped,
                      total: importResult.total,
                    })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {importError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <div className="flex items-start">
                <svg className="h-5 w-5 text-red-500 mt-0.5 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <div className="text-sm text-red-800">
                  <p className="font-medium">{t('test.importErr')}</p>
                  <p className="mt-1">{importError}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
