import React, { useState, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  Database,
  FileText,
  HardDrive,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { pipelineService } from '../services/pipelineService';
import { Dataset } from '../types';
import { formatBytes, formatDateTime } from '../utils/formatters';

const MAX_SIZE_MB = 100;
const ALLOWED_EXTENSIONS = ['.csv', '.xlsx'];

export const UploadPage: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [autoProcess, setAutoProcess] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedDataset, setUploadedDataset] = useState<Dataset | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessingNow, setIsProcessingNow] = useState(false);

  const validateAndSelectFile = (file: File) => {
    setErrorMessage(null);
    setUploadedDataset(null);

    const lowerName = file.name.toLowerCase();
    const isValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!isValidExt) {
      setErrorMessage(
        `Unsupported file format. Only ${ALLOWED_EXTENSIONS.join(', ')} files are allowed.`
      );
      return;
    }

    if (file.size === 0) {
      setErrorMessage('Selected file is empty (0 bytes).');
      return;
    }

    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setErrorMessage(`File size exceeds maximum limit of ${MAX_SIZE_MB}MB.`);
      return;
    }

    setSelectedFile(file);
    if (!datasetName.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setDatasetName(baseName ? baseName.charAt(0).toUpperCase() + baseName.slice(1) : file.name);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSelectFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Please select a CSV or Excel (.xlsx) file to upload.');
      return;
    }

    const finalName =
      datasetName.trim() || selectedFile.name.replace(/\.[^/.]+$/, '');

    try {
      setIsUploading(true);
      setUploadProgress(0);
      setErrorMessage(null);

      const dataset = await datasetService.uploadDataset(
        selectedFile,
        finalName,
        (percent) => setUploadProgress(percent)
      );

      setUploadedDataset(dataset);
      toastCtx?.addToast(
        'success',
        'Dataset Uploaded',
        `'${dataset.dataset_name}' registered in MySQL and stored in data/raw/.`
      );

      if (autoProcess) {
        setIsProcessingNow(true);
        toastCtx?.addToast(
          'info',
          'Auto-Processing Started',
          'Running enabled ETL pipelines sequentially...'
        );
        const run = await pipelineService.processDataset(dataset.id);
        toastCtx?.addToast(
          run.status === 'completed' ? 'success' : 'error',
          run.status === 'completed' ? 'ETL Processing Completed' : 'ETL Processing Failed',
          run.error_message || 'Pipeline execution finished.'
        );
        navigate('/processing', {
          state: { datasetId: dataset.id, initialRun: run },
        });
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to upload dataset.';
      setErrorMessage(msg);
      toastCtx?.addToast('error', 'Upload Failed', msg);
    } finally {
      setIsUploading(false);
      setIsProcessingNow(false);
    }
  };

  const handleRunEtlNow = async () => {
    if (!uploadedDataset) return;
    try {
      setIsProcessingNow(true);
      toastCtx?.addToast(
        'info',
        'ETL Pipeline Started',
        `Executing registered pipelines on '${uploadedDataset.dataset_name}'...`
      );
      const run = await pipelineService.processDataset(uploadedDataset.id);
      navigate('/processing', {
        state: { datasetId: uploadedDataset.id, initialRun: run },
      });
    } catch (err: any) {
      toastCtx?.addToast('error', 'ETL Execution Failed', err.message || 'Execution error');
    } finally {
      setIsProcessingNow(false);
    }
  };

  const handleResetForm = () => {
    setSelectedFile(null);
    setDatasetName('');
    setUploadedDataset(null);
    setErrorMessage(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1D241C] flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-[#789575]" />
            Upload Dataset
          </h1>
          <p className="text-xs text-[#475745] mt-1">
            Ingest CSV or Excel (.xlsx) datasets into immutable local storage (`data/raw/`) and register metadata in MySQL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<Database className="w-3.5 h-3.5" />}
            onClick={() => navigate('/datasets')}
          >
            View Dataset Registry
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Upload Panel */}
        <div className="lg:col-span-2">
          <Card padding="lg">
            {uploadedDataset ? (
              <div className="py-4 space-y-6">
                <div className="text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#789575] border border-[#547054] flex items-center justify-center text-white">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#1D241C]">
                      Dataset Registered Successfully
                    </h3>
                    <p className="text-xs text-[#475745] mt-1">
                      Original file preserved safely in local storage and metadata recorded in MySQL.
                    </p>
                  </div>
                </div>

                {/* Registered Dataset Metadata Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#E5E8CE] border border-[#AEB693] text-xs">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Dataset Name
                    </span>
                    <span className="font-semibold text-[#1D241C]">
                      {uploadedDataset.dataset_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Status
                    </span>
                    <div className="mt-0.5">
                      <Badge status={uploadedDataset.processing_status} size="sm" />
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Original Filename
                    </span>
                    <span className="font-mono text-[#314431]">
                      {uploadedDataset.original_filename} ({uploadedDataset.file_format.toUpperCase()})
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Extracted Dimensions
                    </span>
                    <span className="font-mono text-[#1D241C] font-semibold">
                      {uploadedDataset.row_count?.toLocaleString() ?? '0'} rows &times;{' '}
                      {uploadedDataset.column_count ?? '0'} cols
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Immutable Raw Storage Path
                    </span>
                    <span className="font-mono text-[#314431] break-all">
                      {uploadedDataset.raw_file_path}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[10px] font-mono uppercase text-[#475745] block">
                      Uploaded At
                    </span>
                    <span className="text-[#475745]">
                      {formatDateTime(uploadedDataset.upload_timestamp)}
                    </span>
                  </div>
                </div>

                {/* Post-Upload Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#AEB693]">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                    onClick={handleResetForm}
                  >
                    Upload Another File
                  </Button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Database className="w-3.5 h-3.5" />}
                      onClick={() => navigate('/datasets')}
                    >
                      Open Dataset Registry
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={isProcessingNow}
                      icon={<PlayCircle className="w-3.5 h-3.5" />}
                      onClick={handleRunEtlNow}
                    >
                      {isProcessingNow ? 'Running ETL Pipelines...' : 'Run ETL Pipeline Now'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Dataset Display Name */}
                <div>
                  <label className="block text-xs font-semibold text-[#1D241C] mb-1.5">
                    Dataset Name
                  </label>
                  <input
                    type="text"
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    placeholder="e.g., Employee Records Q4 or Sales Orders"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693] text-sm text-[#1D241C] placeholder-[#5B6B58] focus:outline-none focus:ring-2 focus:ring-[#789575] focus:border-[#547054]"
                  />
                  <p className="text-[11px] text-[#475745] mt-1">
                    Leave blank to automatically derive a friendly name from the uploaded filename.
                  </p>
                </div>

                {/* Drag & Drop File Zone */}
                <div>
                  <label className="block text-xs font-semibold text-[#1D241C] mb-1.5">
                    Dataset File (.csv or .xlsx)
                  </label>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                      isDragging
                        ? 'border-[#547054] bg-[#789575]/20'
                        : selectedFile
                        ? 'border-[#789575] bg-[#789575]/15'
                        : 'border-[#789575]/70 hover:border-[#547054] bg-[#E5E8CE]/80'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    {selectedFile ? (
                      <div className="space-y-2">
                        <div className="w-11 h-11 mx-auto rounded-xl bg-[#789575] border border-[#547054] flex items-center justify-center text-white">
                          <FileSpreadsheet className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-[#1D241C]">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs font-mono text-[#314431]">
                          {formatBytes(selectedFile.size)} &bull; Click to choose a different file
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="w-11 h-11 mx-auto rounded-xl bg-[#789575] border border-[#547054] flex items-center justify-center text-white">
                          <UploadCloud className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-[#1D241C]">
                          Drag &amp; drop your file here, or click to browse
                        </p>
                        <p className="text-xs text-[#475745]">
                          Supported formats: <span className="font-mono font-semibold text-[#314431]">.csv</span>,{' '}
                          <span className="font-mono font-semibold text-[#314431]">.xlsx</span> (Max {MAX_SIZE_MB}MB)
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Auto-run Option */}
                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693] cursor-pointer hover:border-[#789575] transition-colors">
                  <input
                    type="checkbox"
                    checked={autoProcess}
                    onChange={(e) => setAutoProcess(e.target.checked)}
                    className="mt-0.5 rounded border-[#789575] bg-[#F3F4E4] text-[#789575] focus:ring-[#789575] accent-[#789575]"
                  />
                  <div>
                    <span className="text-xs font-semibold text-[#1D241C] block">
                      Execute ETL pipelines automatically after upload
                    </span>
                    <span className="text-[11px] text-[#475745] block mt-0.5">
                      When enabled, the platform immediately runs all active pipelines in `Pipeline Registry` and opens the `ETL Engine` execution summary.
                    </span>
                  </div>
                </label>

                {/* Upload Progress */}
                {isUploading && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono text-[#314431]">
                      <span>
                        {isProcessingNow
                          ? 'Running sequential ETL pipelines...'
                          : 'Uploading & profiling dataset...'}
                      </span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#D5DAB8] overflow-hidden">
                      <div
                        className="h-full bg-[#789575] transition-all duration-200 rounded-full"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Error Alert */}
                {errorMessage && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#EDD0CB] border border-[#C9857D] text-[#7A2922] text-xs">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Submit Bar */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#AEB693]">
                  {selectedFile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetForm}
                      disabled={isUploading}
                    >
                      Clear
                    </Button>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={isUploading || isProcessingNow}
                    disabled={!selectedFile || isUploading || isProcessingNow}
                    icon={<UploadCloud className="w-4 h-4" />}
                  >
                    {isUploading
                      ? 'Uploading & Profiling...'
                      : autoProcess
                      ? 'Upload & Run ETL'
                      : 'Upload & Register Dataset'}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        {/* Right Sidebar Info Card */}
        <div className="space-y-6">
          <Card
            title="Local Ingestion Workflow"
            subtitle="Step-by-step handling on upload"
          >
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#789575] border border-[#547054] text-white flex items-center justify-center flex-shrink-0">
                  <HardDrive className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="font-semibold text-[#1D241C]">1. Immutable Raw Storage</h4>
                  <p className="text-[#475745] mt-0.5 leading-relaxed">
                    Uploaded files are stored untouched in{' '}
                    <code className="text-[#1D241C] bg-[#E5E8CE] px-1 rounded font-mono">data/raw/</code> with collision-safe UUID prefixes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#789575] border border-[#547054] text-white flex items-center justify-center flex-shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="font-semibold text-[#1D241C]">2. Dimension Profiling</h4>
                  <p className="text-[#475745] mt-0.5 leading-relaxed">
                    Backend parses CSV/XLSX structure via Pandas &amp; OpenPyXL to extract exact row and column counts.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#789575] border border-[#547054] text-white flex items-center justify-center flex-shrink-0">
                  <Database className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="font-semibold text-[#1D241C]">3. MySQL Catalog Entry</h4>
                  <p className="text-[#475745] mt-0.5 leading-relaxed">
                    Dataset ID, filename, format, dimensions, and path are registered in the{' '}
                    <code className="text-[#1D241C] bg-[#E5E8CE] px-1 rounded font-mono">datasets</code> table.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#547054] border border-[#435B43] text-white flex items-center justify-center flex-shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="font-semibold text-[#1D241C]">4. Ready for ETL Engine</h4>
                  <p className="text-[#475745] mt-0.5 leading-relaxed">
                    Processed outputs publish cleanly to{' '}
                    <code className="text-[#1D241C] bg-[#E5E8CE] px-1 rounded font-mono">data/processed/</code> while audit logs and quarantined rows remain isolated.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
