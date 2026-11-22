import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  CheckCircle2,
  XCircle,
  PlayCircle,
  Layers,
  ArrowUpRight,
  UploadCloud,
} from 'lucide-react';
import { MetricCard } from './MetricCard';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { datasetService } from '../../services/datasetService';
import { pipelineService } from '../../services/pipelineService';
import { Dataset, PipelineRun } from '../../types';
import { formatBytes, formatDateTime, formatDuration } from '../../utils/formatters';

export const DashboardOverview: React.FC = () => {
  const navigate = useNavigate();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const loadOverviewData = async () => {
      try {
        setIsLoading(true);
        const [dsRes, runsRes] = await Promise.allSettled([
          datasetService.getDatasets({ page: 1, page_size: 5 }),
          pipelineService.getRuns({ page: 1, page_size: 5 }),
        ]);

        if (isMounted) {
          if (dsRes.status === 'fulfilled') setDatasets(dsRes.value.items);
          if (runsRes.status === 'fulfilled') setRuns(runsRes.value.items);
        }
      } catch (err) {
        console.error('Failed to load overview data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadOverviewData();
  }, []);

  // Compute metrics from actual database data
  const totalDatasets = datasets.length;
  const successfulRuns = runs.filter((r) => r.status === 'success').length;
  const failedRuns = runs.filter((r) => r.status === 'failed').length;
  const runningPipelines = runs.filter((r) => r.status === 'running' || r.status === 'queued').length;
  const totalRowsProcessed = datasets.reduce((acc, curr) => acc + (curr.row_count || 0), 0);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Control Center Overview
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Universal ingestion, transformation, and warehouse pipeline telemetry.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            icon={<UploadCloud className="w-4 h-4" />}
            onClick={() => navigate('/upload')}
          >
            Upload New Dataset
          </Button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          title="Total Datasets"
          value={isLoading ? '—' : totalDatasets}
          subtitle="Registered in warehouse"
          icon={<Database className="w-4 h-4" />}
        />
        <MetricCard
          title="Active Runs"
          value={isLoading ? '—' : runningPipelines}
          subtitle="Queued or running"
          icon={<PlayCircle className="w-4 h-4 text-cyan-400" />}
        />
        <MetricCard
          title="Successful Runs"
          value={isLoading ? '—' : successfulRuns}
          subtitle="Loaded into warehouse"
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-400" />}
        />
        <MetricCard
          title="Failed Runs"
          value={isLoading ? '—' : failedRuns}
          subtitle="Requiring triage"
          icon={<XCircle className="w-4 h-4 text-rose-400" />}
        />
        <MetricCard
          title="Total Rows"
          value={isLoading ? '—' : totalRowsProcessed.toLocaleString()}
          subtitle="Curated records"
          icon={<Layers className="w-4 h-4 text-indigo-400" />}
        />
      </div>

      {/* Dual Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Datasets */}
        <Card
          title="Recent Datasets"
          subtitle="Latest generic CSV files registered"
          action={
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowUpRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/datasets')}
            >
              View Registry
            </Button>
          }
        >
          {datasets.length === 0 ? (
            <EmptyState
              title="No datasets uploaded yet"
              description="Upload your first CSV dataset to register it with the pipeline engine."
              actionLabel="Upload Dataset"
              onAction={() => navigate('/upload')}
            />
          ) : (
            <div className="divide-y divide-slate-800">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  onClick={() => navigate(`/datasets/${ds.id}`)}
                  className="py-3 px-1 flex items-center justify-between hover:bg-slate-800/40 cursor-pointer rounded-lg px-2 transition-colors"
                >
                  <div className="min-w-0 pr-4">
                    <p className="text-xs font-semibold text-slate-200 truncate">
                      {ds.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {ds.original_filename} &bull; {formatBytes(ds.file_size_bytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <Badge status={ds.status} size="sm" />
                    <span className="text-[10px] text-slate-400 font-mono">
                      {formatDateTime(ds.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Pipeline Execution Activity */}
        <Card
          title="Pipeline Execution Activity"
          subtitle="Live ETL pipeline execution history"
          action={
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowUpRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/runs')}
            >
              View All Runs
            </Button>
          }
        >
          {runs.length === 0 ? (
            <EmptyState
              title="No pipeline runs recorded"
              description="Trigger an ETL workflow from any dataset in the registry to see real execution telemetry."
            />
          ) : (
            <div className="divide-y divide-slate-800">
              {runs.map((run) => (
                <div
                  key={run.id}
                  className="py-3 px-1 flex items-center justify-between hover:bg-slate-800/40 rounded-lg px-2 transition-colors"
                >
                  <div className="min-w-0 pr-4">
                    <p className="text-xs font-mono font-medium text-slate-200 truncate">
                      Run ID: {run.id.substring(0, 8)}...
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      Trigger: {run.trigger_type} &bull; Duration:{' '}
                      {formatDuration(run.duration_seconds)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <Badge status={run.status} size="sm" />
                    <span className="text-[10px] text-slate-400 font-mono">
                      {formatDateTime(run.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
