import React, { useState, useEffect, useContext, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  FileText,
  Download,
  Search,
  Database,
  BarChart3,
  Layers,
  History,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DataTable, Column } from '../components/tables/DataTable';
import { ToastContext } from '../components/layout/AppLayout';
import { reportService } from '../services/reportService';
import { DataQualityReport, TransformationLog } from '../types';
import { formatDateTime } from '../utils/formatters';

export const ReportsPage: React.FC = () => {
  const location = useLocation();
  const toastCtx = useContext(ToastContext);

  const [reports, setReports] = useState<DataQualityReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [activeReport, setActiveReport] = useState<DataQualityReport | null>(null);

  const [transformationLogs, setTransformationLogs] = useState<TransformationLog[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(true);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [isDownloadingJson, setIsDownloadingJson] = useState(false);
  const [isDownloadingCsv, setIsDownloadingCsv] = useState(false);

  // Active view tab
  const [activeTab, setActiveTab] = useState<'audit' | 'summary' | 'powerbi'>('audit');

  // Search in audit logs
  const [logSearch, setLogSearch] = useState('');

  // 1. Load initial reports list
  const loadReports = async () => {
    try {
      setIsLoadingReports(true);
      const res = await reportService.getReports({ page: 1, page_size: 50 });
      setReports(res.items);

      const navRunId = (location.state as any)?.runId;
      if (navRunId) {
        const match = res.items.find((r) => r.run_id === navRunId);
        if (match) {
          setSelectedReportId(match.id);
          setActiveReport(match);
          return;
        }
      }

      if (res.items.length > 0) {
        setSelectedReportId(res.items[0].id);
        setActiveReport(res.items[0]);
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load reports', err.message);
    } finally {
      setIsLoadingReports(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  // 2. When active report changes, load its detailed transformation audit logs
  useEffect(() => {
    if (!activeReport) {
      setTransformationLogs([]);
      return;
    }

    const loadAuditLogs = async () => {
      try {
        setIsLoadingLogs(true);
        const logs = await reportService.getTransformationLogs(activeReport.run_id, 500);
        setTransformationLogs(logs);
      } catch (err: any) {
        toastCtx?.addToast('error', 'Failed to load transformation logs', err.message);
      } finally {
        setIsLoadingLogs(false);
      }
    };

    loadAuditLogs();
  }, [activeReport]);

  const handleReportSelection = (reportId: string) => {
    setSelectedReportId(reportId);
    const match = reports.find((r) => r.id === reportId);
    if (match) setActiveReport(match);
  };

  // Download Handlers
  const handleDownloadJson = async () => {
    if (!activeReport) return;
    try {
      setIsDownloadingJson(true);
      const filename = `quality_report_${activeReport.dataset_name || 'dataset'}_${activeReport.run_id.substring(0, 8)}.json`;
      await reportService.downloadJsonReport(activeReport.run_id, filename);
      toastCtx?.addToast('success', 'Download Complete', 'Full JSON quality report downloaded.');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    } finally {
      setIsDownloadingJson(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!activeReport) return;
    try {
      setIsDownloadingCsv(true);
      const filename = `transformations_${activeReport.dataset_name || 'dataset'}_${activeReport.run_id.substring(0, 8)}.csv`;
      await reportService.downloadCsvTransformations(activeReport.run_id, filename);
      toastCtx?.addToast('success', 'Download Complete', 'CSV Transformation Audit Log downloaded.');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Download Failed', err.message);
    } finally {
      setIsDownloadingCsv(false);
    }
  };

  // Filtered transformation logs
  const filteredLogs = useMemo(() => {
    if (!logSearch.trim()) return transformationLogs;
    const q = logSearch.toLowerCase();
    return transformationLogs.filter(
      (log) =>
        log.column_name.toLowerCase().includes(q) ||
        log.transformation_reason.toLowerCase().includes(q) ||
        (log.original_value && log.original_value.toLowerCase().includes(q)) ||
        (log.corrected_value && log.corrected_value.toLowerCase().includes(q)) ||
        log.row_identifier.toLowerCase().includes(q)
    );
  }, [transformationLogs, logSearch]);

  const transformationColumns: Column<TransformationLog>[] = [
    {
      header: 'Row',
      accessor: (log) => (
        <span className="font-mono text-xs text-slate-300 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
          {log.row_identifier}
        </span>
      ),
      className: 'w-20',
    },
    {
      header: 'Column',
      accessor: (log) => (
        <span className="font-semibold text-slate-200 text-xs">{log.column_name}</span>
      ),
      className: 'w-36',
    },
    {
      header: 'Original Value',
      accessor: (log) => (
        <span className="font-mono text-xs text-rose-300/90 bg-rose-950/40 px-2 py-0.5 rounded border border-rose-900/40 max-w-[200px] truncate block">
          {log.original_value === null || log.original_value === undefined
            ? '<NULL>'
            : log.original_value}
        </span>
      ),
      className: 'w-48',
    },
    {
      header: 'Corrected Value',
      accessor: (log) => (
        <span className="font-mono text-xs text-emerald-300/90 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40 max-w-[200px] truncate block">
          {log.corrected_value === null || log.corrected_value === undefined
            ? '<NULL>'
            : log.corrected_value}
        </span>
      ),
      className: 'w-48',
    },
    {
      header: 'Reason / Rule Applied',
      accessor: (log) => (
        <span className="text-xs text-slate-300 font-medium">
          {log.transformation_reason}
        </span>
      ),
    },
    {
      header: 'Logged At',
      accessor: (log) => (
        <span className="text-[11px] text-slate-500 font-mono">
          {formatDateTime(log.created_at)}
        </span>
      ),
      className: 'w-36 text-right',
    },
  ];

  if (isLoadingReports) {
    return <LoadingSpinner message="Loading ETL quality reports..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-400" />
            Data Quality & Transformation Reports
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Examine dataset quality metrics, row retentions, and transformation-level audit logs.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={loadReports}
        >
          Refresh Reports
        </Button>
      </div>

      {/* Report Selector & Quick Actions */}
      <Card className="p-5 border-slate-800 bg-slate-900/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <label className="text-xs font-semibold text-slate-300 block mb-1.5 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-indigo-400" />
              Select Quality Report
            </label>
            <select
              value={selectedReportId}
              onChange={(e) => handleReportSelection(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {reports.length === 0 ? (
                <option value="">No quality reports generated yet.</option>
              ) : (
                reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.dataset_name || 'Dataset'} &mdash; Run #{r.run_id.substring(0, 8)} ({formatDateTime(r.created_at)})
                  </option>
                ))
              )}
            </select>
          </div>

          {activeReport && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5 text-indigo-400" />}
                isLoading={isDownloadingJson}
                onClick={handleDownloadJson}
              >
                JSON Report
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
                isLoading={isDownloadingCsv}
                onClick={handleDownloadCsv}
              >
                Audit Log CSV
              </Button>
            </div>
          )}
        </div>
      </Card>

      {activeReport ? (
        <div className="space-y-6">
          {/* KPI Metrics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
            <Card className="p-4 border-slate-800/80 bg-slate-900/40">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Row Retention</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-100 font-mono">
                  {activeReport.final_rows.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  / {activeReport.original_rows.toLocaleString()}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                {activeReport.original_rows - activeReport.final_rows} rows removed/quarantined
              </span>
            </Card>

            <Card className="p-4 border-slate-800/80 bg-slate-900/40">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Missing Values</span>
              <span className="text-lg font-bold text-amber-400 font-mono block mt-1">
                {activeReport.missing_values_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block">Imputed / Resolved</span>
            </Card>

            <Card className="p-4 border-slate-800/80 bg-slate-900/40">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Duplicates</span>
              <span className="text-lg font-bold text-rose-400 font-mono block mt-1">
                {activeReport.duplicates_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block">Exact & key duplicates</span>
            </Card>

            <Card className="p-4 border-slate-800/80 bg-slate-900/40">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Outliers Detected</span>
              <span className="text-lg font-bold text-indigo-400 font-mono block mt-1">
                {activeReport.outliers_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block">IQR Method (&plusmn;1.5)</span>
            </Card>

            <Card className="p-4 border-slate-800/80 bg-slate-900/40">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Invalid Values</span>
              <span className="text-lg font-bold text-cyan-400 font-mono block mt-1">
                {activeReport.invalid_values_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block">Type & rule violations</span>
            </Card>
          </div>

          {/* Tab Navigation */}
          <div className="flex border-b border-slate-800 gap-6 text-sm">
            <button
              onClick={() => setActiveTab('audit')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 ${
                activeTab === 'audit'
                  ? 'border-indigo-500 text-indigo-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-4 h-4" />
              Transformation Audit Log ({transformationLogs.length})
            </button>
            <button
              onClick={() => setActiveTab('summary')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 ${
                activeTab === 'summary'
                  ? 'border-indigo-500 text-indigo-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-4 h-4" />
              Pipeline Quality Summary
            </button>
            <button
              onClick={() => setActiveTab('powerbi')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 ${
                activeTab === 'powerbi'
                  ? 'border-indigo-500 text-indigo-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Power BI Connection
            </button>
          </div>

          {/* TAB 1: Transformation Audit Log */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search column, reason, value..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div className="text-xs text-slate-400">
                  Showing {filteredLogs.length} of {transformationLogs.length} transformation entries
                </div>
              </div>

              {isLoadingLogs ? (
                <LoadingSpinner message="Loading transformation logs..." />
              ) : filteredLogs.length > 0 ? (
                <div className="rounded-xl border border-slate-800 overflow-hidden">
                  <DataTable<TransformationLog>
                    columns={transformationColumns}
                    data={filteredLogs}
                    keyExtractor={(log) => log.id}
                  />
                </div>
              ) : (
                <Card className="p-8 text-center border-slate-800 text-slate-400 text-xs">
                  {logSearch
                    ? 'No transformation logs match your search filter.'
                    : 'No cell transformations were required for this dataset.'}
                </Card>
              )}
            </div>
          )}

          {/* TAB 2: Pipeline Quality Summary */}
          {activeTab === 'summary' && (
            <Card className="p-5 border-slate-800 bg-slate-900/50">
              <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                Raw Execution Summary Object
              </h3>
              <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto">
                <pre className="whitespace-pre-wrap">
                  {activeReport.quality_summary
                    ? JSON.stringify(activeReport.quality_summary, null, 2)
                    : '// No additional summary details.'}
                </pre>
              </div>
            </Card>
          )}

          {/* TAB 3: Power BI Connection */}
          {activeTab === 'powerbi' && (
            <div className="space-y-4">
              <Card className="p-6 border-slate-800 bg-slate-900/40 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <BarChart3 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">
                      Connect Microsoft Power BI Desktop
                    </h3>
                    <p className="text-xs text-slate-400">
                      Direct integration with local MySQL database and processed datasets.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-indigo-300 uppercase tracking-wider font-mono">
                      Option A: MySQL Database Connector
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Connect Power BI to your local MySQL instance to query quality metrics, pipeline run statuses, and transformation logs in real-time.
                    </p>
                    <div className="text-xs font-mono bg-slate-900 p-2.5 rounded border border-slate-800 text-slate-300 space-y-1">
                      <div><span className="text-slate-500">Server:</span> 127.0.0.1:3306</div>
                      <div><span className="text-slate-500">Database:</span> etl_platform</div>
                      <div><span className="text-slate-500">Tables:</span> datasets, pipeline_runs, data_quality_reports, transformation_logs</div>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-emerald-300 uppercase tracking-wider font-mono">
                      Option B: Processed CSV / Folder
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Point Power BI&apos;s &ldquo;Folder&rdquo; or &ldquo;Text/CSV&rdquo; connector directly to the cleaned data directory for downstream BI modeling.
                    </p>
                    <div className="text-xs font-mono bg-slate-900 p-2.5 rounded border border-slate-800 text-slate-300 space-y-1">
                      <div><span className="text-slate-500">Processed Folder:</span> data/processed/</div>
                      <div><span className="text-slate-500">Reports Folder:</span> data/reports/</div>
                      <div><span className="text-slate-500">Format:</span> UTF-8 Comma-Separated Values (CSV)</div>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      ) : (
        <Card className="p-12 text-center border-slate-800 bg-slate-900/30">
          <FileText className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-200">No Quality Reports Available</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
            Run an ETL pipeline on any dataset to automatically generate detailed quality reports and audit logs.
          </p>
        </Card>
      )}
    </div>
  );
};
