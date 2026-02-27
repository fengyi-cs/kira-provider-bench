import { useState, useMemo, useCallback, useEffect } from 'preact/hooks';
import type { JSX } from 'preact';
import { useChannels } from '../hooks/useChannels';
import { importAssembly } from '../api/assemblies';
import { discoverChannelModels } from '../api/channels';
import type {
  Channel,
  CreateChannelInput,
  DiscoveredModelOption,
  UpdateChannelInput,
} from '../types';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Select } from '../components/Select';
import { Modal } from '../components/Modal';
import { SearchInput } from '../components/SearchInput';
import { EmptyState } from '../components/EmptyState';
import { Checkbox } from '../components/Checkbox';
import { Badge } from '../components/Badge';
import { useDragSort } from '../hooks/useDragSort';
import { useI18n } from '../i18n';

export function ChannelsPage() {
  const { t } = useI18n();
  const {
    channels,
    isLoading,
    error,
    addChannel,
    editChannel,
    removeChannel,
    removeChannels,
    reorderChannels,
  } = useChannels();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [formData, setFormData] = useState<Partial<CreateChannelInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modelOptions, setModelOptions] = useState<DiscoveredModelOption[]>([]);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [modelProvider, setModelProvider] = useState<string | null>(null);

  // Import state
  const [importPath, setImportPath] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [fileMessage, setFileMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Drag and drop
  const getChannelId = useCallback((ch: Channel) => ch.id, []);
  const handleReorder = useCallback((newChannels: Channel[]) => {
    reorderChannels(newChannels);
  }, [reorderChannels]);
  const { getDragProps, isDragging, getDropPosition, performReorder } = useDragSort({
    getId: getChannelId,
    onReorder: handleReorder,
  });

  const filteredChannels = useMemo(() => {
    if (!searchQuery) return channels;
    const lowerQuery = searchQuery.toLowerCase();
    return channels.filter(ch => ch.name.toLowerCase().includes(lowerQuery));
  }, [channels, searchQuery]);

  const handleSelectAll = (e: JSX.TargetedEvent<HTMLInputElement>) => {
    if (e.currentTarget.checked) {
      setSelectedIds(new Set(filteredChannels.map(ch => ch.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(id);
    } else {
      newSelected.delete(id);
    }
    setSelectedIds(newSelected);
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    setActionError(null);
    try {
      await removeChannels(Array.from(selectedIds));
      setSelectedIds(new Set());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('channels.importFailed'));
    }
  };

  const handleOpenModal = (channel?: Channel) => {
    if (channel) {
      setEditingChannel(channel);
      setFormData({
        name: channel.name,
        provider_name: channel.provider_name,
        base_url: channel.base_url,
        api_key: channel.api_key,
        model: channel.model,
      });
    } else {
      setEditingChannel(null);
      setFormData({
        name: '',
        provider_name: '',
        base_url: '',
        api_key: '',
        model: '',
      });
    }
    setFormError(null);
    setModelError(null);
    setModelProvider(null);
    setModelOptions([]);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingChannel(null);
    setFormData({});
    setModelOptions([]);
    setModelError(null);
    setModelProvider(null);
  };

  const canDiscoverModels = Boolean(formData.base_url?.trim() && formData.api_key?.trim());

  const fetchModelOptions = useCallback(async () => {
    if (!canDiscoverModels) {
      setModelOptions([]);
      setModelError(null);
      setModelProvider(null);
      return;
    }

    setIsModelLoading(true);
    setModelError(null);
    try {
      const result = await discoverChannelModels({
        base_url: formData.base_url?.trim() ?? '',
        api_key: formData.api_key?.trim() ?? '',
        provider_name: formData.provider_name?.trim() || undefined,
      });
      setModelOptions(result.models);
      setModelProvider(result.provider);
      if (!formData.model && result.models.length > 0) {
        setFormData((prev) => ({ ...prev, model: result.models[0]?.id ?? '' }));
      }
      if (result.models.length === 0) {
        setModelError(t('channels.modelEmpty'));
      }
    } catch (error) {
      setModelOptions([]);
      setModelProvider(null);
      const message = error instanceof Error ? error.message : t('channels.modelDiscoverFailed');
      setModelError(message);
    } finally {
      setIsModelLoading(false);
    }
  }, [canDiscoverModels, formData.api_key, formData.base_url, formData.model, formData.provider_name, t]);

  useEffect(() => {
    if (!isModalOpen || !canDiscoverModels) return;
    const timer = window.setTimeout(() => {
      void fetchModelOptions();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [isModalOpen, canDiscoverModels, fetchModelOptions]);

  const handleFormSubmit = async (e: JSX.TargetedEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (
      !formData.name?.trim()
      || !formData.provider_name?.trim()
      || !formData.base_url?.trim()
      || !formData.api_key?.trim()
      || !formData.model?.trim()
    ) {
      setFormError(t('channels.formRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingChannel) {
        await editChannel(editingChannel.id, formData as UpdateChannelInput);
      } else {
        await addChannel(formData as CreateChannelInput);
      }
      handleCloseModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('channels.importFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImport = async () => {
    if (!importPath) {
      setImportMessage({ type: 'error', text: t('channels.importPathRequired') });
      return;
    }

    setIsImporting(true);
    setImportMessage(null);
    try {
      await importAssembly({ path: importPath });
      setImportMessage({ type: 'success', text: t('channels.importSuccess') });
      setImportPath('');
    } catch (err) {
      setImportMessage({ type: 'error', text: err instanceof Error ? err.message : t('channels.importFailed') });
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileUpload = (e: JSX.TargetedEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        
        if (!parsed.header_template || !parsed.footer_template || !parsed.user_content_template) {
          setFileMessage({ type: 'error', text: t('channels.invalidTemplate') });
          return;
        }
        
        setFileMessage({ 
          type: 'success', 
          text: t('channels.validTemplate') 
        });
      } catch (err) {
        setFileMessage({ type: 'error', text: t('channels.parseFailed') });
      }
    };
    reader.onerror = () => {
      setFileMessage({ type: 'error', text: t('channels.readFailed') });
    };
    reader.readAsText(file);
    
    e.currentTarget.value = '';
  };

  // Trigger reorder on drag state change (when a drop occurs)
  const handleChannelDrop = (e: DragEvent) => {
    e.preventDefault();
    performReorder(searchQuery ? channels : filteredChannels);
  };

  if (isLoading && channels.length === 0) {
    return (
      <div className="p-6 space-y-4 animate-page-transition">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse"></div>
        <div className="flex gap-4">
          <div className="h-10 w-64 bg-gray-200 rounded animate-pulse"></div>
          <div className="h-10 w-24 bg-gray-200 rounded animate-pulse"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-48 bg-gray-200 rounded-lg animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-page-transition">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">{t('channels.title')}</h1>
        <Button onClick={() => handleOpenModal()}>{t('channels.add')}</Button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full sm:w-auto">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={t('channels.searchPlaceholder')}
            debounceMs={300}
            className="w-full sm:w-64"
          />
          {selectedIds.size > 0 && (
            <Button variant="danger" size="sm" onClick={handleBatchDelete} className="w-full sm:w-auto">
              {t('channels.deleteSelected', { count: selectedIds.size })}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Checkbox
            id="select-all"
            checked={selectedIds.size === filteredChannels.length && filteredChannels.length > 0}
            onChange={handleSelectAll}
            label={t('common.selectAll')}
          />
        </div>
      </div>

      {filteredChannels.length === 0 ? (
        <EmptyState
          title={searchQuery ? t('channels.noSearch') : t('channels.noData')}
          description={searchQuery ? t('channels.noSearchDesc') : t('channels.noDataDesc')}
          action={!searchQuery && <Button onClick={() => handleOpenModal()}>{t('channels.add')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredChannels.map(channel => {
            const dragProps = getDragProps(channel);
            const dragging = isDragging(channel);
            const dropPos = getDropPosition(channel);
            return (
              <div
                key={channel.id}
                className={`relative transition-all duration-200 ease-out ${dragging ? 'opacity-40 scale-95' : ''}`}
              >
                {dropPos === 'before' && (
                  <div className="absolute -top-2 left-0 right-0 z-10 h-1 rounded-full bg-blue-500" />
                )}
                <Card className="h-full flex flex-col transition-shadow duration-200 hover:shadow-md">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="text-gray-400 cursor-grab active:cursor-grabbing select-none"
                        title={t('channels.dragReorder')}
                        aria-label={t('channels.reorderAria', { name: channel.name })}
                        {...dragProps}
                        onDrop={(e) => { dragProps.onDrop(e); handleChannelDrop(e); }}
                      >
                        <svg className="w-5 h-5" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                        </svg>
                      </button>
                      <div className="cursor-default">
                        <Checkbox
                          checked={selectedIds.has(channel.id)}
                          onChange={(e) => handleSelect(channel.id, e.currentTarget.checked)}
                        />
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900">{channel.name}</h3>
                        <p className="text-sm text-gray-500">{channel.provider_name}</p>
                      </div>
                    </div>
                    <Badge variant="success">{t('channels.active')}</Badge>
                  </div>
                  
                  <div className="space-y-2 flex-grow text-sm">
                    <div className="flex flex-col">
                      <span className="text-gray-500 text-xs">{t('channels.model')}</span>
                      <span className="truncate rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono" title={channel.model}>
                        {channel.model || '-'}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-gray-500 text-xs">{t('channels.baseUrl')}</span>
                      <span className="truncate rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono" title={channel.base_url}>
                        {channel.base_url}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
                    <Button variant="secondary" size="sm" onClick={() => handleOpenModal(channel)}>
                      {t('common.edit')}
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => removeChannel(channel.id)}>
                      {t('common.delete')}
                    </Button>
                  </div>
                </Card>
                {dropPos === 'after' && (
                  <div className="absolute -bottom-2 left-0 right-0 z-10 h-1 rounded-full bg-blue-500" />
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8">
        <Card title={t('channels.importAssembly')}>
          <div className="space-y-6">
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-gray-900">{t('channels.validateFile')}</h3>
              <p className="text-sm text-gray-600">{t('channels.validateFileDesc')}</p>
              <div className="flex items-center gap-4">
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>
              {fileMessage && (
                <div className={`rounded-lg border px-3 py-2 text-sm ${fileMessage.type === 'success' ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {fileMessage.text}
                </div>
              )}
            </div>

            <div className="border-t border-gray-200"></div>

            <div className="space-y-2">
              <h3 className="text-sm font-medium text-gray-900">{t('channels.importPath')}</h3>
              <p className="text-sm text-gray-600">{t('channels.importPathDesc')}</p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Input
                  value={importPath}
                  onInput={(e) => setImportPath(e.currentTarget.value)}
                  placeholder={t('channels.importPathPlaceholder')}
                  fullWidth
                />
                <Button onClick={handleImport} isLoading={isImporting} className="w-full sm:w-auto">
                  {t('common.import')}
                </Button>
              </div>
              {importMessage && (
                <div className={`rounded-lg border px-3 py-2 text-sm ${importMessage.type === 'success' ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {importMessage.text}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingChannel ? t('channels.edit') : t('channels.add')}
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          )}
          
          <Input
            label={t('channels.name')}
            value={formData.name || ''}
            onInput={(e) => setFormData({ ...formData, name: e.currentTarget.value })}
            required
            fullWidth
          />
          
          <Input
            label={t('channels.provider')}
            value={formData.provider_name || ''}
            onInput={(e) => setFormData({ ...formData, provider_name: e.currentTarget.value })}
            fullWidth
          />
          
          <Input
            label={t('channels.baseUrl')}
            type="url"
            value={formData.base_url || ''}
            onInput={(e) => setFormData({ ...formData, base_url: e.currentTarget.value })}
            required
            fullWidth
          />
          
          <Input
            label={t('channels.apiKey')}
            type="password"
            value={formData.api_key || ''}
            onInput={(e) => setFormData({ ...formData, api_key: e.currentTarget.value })}
            fullWidth
          />
          
          <div className="space-y-2">
            <Select
              label={t('channels.modelSelect')}
              value={formData.model || ''}
              onChange={(value) => setFormData({ ...formData, model: value as string })}
              options={modelOptions.map((item) => ({ value: item.id, label: item.label }))}
              placeholder={
                isModelLoading
                  ? t('channels.modelLoading')
                  : (canDiscoverModels ? t('channels.modelSelectPlaceholder') : t('channels.modelSelectPlaceholder'))
              }
              disabled={isModelLoading || !canDiscoverModels}
              fullWidth
            />
            <div className="flex items-center justify-between gap-3 text-xs text-gray-500">
              <span>
                {modelProvider
                  ? t('channels.modelSource', { provider: modelProvider })
                  : t('channels.modelEmpty')}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void fetchModelOptions()}
                disabled={!canDiscoverModels}
              >
                {t('channels.modelRefresh')}
              </Button>
            </div>
            {modelError && <p className="text-xs text-red-600">{modelError}</p>}
          </div>

          <Input
            label={t('channels.modelManual')}
            placeholder={t('channels.modelManualPlaceholder')}
            value={formData.model || ''}
            onInput={(e) => setFormData({ ...formData, model: e.currentTarget.value })}
            fullWidth
          />

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="secondary" onClick={handleCloseModal}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
