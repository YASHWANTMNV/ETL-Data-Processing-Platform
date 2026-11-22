import React, { useState, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  Database,
} from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { ToastContext } from '../../components/layout/AppLayout';
import { datasetService } from '../../services/datasetService';
import { pipelineService } from '../../services/pipelineService';
import { Dataset } from '../../types';
import { formatBytes } from '../../utils/formatters';

const MAX_SIZE_MB = 100;

export const DatasetUploadForm: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [description, setDescription] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // States
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedDataset, setUploadedDataset] = useState<Dataset | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTriggeringRun, setIsTriggeringRun] = useState(false);

  const handleFile = (file: File) => {
    setErrorMessage(null);
    setUploadedDataset(null);

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setErrorMessage('Invalid file format. Only .csv files are supported.');
      return;
    }

    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setErrorMessage(`File size exceeds maximum threshold of ${MAX_SIZE_MB}MB.`);
      return;
    }

    if (file.size === 0) {
      setErrorMessage('Selected CSV file is empty (0 bytes).');
      return;
    }

    setSelectedFile(file);
    if (!datasetName) {
      // Auto-populate clean name from filename
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
      setDatasetName(baseName.charAt(0).toUpperCase() + baseName.slice(1));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Please select a CSV dataset file to upload.');
      return;
    }
    if (!datasetName.trim()) {
      setErrorMessage('Please provide a name for this dataset.');
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress(0);
      setErrorMessage(null);

      const dataset = await datasetService.uploadDataset(
        selectedFile,
        datasetName.trim(),
        description.trim() || undefined,
        (percent) => setUploadProgress(percent)
      );

      setUploadedDataset(dataset);
      toastCtx?.addToast('success', 'Upload Successful', `Dataset registered with ID: ${dataset.id.slice(0, 8)}...`);
    } catch (err: any) {
      const msg = err.message || 'Failed to upload dataset to server.';
      setErrorMessage(msg);
      toastCtx?.addToast('error', 'Upload Failed', msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleTriggerPipeline = async () => {
    if (!uploadedDataset) return;
    try {
      setIsTriggeringRun(true);
      const run = await pipelineService.triggerRun(uploadedDataset.id);
      toastCtx?.addToast('info', 'Pipeline Triggered', `Execution status: ${run.status}`);
      navigate('/runs');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Trigger Failed', err.message);
    } finally {
      setIsTriggeringRun(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-200">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">
          Upload Dataset
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Ingest raw generic CSV files into private cloud storage for pipeline orchestration.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Main Upload Form */}
        <div className="md:col-span-2 space-y-6">
          <Card padding="lg">
            {uploadedDataset ? (
              /* Success State */
              <div className="text-center py-6 space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-950/60 border border-emerald-800 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Dataset Successfully Ingested
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {uploadedDataset.name} ({uploadedDataset.original_filename}) is registered in metadata.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-left font-mono text-xs space-y-1 text-slate-300">
                  <div><span className="text-slate-500">Dataset ID:</span> {uploadedDataset.id}</div>
                  <div><span className="text-slate-500">Warehouse Table:</span> {uploadedDataset.target_table_name}</div>
                  <div><span className="text-slate-500">Raw Storage Path:</span> {uploadedDataset.raw_storage_path}</div>
                  <div><span className="text-slate-500">Inferred Columns:</span> {uploadedDataset.column_count || 'Pending'}</div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <Button
                    variant="primary"
                    icon={<PlayCircle className="w-4 h-4" />}
                    isLoading={isTriggeringRun}
                    onClick={handleTriggerPipeline}
                  >
                    Start ETL Pipeline Run
                  </Button>
                  <Button
                    variant="secondary"
                    icon={<Database className="w-4 h-4" />}
                    onClick={() => navigate(`/datasets/${uploadedDataset.id}`)}
                  >
                    View Dataset Details
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setUploadedDataset(null);
                      setSelectedFile(null);
                      setDatasetName('');
                      setDescription('');
                    }}
                  >
                    Upload Another
                  </Button>
                </div>
              </div>
            ) : (
              /* Upload Form */
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Dropzone */}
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
                      ? 'border-indigo-500 bg-indigo-950/20'
                      : selectedFile
                      ? 'border-slate-700 bg-slate-850/40'
                      : 'border-slate-800 hover:border-slate-700 bg-slate-900/40'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                  />

                  {selectedFile ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                        <FileSpreadsheet className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-200 mt-2">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs font-mono text-slate-400">
                        {formatBytes(selectedFile.size)} &bull; CSV Document
                      </p>
                      <span className="text-[11px] text-indigo-400 underline mt-1">
                        Click or drag another file to replace
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-400">
                        <UploadCloud className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-200 mt-2">
                        Click to select CSV or drag and drop
                      </p>
                      <p className="text-xs text-slate-400">
                        Generic tabular CSV up to {MAX_SIZE_MB}MB
                      </p>
                    </div>
                  )}
                </div>

                {/* Dataset Metadata Fields */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Dataset Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={datasetName}
                      onChange={(e) => setDatasetName(e.target.value)}
                      placeholder="e.g. Q3 Sales Data or Telemetry Ingestion"
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Description <span className="text-slate-500 font-normal">(Optional)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Provide business context, source origin, or frequency notes..."
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                    />
                  </div>
                </div>

                {/* Progress Bar */}
                {isUploading && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono text-slate-400">
                      <span>Uploading to cloud storage...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 transition-all duration-200 rounded-full"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {errorMessage && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-950/40 border border-rose-800/80 text-rose-300 text-xs">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={isUploading}
                    disabled={!selectedFile || isUploading}
                    icon={<UploadCloud className="w-4 h-4" />}
                  >
                    Confirm & Ingest Dataset
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        {/* Informational Workflow Sidebar */}
        <div className="space-y-6">
          <Card title="Ingestion Workflow" subtitle="What happens behind the scenes">
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                  1
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Supabase Raw Storage</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    The CSV file is deposited immutably in the private <code className="text-slate-300 font-mono">raw-datasets</code> bucket.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                  2
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Schema Sniffing</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Backend samples the header to infer delimiter, column count, and initial schema metadata.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                  3
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Python ETL Worker Trigger</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Triggering the pipeline queues a background job processed by the dedicated Python ETL worker daemon.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                  4
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Supabase Warehouse Load</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Valid records are loaded into a safe PostgreSQL warehouse table (<code className="text-slate-300 font-mono">wh_ds_*</code>) ready for Power BI.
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
