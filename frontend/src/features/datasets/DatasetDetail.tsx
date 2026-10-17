import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  PlayCircle,
  FileText,
  Clock,
  Activity,
  Layers,
} from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { DatasetSchemaView } from './DatasetSchemaView';
import { ToastContext } from '../../components/layout/AppLayout';
import { datasetService } from '../../services/datasetService';
import { pipelineService } from '../../services/pipelineService';
import { Dataset, DatasetSchemaResponse, DataQualityReport, PipelineRun } from '../../types';
import { formatBytes, formatDateTime, formatDuration } from '../../utils/formatters';

export const DatasetDetail: React.FC = () => {
  const { datasetId } = useParams<{ datasetId: string }>();
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [schemaData, setSchemaData] = useState<DatasetSchemaResponse | null>(null);
  const [qualityReport, setQualityReport] = useState<DataQualityReport | null>(null);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTriggering, setIsTriggering] = useState(false);

  const loadData = async () => {
    if (!datasetId) return;
    try {
      setIsLoading(true);
      const ds = await datasetService.getDatasetById(datasetId);
      setDataset(ds);

      // Concurrently load schema, quality, and runs (handling 404s gracefully)
      const [sRes, qRes, rRes] = await Promise.allSettled([
        datasetService.getDatasetSchema(datasetId),
        datasetService.getDatasetQuality(datasetId),
        pipelineService.getRuns({ dataset_id: datasetId, page_size: 10 }),
      ]);

      if (sRes.status === 'fulfilled') setSchemaData(sRes.value);
      if (qRes.status === 'fulfilled') setQualityReport(qRes.value);
      if (rRes.status === 'fulfilled') setRuns(rRes.value.items);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Error loading dataset', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [datasetId]);

  const handleTriggerRun = async () => {
    if (!datasetId) return;
    try {
      setIsTriggering(true);
      const run = await pipelineService.triggerRun(datasetId);
      toastCtx?.addToast('info', 'ETL Pipeline Triggered', `Execution run: ${run.id.slice(0, 8)}...`);
      loadData();
    } catch (err: any) {
      toastCtx?.addToast('error', 'Trigger Failed', err.message);
    } finally {
      setIsTriggering(false);
    }
  };

  if (isLoading) {
    return <LoadingSpinner message="Loading dataset telemetry..." />;
  }

  if (!dataset) {
    return (
      <EmptyState
        title="Dataset not found"
        description="The requested dataset does not exist or has been removed."
        actionLabel="Back to Registry"
        onAction={() => navigate('/datasets')}
      />
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => navigate('/datasets')}
          >
            Registry
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-slate-100">
                {dataset.name}
              </h2>
              <Badge status={dataset.status} size="sm" />
            </div>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              ID: {dataset.id}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            isLoading={isTriggering}
            icon={<PlayCircle className="w-4 h-4" />}
            onClick={handleTriggerRun}
          >
            Trigger ETL Pipeline
          </Button>
        </div>
      </div>

      {/* Overview Metadata Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card padding="sm">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <FileText className="w-4 h-4 text-slate-400" />
            <span>Original File</span>
          </div>
          <p className="mt-2 text-sm font-semibold font-mono text-slate-200 truncate">
            {dataset.original_filename}
          </p>
          <span className="text-xs text-slate-400">{formatBytes(dataset.file_size_bytes)}</span>
        </Card>

        <Card padding="sm">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Warehouse Table</span>
          </div>
          <p className="mt-2 text-sm font-semibold font-mono text-indigo-300 truncate">
            {dataset.target_table_name || 'Pending ETL'}
          </p>
          <span className="text-xs text-slate-400">MySQL Analytics Schema</span>
        </Card>

        <Card padding="sm">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>Profile Dimensions</span>
          </div>
          <p className="mt-2 text-sm font-semibold font-mono text-slate-200">
            {dataset.column_count ?? '—'} cols &bull; {dataset.row_count ?? '—'} rows
          </p>
          <span className="text-xs text-slate-400">Schema Inferred</span>
        </Card>

        <Card padding="sm">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>Registered</span>
          </div>
          <p className="mt-2 text-xs font-semibold text-slate-200">
            {formatDateTime(dataset.created_at)}
          </p>
          <span className="text-xs text-slate-400">UTC System Time</span>
        </Card>
      </div>

      {/* Cloud Storage Paths */}
      <Card title="Cloud Storage Locations" subtitle="Private Supabase bucket mapping">
        <div className="space-y-3 font-mono text-xs">
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 uppercase text-[10px] block font-bold">Raw Bucket</span>
              <span className="text-slate-200">{dataset.raw_storage_path}</span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 self-start sm:self-auto">
              Immutable Original
            </span>
          </div>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 uppercase text-[10px] block font-bold">Processed Bucket</span>
              <span className="text-slate-300">
                {dataset.processed_storage_path || 'Awaiting successful PySpark transformation run'}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] bg-slate-850 text-slate-400 border border-slate-700 self-start sm:self-auto">
              Curated Parquet/CSV
            </span>
          </div>
        </div>
      </Card>

      {/* Schema Inferred Preview */}
      <Card title="Inferred Schema Preview" subtitle="Structural attributes and column definitions">
        <DatasetSchemaView
          schema={schemaData?.schema_definition}
          detectedDelimiter={schemaData?.detected_delimiter}
          detectedEncoding={schemaData?.detected_encoding}
        />
      </Card>

      {/* Data Quality Summary */}
      <Card title="Data Quality & Profiling" subtitle="Validation statistics and rejected rows">
        {qualityReport ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400">Total Records</span>
                <p className="text-base font-bold font-mono text-slate-100 mt-1">{qualityReport.total_records}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-emerald-400">Valid Records</span>
                <p className="text-base font-bold font-mono text-emerald-300 mt-1">{qualityReport.valid_records}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-rose-400">Rejected Records</span>
                <p className="text-base font-bold font-mono text-rose-300 mt-1">{qualityReport.rejected_records}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-amber-400">Duplicate Rows</span>
                <p className="text-base font-bold font-mono text-amber-300 mt-1">{qualityReport.duplicate_rows}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-cyan-400">Missing Values</span>
                <p className="text-base font-bold font-mono text-cyan-300 mt-1">{qualityReport.missing_values_count}</p>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            title="Quality Metrics Awaiting Pipeline Run"
            description="PySpark validation rules, missing values profiling, and duplicate counts will be generated during the generic_csv_etl run."
            actionLabel="Run Pipeline Now"
            onAction={handleTriggerRun}
          />
        )}
      </Card>

      {/* Dataset Pipeline Run History */}
      <Card title="Dataset Execution Runs" subtitle="Execution history specifically for this dataset">
        {runs.length === 0 ? (
          <EmptyState
            title="No runs yet for this dataset"
            description="Trigger an ETL workflow to execute the PySpark transformation job."
          />
        ) : (
          <div className="divide-y divide-slate-800">
            {runs.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold text-slate-200">Run {r.id.slice(0, 8)}...</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Trigger: {r.trigger_type} &bull; Duration: {formatDuration(r.duration_seconds)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge status={r.status} size="sm" />
                  <span className="text-[10px] font-mono text-slate-400">{formatDateTime(r.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
