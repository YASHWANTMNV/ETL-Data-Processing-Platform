import React, { useState, useEffect, useContext } from 'react';
import {
  Workflow,
  CheckCircle2,
  XCircle,
  Settings2,
  RefreshCw,
  Power,
  ChevronDown,
  ChevronUp,
  Sliders,
  Pencil,
  Save,
  X,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ToastContext } from '../components/layout/AppLayout';
import { pipelineService } from '../services/pipelineService';
import { Pipeline } from '../types';
import { formatDateTime } from '../utils/formatters';

export const PipelinesPage: React.FC = () => {
  const toastCtx = useContext(ToastContext);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [expandedConfig, setExpandedConfig] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({});
  const [savingConfigId, setSavingConfigId] = useState<string | null>(null);

  const fetchPipelines = async () => {
    try {
      setIsLoading(true);
      const res = await pipelineService.getPipelines();
      const sorted = [...res.items].sort((a, b) => a.execution_order - b.execution_order);
      setPipelines(sorted);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Fetch Error', err.message || 'Failed to load pipeline registry.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPipelines();
  }, []);

  const handleToggle = async (pipeline: Pipeline) => {
    try {
      setTogglingId(pipeline.id);
      const updated = await pipelineService.togglePipeline(pipeline.id, !pipeline.enabled);
      setPipelines((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toastCtx?.addToast(
        'success',
        'Pipeline Updated',
        `'${pipeline.pipeline_name}' is now ${updated.enabled ? 'enabled' : 'disabled'}.`
      );
    } catch (err: any) {
      toastCtx?.addToast('error', 'Update Failed', err.message || 'Failed to toggle pipeline.');
    } finally {
      setTogglingId(null);
    }
  };

  const toggleConfigExpand = (id: string) => {
    setExpandedConfig((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleStartEditConfig = (pipe: Pipeline) => {
    setExpandedConfig((prev) => ({ ...prev, [pipe.id]: true }));
    setEditingId(pipe.id);
    setConfigDrafts((prev) => ({
      ...prev,
      [pipe.id]: JSON.stringify(pipe.configuration || {}, null, 2),
    }));
  };

  const handleSaveConfig = async (pipe: Pipeline) => {
    const rawDraft = configDrafts[pipe.id] ?? '{}';
    let parsedConfig: Record<string, any>;
    try {
      parsedConfig = JSON.parse(rawDraft);
      if (typeof parsedConfig !== 'object' || parsedConfig === null || Array.isArray(parsedConfig)) {
        toastCtx?.addToast('error', 'Invalid Configuration', 'Configuration must be a valid JSON object.');
        return;
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'JSON Syntax Error', err.message || 'Invalid JSON configuration.');
      return;
    }

    try {
      setSavingConfigId(pipe.id);
      const updated = await pipelineService.togglePipeline(pipe.id, pipe.enabled, parsedConfig);
      setPipelines((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditingId(null);
      toastCtx?.addToast(
        'success',
        'Configuration Saved',
        `Updated runtime rules for '${pipe.pipeline_name}'.`
      );
    } catch (err: any) {
      toastCtx?.addToast('error', 'Save Failed', err.message || 'Failed to save configuration.');
    } finally {
      setSavingConfigId(null);
    }
  };

  if (isLoading) {
    return <LoadingSpinner message="Loading pipeline registry..." />;
  }

  const enabledCount = pipelines.filter((p) => p.enabled).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1D241C] flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[#789575]" />
            Pipeline Registry
          </h1>
          <p className="text-xs text-[#475745] mt-1">
            Centrally configured ETL processing stages stored in MySQL and executed sequentially.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F3F4E4] border border-[#AEB693] text-xs">
            <span className="text-[#475745]">Active Pipelines:</span>
            <span className="font-bold text-[#547054]">
              {enabledCount} / {pipelines.length}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={fetchPipelines}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Sequential Execution Pipeline Banner */}
      <Card padding="sm" className="bg-[#D5DAB8] border-[#AEB693]">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#1D241C]">
          <Workflow className="w-4 h-4 text-[#547054] flex-shrink-0" />
          <span className="font-semibold text-[#1D241C]">Execution Sequence:</span>
          <div className="flex flex-wrap items-center gap-2">
            {pipelines.map((p, idx) => (
              <React.Fragment key={p.id}>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                    p.enabled
                      ? 'bg-[#789575] text-white border-[#5E7A5B] font-semibold'
                      : 'bg-[#E5E8CE] text-[#5B6B58] border-[#AEB693] line-through'
                  }`}
                >
                  {p.execution_order}. {p.pipeline_name}
                </span>
                {idx < pipelines.length - 1 && (
                  <span className="text-[#547054] font-bold">&rarr;</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </Card>

      {/* Pipelines List */}
      <div className="space-y-3">
        {pipelines.map((pipe) => {
          const isExpanded = !!expandedConfig[pipe.id];
          const isEditing = editingId === pipe.id;
          const isToggling = togglingId === pipe.id;
          const isSavingConfig = savingConfigId === pipe.id;

          return (
            <Card
              key={pipe.id}
              padding="md"
              className={`transition-all duration-150 border ${
                pipe.enabled
                  ? 'border-[#AEB693] bg-[#F3F4E4] hover:border-[#789575]'
                  : 'border-[#C4CAA8] bg-[#DCE0C2]/70 opacity-80'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm border flex-shrink-0 ${
                      pipe.enabled
                        ? 'bg-[#789575] text-white border-[#5E7A5B]'
                        : 'bg-[#D5DAB8] text-[#475745] border-[#AEB693]'
                    }`}
                  >
                    #{pipe.execution_order}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-[#1D241C]">
                        {pipe.pipeline_name}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#E5E8CE] text-[#1D241C] border border-[#AEB693] font-medium">
                        module: {pipe.module_name}
                      </span>
                      {pipe.enabled ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#283B26] bg-[#789575]/20 border border-[#789575] px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Enabled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475745] bg-[#D5DAB8] border border-[#AEB693] px-2 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" /> Disabled
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475745] mt-1 max-w-2xl leading-relaxed">
                      {pipe.description || 'No description provided.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-auto">
                  <button
                    type="button"
                    onClick={() => toggleConfigExpand(pipe.id)}
                    className="flex items-center gap-1.5 text-xs text-[#314431] hover:text-[#1D241C] px-2.5 py-1.5 rounded-lg hover:bg-[#E5E8CE] border border-transparent hover:border-[#AEB693] transition-colors font-medium"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Configuration</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <Button
                    variant={pipe.enabled ? 'secondary' : 'primary'}
                    size="sm"
                    isLoading={isToggling}
                    icon={<Power className="w-3.5 h-3.5" />}
                    onClick={() => handleToggle(pipe)}
                  >
                    {pipe.enabled ? 'Disable' : 'Enable'}
                  </Button>
                </div>
              </div>

              {/* Collapsible Configuration Viewer / Editor */}
              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-[#AEB693] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1D241C] flex items-center gap-1.5">
                      <Settings2 className="w-3.5 h-3.5 text-[#789575]" />
                      Runtime Parameters &amp; Rules
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#475745] font-mono">
                        Registered: {formatDateTime(pipe.created_at)}
                      </span>
                      {!isEditing ? (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Pencil className="w-3 h-3" />}
                          onClick={() => handleStartEditConfig(pipe)}
                        >
                          Edit Config
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<X className="w-3 h-3" />}
                            onClick={() => setEditingId(null)}
                            disabled={isSavingConfig}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={isSavingConfig}
                            icon={<Save className="w-3 h-3" />}
                            onClick={() => handleSaveConfig(pipe)}
                          >
                            Save Config
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <textarea
                      rows={7}
                      value={configDrafts[pipe.id] ?? '{}'}
                      onChange={(e) =>
                        setConfigDrafts((prev) => ({ ...prev, [pipe.id]: e.target.value }))
                      }
                      className="w-full p-3 rounded-lg bg-[#E5E8CE] border border-[#789575] font-mono text-xs text-[#1D241C] focus:outline-none focus:ring-2 focus:ring-[#789575]"
                    />
                  ) : (
                    <div className="p-3 rounded-lg bg-[#E5E8CE] border border-[#AEB693] font-mono text-xs text-[#1D241C] overflow-x-auto">
                      <pre className="whitespace-pre-wrap">
                        {pipe.configuration
                          ? JSON.stringify(pipe.configuration, null, 2)
                          : '// Default configuration applied at engine execution'}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
