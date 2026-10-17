import React, { useState, useEffect, useContext } from 'react';
import { RefreshCw, Filter, Eye } from 'lucide-react';
import { DataTable, Column } from '../../components/tables/DataTable';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { RunDetailModal } from './RunDetailModal';
import { ToastContext } from '../../components/layout/AppLayout';
import { pipelineService } from '../../services/pipelineService';
import { PipelineRun } from '../../types';
import { formatDateTime, formatDuration } from '../../utils/formatters';

export const PipelineRunsList: React.FC = () => {
  const toastCtx = useContext(ToastContext);

  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRun, setSelectedRun] = useState<PipelineRun | null>(null);

  const fetchRuns = async () => {
    try {
      setIsLoading(true);
      const res = await pipelineService.getRuns({
        page,
        page_size: pageSize,
        status: statusFilter || undefined,
      });
      setRuns(res.items);
      setTotal(res.total);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load pipeline runs', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRuns();
  }, [page, statusFilter]);

  const columns: Column<PipelineRun>[] = [
    {
      header: 'Run ID',
      accessor: (run) => (
        <div>
          <span className="font-mono font-semibold text-slate-100">
            {run.id.slice(0, 10)}...
          </span>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            DAG: {run.airflow_dag_run_id ? run.airflow_dag_run_id.slice(0, 16) + '...' : 'generic_csv_etl'}
          </p>
        </div>
      ),
    },
    {
      header: 'Dataset Target',
      accessor: (run) => (
        <span className="font-mono text-slate-300">
          {run.dataset_id.slice(0, 12)}...
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (run) => <Badge status={run.status} size="sm" />,
    },
    {
      header: 'Trigger',
      accessor: (run) => (
        <span className="capitalize text-slate-400 font-mono text-[11px]">
          {run.trigger_type}
        </span>
      ),
      align: 'center',
    },
    {
      header: 'Started At',
      accessor: (run) => formatDateTime(run.started_at || run.created_at),
    },
    {
      header: 'Duration',
      accessor: (run) => (
        <span className="font-mono">{formatDuration(run.duration_seconds)}</span>
      ),
      align: 'center',
    },
    {
      header: 'Telemetry',
      align: 'right',
      accessor: (run) => (
        <Button
          variant="outline"
          size="sm"
          icon={<Eye className="w-3.5 h-3.5" />}
          onClick={() => setSelectedRun(run)}
        >
          View Logs
        </Button>
      ),
    },
  ];

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Pipeline Execution Telemetry
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time Airflow orchestration runs, task logs, and error diagnostic traces.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchRuns}
          >
            Refresh Telemetry
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-3">
        <Filter className="w-4 h-4 text-slate-400" />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
        >
          <option value="">All Run Statuses</option>
          <option value="queued">Queued</option>
          <option value="running">Running</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={runs}
        isLoading={isLoading}
        emptyTitle="No pipeline runs recorded"
        emptyDescription="Trigger an ETL run from any dataset in the registry to observe pipeline execution."
        keyExtractor={(item) => item.id}
        onRowClick={(item) => setSelectedRun(item)}
      />

      {/* Pagination */}
      {total > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <div>
            Showing {(page - 1) * pageSize + 1} to{' '}
            {Math.min(page * pageSize, total)} of {total} runs
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="font-mono text-slate-300">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <RunDetailModal run={selectedRun} onClose={() => setSelectedRun(null)} />
    </div>
  );
};
