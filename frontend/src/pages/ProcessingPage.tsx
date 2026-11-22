import React, { useState, useEffect, useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  PlayCircle,
  Database,
  AlertTriangle,
  Clock,
  Download,
  FileText,
  Activity,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { pipelineService } from '../services/pipelineService';
import { Dataset, PipelineRun } from '../types';
import { formatDateTime } from '../utils/formatters';

export const ProcessingPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);

  const [isLoadingDatasets, setIsLoadingDatasets] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentRun, setCurrentRun] = useState<PipelineRun | null>(null);
  const [recentRuns, setRecentRuns] = useState<PipelineRun[]>([]);

  // 1. Initial Load of Datasets
  const loadDatasets = async () => {
    try {
      setIsLoadingDatasets(true);
      const res = await datasetService.getDatasets({ page: 1, page_size: 100 });
      setDatasets(res.items);

      // Check if datasetId was passed via location.state or query param
      const stateDatasetId = (location.state as any)?.datasetId;
      const initialId = stateDatasetId || (res.items.length > 0 ? res.items[0].id : '');
      if (initialId) {
        setSelectedDatasetId(initialId);
        const match = res.items.find((d) => d.id === initialId);
        if (match) setSelectedDataset(match);
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load datasets', err.message);
    } finally {
      setIsLoadingDatasets(false);
    }
  };

  useEffect(() => {
    loadDatasets();
  }, []);

  // 2. When selected dataset changes, load its details and latest runs
  useEffect(() => {
    if (!selectedDatasetId) return;
    const match = datasets.find((d) => d.id === selectedDatasetId);
    if (match) setSelectedDataset(match);

    const loadDatasetRuns = async () => {
      try {
        const runsRes = await pipelineService.getDatasetRuns(selectedDatasetId, { page: 1, page_size: 5 });
        setRecentRuns(runsRes.items);
        if (runsRes.items.length > 0 && !currentRun) {
          // Default to most recent run
          setCurrentRun(runsRes.items[0]);
        }
      } catch (err) {
        console.error('Error fetching dataset runs:', err);
      }
    };
    loadDatasetRuns();
  }, [selectedDatasetId, datasets]);

  // 3. Trigger ETL Process
  const handleRunPipeline = async () => {
    if (!selectedDatasetId) return;

    try {
      setIsProcessing(true);
      toastCtx?.addToast('info', 'ETL Execution Started', 'Sequential data quality pipelines are processing the dataset...');
      const run = await pipelineService.processDataset(selectedDatasetId);
      setCurrentRun(run);

      // Refresh dataset details and runs
      const [updatedDs, runsRes] = await Promise.all([
        datasetService.getDatasetById(selectedDatasetId),
        pipelineService.getDatasetRuns(selectedDatasetId, { page: 1, page_size: 5 }),
      ]);
      setSelectedDataset(updatedDs);
      setRecentRuns(runsRes.items);

      if (run.status === 'completed' || run.status === 'success') {
        toastCtx?.addToast(
          'success',
          'ETL Processing Complete',
          `Processed in ${run.execution_duration ? Math.round(run.execution_duration) : 0}ms. Processed dataset and audit report are ready.`
        );
      } else {
        toastCtx?.addToast('error', 'Pipeline Run Failed', run.error_message || 'Processing encountered errors.');
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Execution Error', err.message || 'Failed to process dataset.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadProcessed = async () => {
    if (!selectedDataset) return;
    try {
      await datasetService.downloadProcessedDataset(
        selectedDataset.id,
        `processed_${selectedDataset.original_filename}`
      );
      toastCtx?.addToast('success', 'Download Started', 'Downloading processed dataset.');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  const handleDownloadRaw = async () => {
    if (!selectedDataset) return;
    try {
      await datasetService.downloadRawDataset(selectedDataset.id, selectedDataset.original_filename);
      toastCtx?.addToast('success', 'Download Started', 'Downloading original raw dataset.');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  if (isLoadingDatasets) {
    return <LoadingSpinner message="Loading dataset catalog..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <PlayCircle className="w-5 h-5 text-indigo-400" />
            ETL Pipeline Execution Engine
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Execute registered cleaning, deduplication, and validation pipelines sequentially.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={loadDatasets}
        >
          Refresh Catalog
        </Button>
      </div>

      {/* Dataset Selection & Execution Controls */}
      <Card className="p-5 border-slate-800 bg-slate-900/60">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-2">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-400" />
              Target Dataset
            </label>
            <select
              value={selectedDatasetId}
              onChange={(e) => {
                setSelectedDatasetId(e.target.value);
                setCurrentRun(null);
              }}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {datasets.length === 0 ? (
                <option value="">No datasets available. Please upload one first.</option>
              ) : (
                datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.dataset_name} ({d.original_filename} - {d.file_format.toUpperCase()})
                  </option>
                ))
              )}
            </select>
            {recentRuns.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-slate-500 font-mono">Runs:</span>
                {recentRuns.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setCurrentRun(r)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                      currentRun?.id === r.id
                        ? 'bg-indigo-900/60 text-indigo-300 border-indigo-700'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    #{r.id.substring(0, 6)} ({r.status})
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedDataset && (
            <div className="lg:col-span-4 grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-mono">Dimensions</span>
                <span className="font-semibold text-slate-200">
                  {selectedDataset.row_count ? selectedDataset.row_count.toLocaleString() : '\u2014'} rows &times; {selectedDataset.column_count || '\u2014'} cols
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-mono">Status</span>
                <div className="mt-0.5">
                  <Badge status={selectedDataset.processing_status} size="sm" />
                </div>
              </div>
            </div>
          )}

          <div className="lg:col-span-3 flex justify-end">
            <Button
              variant="primary"
              size="md"
              className="w-full lg:w-auto shadow-lg shadow-indigo-600/20"
              isLoading={isProcessing}
              disabled={!selectedDatasetId || isProcessing}
              icon={<PlayCircle className="w-4 h-4" />}
              onClick={handleRunPipeline}
            >
              {isProcessing ? 'Processing Pipelines...' : 'Run ETL Pipeline'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Execution Results View */}
      {currentRun ? (
        <div className="space-y-6">
          {/* Run Summary Banner */}
          <Card className="p-5 border-slate-800 bg-slate-900/40">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-slate-100">
                    Run #{currentRun.id.substring(0, 8)}
                  </span>
                  <Badge status={currentRun.status} size="sm" />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 mt-2">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Duration: {currentRun.execution_duration ? `${Math.round(currentRun.execution_duration)}ms` : '\u2014'}
                  </span>
                  <span>Started: {formatDateTime(currentRun.started_at)}</span>
                  {currentRun.completed_at && (
                    <span>Completed: {formatDateTime(currentRun.completed_at)}</span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  icon={<FileText className="w-3.5 h-3.5 text-indigo-400" />}
                  onClick={() =>
                    navigate('/reports', {
                      state: { runId: currentRun.id, datasetId: selectedDataset?.id },
                    })
                  }
                >
                  View Quality Report
                </Button>

                {selectedDataset?.processed_file_path && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
                    onClick={handleDownloadProcessed}
                  >
                    Download Cleaned
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5 text-slate-400" />}
                  onClick={handleDownloadRaw}
                >
                  Raw File
                </Button>
              </div>
            </div>

            {currentRun.error_message && (
              <div className="mt-4 p-3 rounded-lg bg-rose-950/40 border border-rose-800/80 text-rose-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block">Execution Error:</span>
                  <span>{currentRun.error_message}</span>
                </div>
              </div>
            )}
          </Card>

          {/* Sequential Pipelines Breakdown */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              Pipeline Execution Breakdown
            </h3>

            {currentRun.details && currentRun.details.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentRun.details.map((detail, idx) => (
                  <Card
                    key={detail.id || idx}
                    className="p-4 border-slate-800/80 bg-slate-900/50 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 flex items-center justify-center text-[10px] font-mono">
                            {idx + 1}
                          </span>
                          {detail.pipeline_name || detail.pipeline_id}
                        </span>
                        <Badge status={detail.execution_status} size="sm" />
                      </div>

                      {/* Metric Counters */}
                      <div className="grid grid-cols-2 gap-2 my-3 text-xs">
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-mono block">Detected</span>
                          <span className="font-semibold text-amber-400 font-mono">
                            {detail.detected_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-mono block">Modified</span>
                          <span className="font-semibold text-indigo-400 font-mono">
                            {detail.modified_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-mono block">Removed</span>
                          <span className="font-semibold text-rose-400 font-mono">
                            {detail.removed_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-mono block">Flagged</span>
                          <span className="font-semibold text-cyan-400 font-mono">
                            {detail.flagged_count.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Execution Details Snippet */}
                    {detail.execution_details && (
                      <div className="mt-2 pt-2 border-t border-slate-800/60 text-[10px] font-mono text-slate-400">
                        {detail.execution_details.summary ? (
                          <p className="line-clamp-2">{JSON.stringify(detail.execution_details.summary)}</p>
                        ) : detail.execution_details.reason ? (
                          <p>{detail.execution_details.reason}</p>
                        ) : (
                          <p className="truncate">Pipeline execution completed successfully.</p>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="p-6 text-center text-slate-400 text-xs border-slate-800">
                No pipeline details recorded for this run.
              </Card>
            )}
          </div>
        </div>
      ) : (
        <Card className="p-12 text-center border-slate-800 bg-slate-900/30">
          <Activity className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-200">No Pipeline Run Selected</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto mt-1 mb-4">
            Select a target dataset above and click <span className="text-indigo-400 font-semibold">&ldquo;Run ETL Pipeline&rdquo;</span> to execute all registered quality pipelines.
          </p>
        </Card>
      )}
    </div>
  );
};
