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
  Sliders,
  UploadCloud,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { pipelineService } from '../services/pipelineService';
import { Dataset, Pipeline, PipelineRun } from '../types';
import { formatDateTime, formatDuration } from '../utils/formatters';

export const ProcessingPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);

  const [isLoadingDatasets, setIsLoadingDatasets] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentRun, setCurrentRun] = useState<PipelineRun | null>(null);
  const [recentRuns, setRecentRuns] = useState<PipelineRun[]>([]);

  // 1. Initial load of datasets + registered pipelines
  const loadCatalog = async () => {
    try {
      setIsLoadingDatasets(true);
      const [dsRes, pipeRes] = await Promise.all([
        datasetService.getDatasets({ page: 1, page_size: 100 }),
        pipelineService.getPipelines(),
      ]);
      setDatasets(dsRes.items);
      setPipelines(
        pipeRes.items
          .filter((p) => p.enabled)
          .sort((a, b) => a.execution_order - b.execution_order)
      );

      const navState = (location.state as {
        datasetId?: string;
        selectedDatasetId?: string;
        initialRun?: PipelineRun;
      }) || {};
      const stateDatasetId = navState.datasetId || navState.selectedDatasetId;
      const initialId = stateDatasetId || (dsRes.items.length > 0 ? dsRes.items[0].id : '');

      if (navState.initialRun) {
        setCurrentRun(navState.initialRun);
      }

      if (initialId) {
        setSelectedDatasetId(initialId);
        const match = dsRes.items.find((d) => d.id === initialId);
        if (match) setSelectedDataset(match);
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load datasets', err.message);
    } finally {
      setIsLoadingDatasets(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  // 2. When selected dataset changes, load its latest runs cleanly
  useEffect(() => {
    if (!selectedDatasetId) {
      setSelectedDataset(null);
      setRecentRuns([]);
      return;
    }

    const match = datasets.find((d) => d.id === selectedDatasetId);
    if (match) setSelectedDataset(match);

    let cancelled = false;
    const loadDatasetRuns = async () => {
      try {
        const runsRes = await pipelineService.getDatasetRuns(selectedDatasetId, {
          page: 1,
          page_size: 8,
        });
        if (cancelled) return;
        setRecentRuns(runsRes.items);
        setCurrentRun((prev) => {
          if (prev && prev.dataset_id === selectedDatasetId) {
            return prev;
          }
          return runsRes.items.length > 0 ? runsRes.items[0] : null;
        });
      } catch (err) {
        console.error('Error fetching dataset runs:', err);
      }
    };

    loadDatasetRuns();
    return () => {
      cancelled = true;
    };
  }, [selectedDatasetId]);

  // 3. Trigger sequential ETL pipeline execution
  const handleRunPipeline = async () => {
    if (!selectedDatasetId) return;

    try {
      setIsProcessing(true);
      toastCtx?.addToast(
        'info',
        'ETL Execution Started',
        'Sequential data quality pipelines are processing the dataset...'
      );
      const run = await pipelineService.processDataset(selectedDatasetId);
      setCurrentRun(run);

      const [updatedDs, runsRes] = await Promise.all([
        datasetService.getDatasetById(selectedDatasetId),
        pipelineService.getDatasetRuns(selectedDatasetId, { page: 1, page_size: 8 }),
      ]);
      setSelectedDataset(updatedDs);
      setDatasets((prev) => prev.map((d) => (d.id === updatedDs.id ? updatedDs : d)));
      setRecentRuns(runsRes.items);

      if (run.status === 'completed' || run.status === 'success') {
        toastCtx?.addToast(
          'success',
          'ETL Processing Complete',
          `Processed in ${formatDuration(run.execution_duration)}. Cleaned dataset and audit report are ready.`
        );
      } else {
        toastCtx?.addToast(
          'error',
          'Pipeline Run Failed',
          run.error_message || 'Processing encountered errors.'
        );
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
      const cleanName = `cleaned_${selectedDataset.original_filename.replace(/\.[^/.]+$/, '')}.csv`;
      await datasetService.downloadProcessed(selectedDataset.id, cleanName);
      toastCtx?.addToast('success', 'Download Started', cleanName);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  const handleDownloadRaw = async () => {
    if (!selectedDataset) return;
    try {
      await datasetService.downloadRaw(selectedDataset.id, selectedDataset.original_filename);
      toastCtx?.addToast('info', 'Download Started', selectedDataset.original_filename);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  if (isLoadingDatasets) {
    return <LoadingSpinner message="Loading ETL engine & dataset catalog..." />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1D241C] flex items-center gap-2">
            <PlayCircle className="w-5 h-5 text-[#789575]" />
            ETL Engine
          </h1>
          <p className="text-xs text-[#475745] mt-1">
            Execute registered cleaning, deduplication, standardization, and validation pipelines sequentially.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<Sliders className="w-3.5 h-3.5" />}
            onClick={() => navigate('/pipelines')}
          >
            Configure Pipelines ({pipelines.length})
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={loadCatalog}
          >
            Refresh Catalog
          </Button>
        </div>
      </div>

      {/* Dataset Selection & Execution Controls */}
      <Card padding="md" className="border-[#AEB693] bg-[#F3F4E4]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2">
            <label className="text-xs font-semibold text-[#1D241C] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#789575]" />
              Target Dataset
            </label>
            <select
              value={selectedDatasetId}
              onChange={(e) => {
                setCurrentRun(null);
                setSelectedDatasetId(e.target.value);
              }}
              className="w-full px-3 py-2 bg-[#E5E8CE] border border-[#AEB693] rounded-lg text-sm text-[#1D241C] focus:outline-none focus:ring-2 focus:ring-[#789575]"
            >
              {datasets.length === 0 ? (
                <option value="">No datasets available. Upload one first.</option>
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
                <span className="text-[#475745] font-mono">Runs:</span>
                {recentRuns.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setCurrentRun(r)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                      currentRun?.id === r.id
                        ? 'bg-[#789575] text-white border-[#5E7A5B]'
                        : 'bg-[#E5E8CE] text-[#1D241C] border-[#AEB693] hover:bg-[#D5DAB8]'
                    }`}
                  >
                    #{r.id.substring(0, 6)} ({r.status})
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedDataset ? (
            <div className="lg:col-span-4 grid grid-cols-2 gap-3 text-xs pt-5">
              <div className="p-2.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693]">
                <span className="text-[#475745] block text-[10px] uppercase font-mono">Dimensions</span>
                <span className="font-semibold text-[#1D241C]">
                  {selectedDataset.row_count !== null && selectedDataset.row_count !== undefined
                    ? selectedDataset.row_count.toLocaleString()
                    : '\u2014'}{' '}
                  rows &times; {selectedDataset.column_count ?? '\u2014'} cols
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693]">
                <span className="text-[#475745] block text-[10px] uppercase font-mono">Status</span>
                <div className="mt-0.5">
                  <Badge status={selectedDataset.processing_status} size="sm" />
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-4" />
          )}

          <div className="lg:col-span-3 flex justify-end pt-5">
            <Button
              variant="primary"
              size="md"
              className="w-full lg:w-auto"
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
          <Card padding="md" className="border-[#AEB693] bg-[#F3F4E4]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-[#1D241C]">
                    Run #{currentRun.id.substring(0, 8)}
                  </span>
                  <Badge status={currentRun.status} size="sm" />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#475745] mt-2">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5 text-[#789575]" />
                    Duration: {formatDuration(currentRun.execution_duration)}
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
                  icon={<FileText className="w-3.5 h-3.5 text-[#547054]" />}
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
                    icon={<Download className="w-3.5 h-3.5" />}
                    onClick={handleDownloadProcessed}
                  >
                    Download Cleaned
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5 text-[#547054]" />}
                  onClick={handleDownloadRaw}
                >
                  Raw File
                </Button>
              </div>
            </div>

            {currentRun.error_message && (
              <div className="mt-4 p-3 rounded-lg bg-[#EDD0CB] border border-[#C9857D] text-[#7A2922] text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#A8382F] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block">Execution Error:</span>
                  <span>{currentRun.error_message}</span>
                </div>
              </div>
            )}
          </Card>

          {/* Sequential Pipelines Breakdown */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#1D241C] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#789575]" />
              Pipeline Execution Breakdown
            </h3>

            {currentRun.details && currentRun.details.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentRun.details.map((detail, idx) => (
                  <Card
                    key={detail.id || idx}
                    padding="sm"
                    className="border-[#AEB693] bg-[#F3F4E4] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-semibold text-[#1D241C] flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-[#789575] text-white border border-[#5E7A5B] flex items-center justify-center text-[10px] font-mono">
                            {idx + 1}
                          </span>
                          {detail.pipeline_name || detail.pipeline_id}
                        </span>
                        <Badge status={detail.execution_status} size="sm" />
                      </div>

                      <div className="grid grid-cols-2 gap-2 my-3 text-xs">
                        <div className="p-2 rounded bg-[#E5E8CE] border border-[#AEB693]">
                          <span className="text-[10px] text-[#475745] uppercase font-mono block">
                            Detected
                          </span>
                          <span className="font-bold text-[#664A15] font-mono">
                            {detail.detected_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-[#E5E8CE] border border-[#AEB693]">
                          <span className="text-[10px] text-[#475745] uppercase font-mono block">
                            Modified
                          </span>
                          <span className="font-bold text-[#547054] font-mono">
                            {detail.modified_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-[#E5E8CE] border border-[#AEB693]">
                          <span className="text-[10px] text-[#475745] uppercase font-mono block">
                            Removed
                          </span>
                          <span className="font-bold text-[#7A2922] font-mono">
                            {detail.removed_count.toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-[#E5E8CE] border border-[#AEB693]">
                          <span className="text-[10px] text-[#475745] uppercase font-mono block">
                            Flagged
                          </span>
                          <span className="font-bold text-[#1E473E] font-mono">
                            {detail.flagged_count.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {detail.execution_details && (
                      <div className="mt-2 pt-2 border-t border-[#AEB693] text-[10px] font-mono text-[#475745]">
                        {detail.execution_details.summary ? (
                          <p className="line-clamp-2">
                            {JSON.stringify(detail.execution_details.summary)}
                          </p>
                        ) : detail.execution_details.reason ? (
                          <p>{detail.execution_details.reason}</p>
                        ) : (
                          <p className="truncate">
                            Pipeline execution completed successfully.
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            ) : (
              <Card padding="md" className="text-center text-[#475745] text-xs border-[#AEB693]">
                No pipeline details recorded for this run.
              </Card>
            )}
          </div>
        </div>
      ) : (
        <Card padding="lg" className="text-center border-[#AEB693] bg-[#DCE0C2]/60 space-y-4">
          <Activity className="w-10 h-10 text-[#789575] mx-auto" />
          <div>
            <h3 className="text-sm font-semibold text-[#1D241C]">
              {datasets.length === 0
                ? 'No Datasets Available'
                : 'Ready to Execute ETL Pipeline'}
            </h3>
            <p className="text-xs text-[#475745] max-w-lg mx-auto mt-1">
              {datasets.length === 0 ? (
                'Upload a CSV or Excel dataset first to run the sequential ETL engine.'
              ) : (
                <>
                  Select a target dataset above and click{' '}
                  <span className="text-[#547054] font-semibold">&ldquo;Run ETL Pipeline&rdquo;</span>{' '}
                  to execute the {pipelines.length} enabled pipeline stages below:
                </>
              )}
            </p>
          </div>

          {datasets.length === 0 ? (
            <Button
              variant="primary"
              size="sm"
              icon={<UploadCloud className="w-3.5 h-3.5" />}
              onClick={() => navigate('/upload')}
            >
              Go to Upload Dataset
            </Button>
          ) : (
            pipelines.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {pipelines.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-[#F3F4E4] border border-[#AEB693] text-[#1D241C]"
                  >
                    #{p.execution_order} {p.pipeline_name}
                  </span>
                ))}
              </div>
            )
          )}
        </Card>
      )}
    </div>
  );
};
