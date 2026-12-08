import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  UploadCloud,
  Search,
  Download,
  PlayCircle,
  RefreshCw,
  FileText,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { DataTable, Column } from '../components/tables/DataTable';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { pipelineService } from '../services/pipelineService';
import { Dataset, PipelineRun } from '../types';
import { formatDateTime, formatDuration } from '../utils/formatters';

const PAGE_SIZE = 10;

export const DatasetsPage: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Dataset detail inspection modal
  const [inspectDataset, setInspectDataset] = useState<Dataset | null>(null);
  const [inspectRuns, setInspectRuns] = useState<PipelineRun[]>([]);
  const [isLoadingInspectRuns, setIsLoadingInspectRuns] = useState(false);

  const fetchDatasets = async () => {
    try {
      setIsLoading(true);
      const res = await datasetService.getDatasets({
        page,
        page_size: PAGE_SIZE,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setDatasets(res.items);
      setTotal(res.total);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Fetch Failed', err.message);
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

  const handleDownloadRaw = async (dataset: Dataset, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await datasetService.downloadRaw(dataset.id, dataset.original_filename);
      toastCtx?.addToast('info', 'Download Started', dataset.original_filename);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  const handleDownloadProcessed = async (dataset: Dataset, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const fname = `cleaned_${dataset.original_filename.replace(/\.[^/.]+$/, '')}.csv`;
      await datasetService.downloadProcessed(dataset.id, fname);
      toastCtx?.addToast('success', 'Download Started', fname);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    }
  };

  const handleInspect = async (dataset: Dataset, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInspectDataset(dataset);
    setInspectRuns([]);
    try {
      setIsLoadingInspectRuns(true);
      const res = await pipelineService.getDatasetRuns(dataset.id, { page: 1, page_size: 5 });
      setInspectRuns(res.items);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Error Loading History', err.message);
    } finally {
      setIsLoadingInspectRuns(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: Column<Dataset>[] = [
    {
      header: 'Dataset Name',
      accessor: (d) => (
        <div>
          <span className="font-semibold text-[#1D241C]">{d.dataset_name}</span>
          <p className="text-[11px] font-mono text-[#475745] mt-0.5">
            ID: {d.id.slice(0, 8)}... &bull; File: {d.original_filename}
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
        <span className="font-mono text-[#314431] text-xs font-medium">
          {d.row_count !== null && d.row_count !== undefined
            ? `${d.row_count.toLocaleString()} rows`
            : '\u2014'}{' '}
          &times; {d.column_count ?? '\u2014'} cols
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
    {
      header: 'Actions',
      align: 'right',
      accessor: (d) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<Eye className="w-3.5 h-3.5" />}
            onClick={(e) => handleInspect(d, e)}
            title="Inspect Dataset Details"
          >
            Inspect
          </Button>

          <Button
            variant="outline"
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={(e) => handleDownloadRaw(d, e)}
            title="Download Original Raw File"
          >
            Raw
          </Button>

          {d.processed_file_path && (
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-[#547054]" />}
              onClick={(e) => handleDownloadProcessed(d, e)}
              title="Download Cleaned Dataset"
            >
              Cleaned
            </Button>
          )}

          {d.processing_status === 'completed' && (
            <Button
              variant="secondary"
              size="sm"
              icon={<FileText className="w-3.5 h-3.5" />}
              onClick={(e) => {
                e.stopPropagation();
                navigate('/reports', { state: { datasetId: d.id } });
              }}
              title="View Quality & Audit Report"
            >
              Reports
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            icon={<PlayCircle className="w-3.5 h-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              navigate('/processing', { state: { datasetId: d.id } });
            }}
          >
            Process
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1D241C] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#789575]" />
            Dataset Registry
          </h1>
          <p className="text-xs text-[#475745] mt-1">
            Browse registered MySQL datasets, inspect metadata, download raw or cleaned outputs, and dispatch ETL runs.
          </p>
        </div>
        <div className="flex items-center gap-3">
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

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#475745] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search datasets..."
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-[#F3F4E4] border border-[#AEB693] text-xs text-[#1D241C] placeholder-[#5B6B58] focus:outline-none focus:border-[#789575]"
          />
        </form>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-[#F3F4E4] border border-[#AEB693] text-xs text-[#1D241C] focus:outline-none focus:border-[#789575]"
          >
            <option value="">All Statuses</option>
            <option value="uploaded">Uploaded</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>

          <div className="flex items-center text-xs text-[#314431] font-medium px-2">
            <span>{total} registered dataset{total === 1 ? '' : 's'}</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchDatasets}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Dataset Table */}
      <Card padding="none">
        <DataTable<Dataset>
          data={datasets}
          columns={columns}
          isLoading={isLoading}
          onRowClick={(d) => handleInspect(d)}
          keyExtractor={(d) => d.id}
          emptyTitle="No datasets found"
          emptyDescription="Go to Upload Dataset to register your first CSV or Excel (.xlsx) file."
        />
      </Card>

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-[#314431]">
          <span>
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              icon={<ChevronLeft className="w-3.5 h-3.5" />}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              icon={<ChevronRight className="w-3.5 h-3.5" />}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Dataset Inspection Modal */}
      <Modal
        isOpen={!!inspectDataset}
        onClose={() => setInspectDataset(null)}
        title={inspectDataset ? inspectDataset.dataset_name : 'Dataset Details'}
        subtitle={inspectDataset ? `ID: ${inspectDataset.id}` : undefined}
        maxWidth="2xl"
      >
        {inspectDataset && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#E5E8CE] border border-[#AEB693]">
              <div>
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Original Filename
                </span>
                <span className="font-mono text-[#1D241C] font-semibold">
                  {inspectDataset.original_filename}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Format &amp; Status
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#D5DAB8] text-[#1D241C] border border-[#AEB693]">
                    {inspectDataset.file_format}
                  </span>
                  <Badge status={inspectDataset.processing_status} size="sm" />
                </div>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Dimensions
                </span>
                <span className="font-mono text-[#1D241C] font-semibold">
                  {inspectDataset.row_count?.toLocaleString() ?? '0'} rows &times;{' '}
                  {inspectDataset.column_count ?? '0'} columns
                </span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Uploaded At
                </span>
                <span className="text-[#314431]">
                  {formatDateTime(inspectDataset.upload_timestamp)}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Raw Storage Path (`data/raw/`)
                </span>
                <span className="font-mono text-[#314431] break-all">
                  {inspectDataset.raw_file_path}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] font-mono uppercase text-[#475745] block">
                  Processed Output Path (`data/processed/`)
                </span>
                <span className="font-mono text-[#283B26] font-medium break-all">
                  {inspectDataset.processed_file_path || 'Not processed yet'}
                </span>
              </div>
            </div>

            {/* Recent Runs */}
            <div>
              <h4 className="font-semibold text-[#1D241C] mb-2">Recent Pipeline Runs</h4>
              {isLoadingInspectRuns ? (
                <p className="text-[#475745]">Loading execution history...</p>
              ) : inspectRuns.length === 0 ? (
                <p className="text-[#475745] p-3 rounded-lg bg-[#E5E8CE] border border-[#AEB693]">
                  No pipeline runs executed for this dataset yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {inspectRuns.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[#1D241C] font-semibold">#{r.id.slice(0, 8)}</span>
                        <Badge status={r.status} size="sm" />
                        <span className="text-[#314431] font-mono">
                          {formatDuration(r.execution_duration)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[#475745]">
                          {formatDateTime(r.completed_at || r.started_at)}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setInspectDataset(null);
                            navigate('/reports', { state: { runId: r.id } });
                          }}
                        >
                          Report
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#AEB693]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setInspectDataset(null)}
              >
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<PlayCircle className="w-3.5 h-3.5" />}
                onClick={() => {
                  const id = inspectDataset.id;
                  setInspectDataset(null);
                  navigate('/processing', { state: { datasetId: id } });
                }}
              >
                Open in ETL Engine
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
