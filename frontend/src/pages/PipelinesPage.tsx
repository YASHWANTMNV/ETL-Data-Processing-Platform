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

  const fetchPipelines = async () => {
    try {
      setIsLoading(true);
      const res = await pipelineService.getPipelines();
      // Ensure sorted by execution order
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
      setPipelines((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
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

  if (isLoading) {
    return <LoadingSpinner message="Loading pipeline registry..." />;
  }

  const enabledCount = pipelines.filter((p) => p.enabled).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-400" />
            Pipeline Registry
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Centrally configured ETL processing stages executed in sequential order.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
            <span className="text-slate-400">Active Pipelines:</span>
            <span className="font-semibold text-emerald-400">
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
      <Card className="p-4 bg-slate-900/50 border-slate-800">
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <Workflow className="w-4 h-4 text-indigo-400 flex-shrink-0" />
          <span className="font-semibold text-slate-200">Execution Sequence:</span>
          <div className="flex flex-wrap items-center gap-2">
            {pipelines.map((p, idx) => (
              <React.Fragment key={p.id}>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                    p.enabled
                      ? 'bg-indigo-950/60 text-indigo-300 border-indigo-700/50'
                      : 'bg-slate-900 text-slate-500 border-slate-800 line-through'
                  }`}
                >
                  {p.execution_order}. {p.pipeline_name}
                </span>
                {idx < pipelines.length - 1 && (
                  <span className="text-slate-600 font-bold">&rarr;</span>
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
          const isToggling = togglingId === pipe.id;

          return (
            <Card
              key={pipe.id}
              className={`p-5 transition-all duration-150 border ${
                pipe.enabled
                  ? 'border-slate-800/80 bg-slate-900/40 hover:border-slate-700'
                  : 'border-slate-800/40 bg-slate-950/40 opacity-75'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm border flex-shrink-0 ${
                      pipe.enabled
                        ? 'bg-indigo-600/20 text-indigo-400 border-indigo-500/40'
                        : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}
                  >
                    #{pipe.execution_order}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-slate-100">
                        {pipe.pipeline_name}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        module: {pipe.module_name}
                      </span>
                      {pipe.enabled ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Enabled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-800/60 border border-slate-700 px-2 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" /> Disabled
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                      {pipe.description || 'No description provided.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-auto">
                  <button
                    onClick={() => toggleConfigExpand(pipe.id)}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-colors"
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

              {/* Collapsible Configuration Viewer */}
              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-slate-800/80">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Settings2 className="w-3.5 h-3.5 text-indigo-400" />
                      Runtime Parameters & Rules
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Registered: {formatDateTime(pipe.created_at)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 font-mono text-xs text-slate-300 overflow-x-auto">
                    <pre className="whitespace-pre-wrap">
                      {pipe.configuration
                        ? JSON.stringify(pipe.configuration, null, 2)
                        : '// Default configuration applied at engine execution'}
                    </pre>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
