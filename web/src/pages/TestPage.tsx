import { useState, useEffect, useMemo, useCallback, useRef } from 'preact/hooks';
import { Card, Select, Checkbox, Input, Button, ProgressBar, Badge, SearchInput, ReportCard, ResultTable, Modal, EmptyState } from '../components';
import { listAssemblies } from '../api/assemblies';
import { listChannels } from '../api/channels';
import { listCases, importCases } from '../api/cases';
import { useTestRun } from '../hooks/useTestRun';
import { getTestRunReport } from '../api/test-runs';
import type { Assembly, Channel, TestCase, TestConfig, FullReport, ImportResult } from '../types';
import { useDragSort } from '../hooks/useDragSort';

export function TestPage() {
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
        setError(err instanceof Error ? err.message : 'Failed to load initial data');
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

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
        setError(err instanceof Error ? err.message : 'Failed to load cases');
      }
    };
    loadCases();
  }, [selectedAssembly]);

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
            setError('Report is not available for this run yet');
          }
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Failed to load report');
        } finally {
          setReportLoading(false);
        }
      };
      loadReport();
    } else if (status === 'idle' || status === 'running') {
      setReport(null);
    }
  }, [status, runId]);

  const handleStartTest = async () => {
    if (!selectedAssembly) return setError('Please select an assembly');
    if (selectedChannels.length === 0) return setError('Please select at least one channel');
    if (selectedCases.length === 0) return setError('Please select at least one test case');
    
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
    assemblies.map(a => ({ label: a.id, value: a.id })),
  [assemblies]);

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
      setImportError('Please enter a JSONL file path');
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
      setImportError(err instanceof Error ? err.message : 'Import failed');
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
    <div className="animate-page-transition space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Test Execution</h1>
        {status === 'done' && (
          <Button variant="secondary" onClick={reset}>New Test</Button>
        )}
      </div>

      {(error || runError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Error</h3>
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
          <Card title="Test Configuration">
            <div className="space-y-6">
              <div>
                <Select
                  label="Assembly"
                  options={assemblyOptions}
                  value={selectedAssembly}
                  onChange={(val) => setSelectedAssembly(val as string)}
                  placeholder="Select an assembly..."
                  fullWidth
                  disabled={isRunning}
                />
              </div>

              <div>
                <p className="block text-sm font-medium text-gray-700 mb-2">Channels</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto p-1">
                  {channels.length === 0 ? (
                    <p className="text-sm text-gray-500">No channels available.</p>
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
                    Test Cases
                    {totalCaseCount > 0 && (
                      <span className="ml-2 text-xs font-normal text-gray-500">
                        ({selectedCount}/{totalCaseCount} selected)
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isRunning && selectedAssembly && (
                      <button
                        type="button"
                        className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                        onClick={handleImportOpen}
                      >
                        Import JSONL
                      </button>
                    )}
                    {filteredCases.length > 0 && (
                      <>
                        <button 
                          type="button"
                          className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                          onClick={toggleAllFilteredCases}
                          disabled={isRunning}
                        >
                          {filteredCases.every(c => selectedCases.includes(c.case_id)) ? 'Deselect All' : 'Select All'}
                        </button>
                        <button
                          type="button"
                          className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                          onClick={invertSelection}
                          disabled={isRunning}
                        >
                          Invert
                        </button>
                      </>
                    )}
                    {selectedCount > 0 && !isRunning && (
                      <button
                        type="button"
                        className="text-sm font-medium text-red-600 transition-colors hover:text-red-800"
                        onClick={removeSelectedFromList}
                      >
                        Remove ({selectedCount})
                      </button>
                    )}
                  </div>
                </div>
                <div className="mb-3">
                  <SearchInput 
                    placeholder="Search by ID, suite, or content..." 
                    value={caseSearch}
                    onChange={setCaseSearch}
                    disabled={isRunning || cases.length === 0}
                  />
                </div>
                
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-gray-200 bg-white p-3">
                  {!selectedAssembly ? (
                    <EmptyState
                      title="No assembly selected"
                      description="Please select an assembly to load test cases."
                      className="border-0 bg-transparent py-6"
                    />
                  ) : totalCaseCount === 0 ? (
                    <EmptyState
                      title="No test cases"
                      description="This assembly has no test cases yet. Import a JSONL file to get started."
                      action={
                        <Button variant="secondary" size="sm" onClick={handleImportOpen}>
                          Import JSONL
                        </Button>
                      }
                      className="border-0 bg-transparent py-6"
                    />
                  ) : filteredCases.length === 0 ? (
                    <EmptyState
                      title="No matches"
                      description={`No test cases match "${caseSearch}". Try a different search term.`}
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
                          {...(isRunning ? {} : caseDragProps)}
                          onDrop={(e) => { if (!isRunning) { caseDragProps.onDrop(e); handleCaseDrop(e); } }}
                          onKeyDown={() => undefined}
                          tabIndex={0}
                          role="button"
                          aria-label={`Reorder case ${c.case_id}`}
                        >
                          {dropPos === 'before' && (
                            <div className="absolute -top-1 left-0 right-0 z-10 h-0.5 rounded-full bg-blue-500" />
                          )}
                          <button
                            type="button"
                            className={`flex w-full items-center space-x-3 rounded-lg p-2 text-left transition-all duration-200 ease-out hover:bg-gray-50 ${dragging ? 'opacity-40' : ''}`}
                            disabled={isRunning}
                            onClick={() => toggleCase(c.case_id)}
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
                <h4 className="text-sm font-medium text-gray-900 mb-4">Advanced Settings</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input 
                    label="Precheck Count" 
                    type="number" 
                    value={config.precheckCount}
                    onChange={(e) => setConfig({...config, precheckCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label="Test Count" 
                    type="number" 
                    value={config.testCount}
                    onChange={(e) => setConfig({...config, testCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label="Concurrent Requests" 
                    type="number" 
                    value={config.concurrentRequests}
                    onChange={(e) => setConfig({...config, concurrentRequests: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label="Timeout (s)" 
                    type="number" 
                    value={config.requestTimeout}
                    onChange={(e) => setConfig({...config, requestTimeout: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <Input 
                    label="Retry Count" 
                    type="number" 
                    value={config.retryCount}
                    onChange={(e) => setConfig({...config, retryCount: parseInt(e.currentTarget.value) || 0})}
                    disabled={isRunning}
                  />
                  <div className="flex flex-col justify-center space-y-3 mt-6">
                    <Checkbox 
                      label="Skip on Precheck Fail" 
                      checked={config.skipOnPrecheckFail}
                      onChange={(e) => setConfig({...config, skipOnPrecheckFail: e.currentTarget.checked})}
                      disabled={isRunning}
                    />
                    <Checkbox 
                      label="Retry on Failure" 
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
                {isRunning ? 'Test Running...' : 'Start Test'}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right Column: Progress */}
        <div className="space-y-6">
          {(status !== 'idle' || runId) && (
            <Card title="Execution Progress">
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium text-gray-700">Global Status</span>
                    <Badge variant={status === 'done' ? 'success' : status === 'error' ? 'danger' : 'primary'}>
                      {status === 'running' ? (globalProgress.phase === 'precheck' ? 'Prechecking' : 'Testing') : status.toUpperCase()}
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
                    <h4 className="text-sm font-medium text-gray-900">Channel Progress</h4>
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
                          {progress.phase === 'precheck' ? 'Precheck' : 'Formal'} - {progress.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              </div>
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
          <h2 className="text-xl font-bold text-gray-900 border-b pb-2">Test Report</h2>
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
        title="Import Test Cases (JSONL)"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportModalOpen(false)}>
              {importResult ? 'Close' : 'Cancel'}
            </Button>
            {!importResult && (
              <Button
                onClick={handleImportSubmit}
                isLoading={importLoading}
                disabled={!importPath.trim() || importLoading}
              >
                Import
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {/* Drag-drop zone */}
          <div
            className={`relative rounded-xl border-2 border-dashed p-8 text-center transition-all duration-200 ease-out ${
              isDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-300 bg-gray-50/40 hover:border-gray-400'
            }`}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleFileDrop}
            onKeyDown={() => undefined}
            tabIndex={0}
            role="button"
            aria-label="Drag and drop JSONL file"
          >
            <svg className="mx-auto h-10 w-10 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-sm text-gray-600 mb-1">
              Drag a JSONL file here to auto-fill the path
            </p>
            <p className="text-xs text-gray-400 mb-3">
              or click to browse for reference
            </p>
            <button
              type="button"
              className="text-sm font-medium text-blue-600 underline transition-colors hover:text-blue-800"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jsonl,.json"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>

          {/* Path input */}
          <div>
            <label htmlFor="import-server-path" className="block text-sm font-medium text-gray-700 mb-1">
              Server file path
            </label>
            <Input
              id="import-server-path"
              placeholder="e.g. ../eval/cases/stress-char.jsonl"
              value={importPath}
              onChange={(e) => setImportPath(e.currentTarget.value)}
              disabled={importLoading}
              fullWidth
            />
            <p className="mt-1 text-xs text-gray-400">
              Enter the JSONL file path accessible from the server.
            </p>
          </div>

          {/* Import result feedback */}
          {importResult && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4">
              <div className="flex items-start">
                <svg className="h-5 w-5 text-green-500 mt-0.5 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <div className="text-sm text-green-800">
                  <p className="font-medium">Import successful</p>
                  <p className="mt-1">
                    Imported: {importResult.imported} | Skipped: {importResult.skipped} | Total: {importResult.total}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Import error feedback */}
          {importError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <div className="flex items-start">
                <svg className="h-5 w-5 text-red-500 mt-0.5 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <div className="text-sm text-red-800">
                  <p className="font-medium">Import failed</p>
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
