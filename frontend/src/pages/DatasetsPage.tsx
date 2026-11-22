import React, { useState, useEffect, useContext, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  Search,
  Download,
  PlayCircle,
  RefreshCw,
  Plus,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { DataTable, Column } from '../components/tables/DataTable';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { Dataset } from '../types';
import { formatDateTime } from '../utils/formatters';

export const DatasetsPage: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Upload modal state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customName, setCustomName] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const fetchDatasets = async () => {
    try {
      setIsLoading(true);
      const res = await datasetService.getDatasets({
        page,
        page_size: 10,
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      if (!customName) {
        setCustomName(file.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toastCtx?.addToast('error', 'Validation Error', 'Please select a CSV or Excel file to upload.');
      return;
    }

    try {
      setIsUploading(true);
      const newDataset = await datasetService.uploadDataset(selectedFile, customName.trim());
      toastCtx?.addToast('success', 'Upload Successful', `Dataset '${newDataset.dataset_name}' registered.`);
      setIsUploadModalOpen(false);
      setSelectedFile(null);
      setCustomName('');
      fetchDatasets();
    } catch (err: any) {
      toastCtx?.addToast('error', 'Upload Failed', err.message);
    } finally {
      setIsUploading(false);
    }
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

  const columns: Column<Dataset>[] = [
    {
      header: 'Dataset Name',
      accessor: (d) => (
        <div>
          <span className="font-semibold text-slate-100">{d.dataset_name}</span>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            ID: {d.id.slice(0, 8)}... &bull; File: {d.original_filename}
          </p>
        </div>
      ),
    },
    {
      header: 'Format',
      accessor: (d) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-mono uppercase bg-slate-800 text-slate-300 border border-slate-700">
          {d.file_format}
        </span>
      ),
    },
    {
      header: 'Dimensions',
      accessor: (d) => (
        <span className="font-mono text-slate-300 text-xs">
          {d.row_count ? `${d.row_count.toLocaleString()} rows` : '\u2014'} &times; {d.column_count ?? '\u2014'} cols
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
        <span className="text-slate-400 text-xs">{formatDateTime(d.upload_timestamp)}</span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (d) => (
        <div className="flex items-center justify-end gap-2">
          {/* Download Raw */}
          <Button
            variant="outline"
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={(e) => handleDownloadRaw(d, e)}
            title="Download Original Raw File"
          >
            Raw
          </Button>

          {/* Download Processed */}
          {d.processed_file_path && (
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={(e) => handleDownloadProcessed(d, e)}
              title="Download Cleaned Dataset"
            >
              Cleaned
            </Button>
          )}

          {/* Quick Process Action */}
          <Button
            variant="primary"
            size="sm"
            icon={<PlayCircle className="w-3.5 h-3.5" />}
            onClick={() => navigate('/processing', { state: { selectedDatasetId: d.id } })}
          >
            Process
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Dataset Management
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Upload CSV/Excel datasets, inspect metadata, download original raw or cleaned outputs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsUploadModalOpen(true)}
          >
            Upload Dataset
          </Button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search datasets..."
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </form>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="uploaded">Uploaded</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>

          <div className="flex items-center text-xs text-slate-400 px-2">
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
      <Card>
        <DataTable<Dataset>
          data={datasets}
          columns={columns}
          keyExtractor={(d) => d.id}
          emptyTitle="No datasets found"
          emptyDescription="Upload a CSV or Excel file to get started."
        />
      </Card>

      {/* Upload Modal */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        title="Upload Dataset"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Dataset Name
            </label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Sales Q3 Report"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Select CSV or Excel (.xlsx) File
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-800 hover:border-indigo-500/60 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-950/40"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />
              <UploadCloud className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
              {selectedFile ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-200">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-medium text-slate-300">
                    Click to browse or drop file here
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Supports .CSV and .XLSX (Max 100MB)
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsUploadModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!selectedFile || isUploading}
              icon={isUploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : undefined}
            >
              {isUploading ? 'Uploading & Profiling...' : 'Upload & Register'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
