import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  CheckCircle2,
  AlertOctagon,
  Layers,
  ArrowRight,
  UploadCloud,
  PlayCircle,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DataTable, Column } from '../components/tables/DataTable';
import { datasetService } from '../services/datasetService';
import { pipelineService } from '../services/pipelineService';
import { Dataset, PipelineRun } from '../types';
import { formatDateTime, formatDuration } from '../utils/formatters';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [totalDatasets, setTotalDatasets] = useState(0);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const [dsRes, runRes] = await Promise.all([
        datasetService.getDatasets({ page: 1, page_size: 10 }),
        pipelineService.getRuns({ page: 1, page_size: 10 }),
      ]);
      setDatasets(dsRes.items);
      setTotalDatasets(dsRes.total);
      setRuns(runRes.items);
    } catch (err) {
      console.error('Error fetching dashboard metrics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  if (isLoading) {
    return <LoadingSpinner message="Loading platform overview..." />;
  }

  // Calculate platform KPIs
  const successfulRuns = runs.filter((r) => r.status === 'completed' || r.status === 'success').length;
  const failedRuns = runs.filter((r) => r.status === 'failed').length;
  const totalRecordsProcessed = datasets.reduce((acc, d) => acc + (d.row_count || 0), 0);

  const datasetColumns: Column<Dataset>[] = [
    {
      header: 'Dataset Name',
      accessor: (d) => (
        <div>
          <span className="font-semibold text-[#1D241C]">{d.dataset_name}</span>
          <p className="text-[11px] font-mono text-[#475745] mt-0.5">
            File: {d.original_filename}
          </p>
        </div>
      ),
    },
    {
      header: 'Format',
      accessor: (d) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-mono uppercase bg-[#E5E8CE] text-[#1D241C] border border-[#789575]/60 font-semibold">
          {d.file_format}
        </span>
      ),
    },
    {
      header: 'Dimensions',
      accessor: (d) => (
        <span className="font-mono text-[#314431] font-medium">
          {d.row_count ? `${d.row_count.toLocaleString()} rows` : '\u2014'} &times; {d.column_count || '\u2014'} cols
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (d) => <Badge status={d.processing_status} size="sm" />,
    },
    {
      header: 'Uploaded',
      accessor: (d) => (
        <span className="text-[#475745] text-xs">{formatDateTime(d.upload_timestamp)}</span>
      ),
    },
  ];

  const runColumns: Column<PipelineRun>[] = [
    {
      header: 'Run ID',
      accessor: (r) => (
        <span className="font-mono font-semibold text-[#1D241C]">
          {r.id.slice(0, 10)}...
        </span>
      ),
    },
    {
      header: 'Dataset',
      accessor: (r) => (
        <span className="text-[#314431] text-xs font-medium">
          {r.dataset_name || r.dataset_id.slice(0, 8)}
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (r) => <Badge status={r.status} size="sm" />,
    },
    {
      header: 'Duration',
      accessor: (r) => (
        <span className="font-mono text-[#475745] text-xs">
          {formatDuration(r.execution_duration)}
        </span>
      ),
    },
    {
      header: 'Completed',
      accessor: (r) => (
        <span className="text-[#475745] text-xs">{formatDateTime(r.completed_at || r.started_at)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Welcome & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#1D241C]">
            ETL Data Processing Platform
          </h2>
          <p className="text-xs text-[#475745] mt-1">
            Local dataset ingestion, sequential pipeline transformations, and data quality reporting.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            icon={<PlayCircle className="w-3.5 h-3.5" />}
            onClick={() => navigate('/processing')}
          >
            Process Dataset
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<UploadCloud className="w-3.5 h-3.5" />}
            onClick={() => navigate('/upload')}
          >
            Upload Dataset
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475745]">Total Datasets</span>
            <div className="p-2 rounded-lg bg-[#789575] border border-[#5E7A5B] text-white">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#1D241C] mt-3 font-mono">
            {totalDatasets}
          </p>
          <p className="text-[11px] text-[#475745] mt-1">Registered in MySQL catalog</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475745]">Successful Runs</span>
            <div className="p-2 rounded-lg bg-[#547054] border border-[#435B43] text-white">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#547054] mt-3 font-mono">
            {successfulRuns}
          </p>
          <p className="text-[11px] text-[#475745] mt-1">Cleaned &amp; published outputs</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475745]">Failed Runs</span>
            <div className="p-2 rounded-lg bg-[#EDD0CB] border border-[#C9857D] text-[#7A2922]">
              <AlertOctagon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#7A2922] mt-3 font-mono">
            {failedRuns}
          </p>
          <p className="text-[11px] text-[#475745] mt-1">Errors logged non-destructively</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475745]">Records Processed</span>
            <div className="p-2 rounded-lg bg-[#789575] border border-[#5E7A5B] text-white">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#1D241C] mt-3 font-mono">
            {totalRecordsProcessed.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#475745] mt-1">Cumulative rows across datasets</p>
        </Card>
      </div>

      {/* Recent Datasets and Pipeline Activity Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Datasets */}
        <Card
          title="Recent Datasets"
          subtitle="Latest uploads in data/raw/"
          action={
            <Button
              variant="outline"
              size="sm"
              icon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/datasets')}
            >
              View All
            </Button>
          }
        >
          <DataTable<Dataset>
            data={datasets}
            columns={datasetColumns}
            keyExtractor={(d) => d.id}
            emptyTitle="No datasets uploaded yet."
          />
        </Card>

        {/* Recent Runs */}
        <Card
          title="Recent Pipeline Runs"
          subtitle="Sequential ETL executions"
          action={
            <Button
              variant="outline"
              size="sm"
              icon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/reports')}
            >
              Reports
            </Button>
          }
        >
          <DataTable<PipelineRun>
            data={runs}
            columns={runColumns}
            keyExtractor={(r) => r.id}
            emptyTitle="No pipeline runs executed yet."
          />
        </Card>
      </div>
    </div>
  );
};
