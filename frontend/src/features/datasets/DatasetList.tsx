import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Filter,
  PlayCircle,
  Eye,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { DataTable, Column } from '../../components/tables/DataTable';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { ToastContext } from '../../components/layout/AppLayout';
import { datasetService } from '../../services/datasetService';
import { pipelineService } from '../../services/pipelineService';
import { Dataset } from '../../types';
import { formatBytes, formatDateTime } from '../../utils/formatters';

export const DatasetList: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);

  const fetchDatasets = async () => {
    try {
      setIsLoading(true);
      const res = await datasetService.getDatasets({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setDatasets(res.items);
      setTotal(res.total);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to fetch datasets', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDatasets();
  }, [page, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchDatasets();
  };

  const handleTriggerRun = async (datasetId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setTriggeringId(datasetId);
      const run = await pipelineService.triggerRun(datasetId);
      toastCtx?.addToast('info', 'Pipeline Dispatched', `Execution status: ${run.status}`);
      fetchDatasets();
    } catch (err: any) {
      toastCtx?.addToast('error', 'Trigger Failed', err.message);
    } finally {
      setTriggeringId(null);
    }
  };

  const columns: Column<Dataset>[] = [
    {
      header: 'Dataset Name',
      accessor: (ds) => (
        <div>
          <span className="font-semibold text-slate-100">{ds.name}</span>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            ID: {ds.id.slice(0, 12)}...
          </p>
        </div>
      ),
    },
    {
      header: 'Original File',
      accessor: (ds) => (
        <span className="font-mono text-slate-300">{ds.original_filename}</span>
      ),
    },
    {
      header: 'Size',
      accessor: (ds) => formatBytes(ds.file_size_bytes),
    },
    {
      header: 'Inferred Cols',
      accessor: (ds) => (
        <span className="font-mono">{ds.column_count ?? '—'}</span>
      ),
      align: 'center',
    },
    {
      header: 'Status',
      accessor: (ds) => <Badge status={ds.status} size="sm" />,
    },
    {
      header: 'Uploaded At',
      accessor: (ds) => formatDateTime(ds.created_at),
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (ds) => (
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="outline"
            size="sm"
            icon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => navigate(`/datasets/${ds.id}`)}
          >
            Details
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={triggeringId === ds.id}
            icon={<PlayCircle className="w-3.5 h-3.5 text-indigo-400" />}
            onClick={(e) => handleTriggerRun(ds.id, e)}
          >
            Run
          </Button>
        </div>
      ),
    },
  ];

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Dataset Registry
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Registered generic datasets, storage mapping, and metadata catalog.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchDatasets}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/upload')}
          >
            Upload Dataset
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by dataset name or original filename..."
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </form>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="uploaded">Uploaded</option>
            <option value="validating">Validating</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Dataset Table */}
      <DataTable
        columns={columns}
        data={datasets}
        isLoading={isLoading}
        emptyTitle="No datasets found"
        emptyDescription="No datasets match the current filter or search criteria."
        keyExtractor={(item) => item.id}
        onRowClick={(item) => navigate(`/datasets/${item.id}`)}
      />

      {/* Pagination Controls */}
      {total > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <div>
            Showing {(page - 1) * pageSize + 1} to{' '}
            {Math.min(page * pageSize, total)} of {total} datasets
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
    </div>
  );
};
