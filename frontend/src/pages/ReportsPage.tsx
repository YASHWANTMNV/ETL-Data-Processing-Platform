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

  const [activeTab, setActiveTab] = useState<'audit' | 'summary' | 'powerbi'>('audit');
  const [logSearch, setLogSearch] = useState('');

  // 1. Load initial reports list
  const loadReports = async () => {
    try {
      setIsLoadingReports(true);
      const res = await reportService.getReports({ page: 1, page_size: 50 });
      setReports(res.items);

      const navState = (location.state as { runId?: string; datasetId?: string }) || {};
      if (navState.runId) {
        const match = res.items.find((r) => r.run_id === navState.runId);
        if (match) {
          setSelectedReportId(match.id);
          setActiveReport(match);
          return;
        }
      }

      if (navState.datasetId) {
        const match = res.items.find((r) => r.dataset_id === navState.datasetId);
        if (match) {
          setSelectedReportId(match.id);
          setActiveReport(match);
          return;
        }
      }

      if (res.items.length > 0) {
        setSelectedReportId(res.items[0].id);
        setActiveReport(res.items[0]);
      } else {
        setSelectedReportId('');
        setActiveReport(null);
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

    let cancelled = false;
    const loadAuditLogs = async () => {
      try {
        setIsLoadingLogs(true);
        const logs = await reportService.getTransformationLogs(activeReport.run_id, 500);
        if (!cancelled) {
          setTransformationLogs(logs);
        }
      } catch (err: any) {
        if (!cancelled) {
          toastCtx?.addToast('error', 'Failed to load transformation logs', err.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingLogs(false);
        }
      }
    };

    loadAuditLogs();
    return () => {
      cancelled = true;
    };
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
        <span className="font-mono text-xs text-[#1D241C] px-1.5 py-0.5 rounded bg-[#E5E8CE] border border-[#AEB693] font-semibold">
          {log.row_identifier}
        </span>
      ),
      className: 'w-20',
    },
    {
      header: 'Column',
      accessor: (log) => (
        <span className="font-semibold text-[#1D241C] text-xs">{log.column_name}</span>
      ),
      className: 'w-36',
    },
    {
      header: 'Original Value',
      accessor: (log) => (
        <span className="font-mono text-xs text-[#7A2922] bg-[#EDD0CB] px-2 py-0.5 rounded border border-[#C9857D] max-w-[200px] truncate block">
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
        <span className="font-mono text-xs text-[#283B26] bg-[#789575]/20 px-2 py-0.5 rounded border border-[#789575] max-w-[200px] truncate block">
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
        <span className="text-xs text-[#1D241C] font-medium">
          {log.transformation_reason}
        </span>
      ),
    },
    {
      header: 'Logged At',
      accessor: (log) => (
        <span className="text-[11px] text-[#475745] font-mono">
          {formatDateTime(log.created_at)}
        </span>
      ),
      className: 'w-36 text-right',
    },
  ];

  if (isLoadingReports) {
    return <LoadingSpinner message="Loading ETL quality reports..." />;
  }

  const summary = activeReport?.quality_summary || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1D241C] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#789575]" />
            Quality &amp; Audit Reports
          </h1>
          <p className="text-xs text-[#475745] mt-1">
            Examine dataset quality metrics, row retention, transformation-level audit logs, and Power BI setup.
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
      <Card padding="md" className="border-[#AEB693] bg-[#F3F4E4]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <label className="text-xs font-semibold text-[#1D241C] mb-1.5 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#789575]" />
              Select Quality Report
            </label>
            <select
              value={selectedReportId}
              onChange={(e) => handleReportSelection(e.target.value)}
              className="w-full px-3 py-2 bg-[#E5E8CE] border border-[#AEB693] rounded-lg text-sm text-[#1D241C] focus:outline-none focus:ring-2 focus:ring-[#789575]"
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
                icon={<Download className="w-3.5 h-3.5" />}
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
            <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
              <span className="text-[10px] uppercase font-mono text-[#475745] block">
                Row Retention
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-[#547054] font-mono">
                  {activeReport.final_rows.toLocaleString()}
                </span>
                <span className="text-xs text-[#475745] font-mono">
                  / {activeReport.original_rows.toLocaleString()}
                </span>
              </div>
              <span className="text-[10px] text-[#475745] mt-1 block">
                {activeReport.original_rows - activeReport.final_rows} rows removed/quarantined
              </span>
            </Card>

            <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
              <span className="text-[10px] uppercase font-mono text-[#475745] block">
                Missing Values
              </span>
              <span className="text-lg font-bold text-[#664A15] font-mono block mt-1">
                {activeReport.missing_values_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#475745] mt-1 block">Imputed / Resolved</span>
            </Card>

            <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
              <span className="text-[10px] uppercase font-mono text-[#475745] block">
                Duplicates
              </span>
              <span className="text-lg font-bold text-[#7A2922] font-mono block mt-1">
                {activeReport.duplicates_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#475745] mt-1 block">Exact &amp; key duplicates</span>
            </Card>

            <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
              <span className="text-[10px] uppercase font-mono text-[#475745] block">
                Outliers Detected
              </span>
              <span className="text-lg font-bold text-[#789575] font-mono block mt-1">
                {activeReport.outliers_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#475745] mt-1 block">IQR Method (&plusmn;1.5)</span>
            </Card>

            <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
              <span className="text-[10px] uppercase font-mono text-[#475745] block">
                Invalid Values
              </span>
              <span className="text-lg font-bold text-[#1E473E] font-mono block mt-1">
                {activeReport.invalid_values_detected.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#475745] mt-1 block">Type &amp; rule violations</span>
            </Card>
          </div>

          {/* Tab Navigation */}
          <div className="flex border-b border-[#AEB693] gap-6 text-sm overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === 'audit'
                  ? 'border-[#789575] text-[#1D241C]'
                  : 'border-transparent text-[#475745] hover:text-[#1D241C]'
              }`}
            >
              <History className="w-4 h-4" />
              Transformation Audit Log ({transformationLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === 'summary'
                  ? 'border-[#789575] text-[#1D241C]'
                  : 'border-transparent text-[#475745] hover:text-[#1D241C]'
              }`}
            >
              <Layers className="w-4 h-4" />
              Pipeline Quality Summary
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('powerbi')}
              className={`pb-3 font-semibold transition-colors flex items-center gap-2 border-b-2 whitespace-nowrap ${
                activeTab === 'powerbi'
                  ? 'border-[#789575] text-[#1D241C]'
                  : 'border-transparent text-[#475745] hover:text-[#1D241C]'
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
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475745]" />
                  <input
                    type="text"
                    placeholder="Search column, reason, value..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-[#F3F4E4] border border-[#AEB693] rounded-lg text-xs text-[#1D241C] placeholder-[#5B6B58] focus:outline-none focus:ring-1 focus:ring-[#789575]"
                  />
                </div>
                <div className="text-xs text-[#314431] font-medium">
                  Showing {filteredLogs.length} of {transformationLogs.length} transformation entries
                </div>
              </div>

              {isLoadingLogs ? (
                <LoadingSpinner message="Loading transformation logs..." />
              ) : filteredLogs.length > 0 ? (
                <DataTable<TransformationLog>
                  columns={transformationColumns}
                  data={filteredLogs}
                  keyExtractor={(log) => log.id}
                />
              ) : (
                <Card padding="md" className="text-center border-[#AEB693] text-[#475745] text-xs">
                  {logSearch
                    ? 'No transformation logs match your search filter.'
                    : 'No cell transformations were required for this dataset.'}
                </Card>
              )}
            </div>
          )}

          {/* TAB 2: Pipeline Quality Summary */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
                  <span className="text-[10px] uppercase font-mono text-[#475745] block">
                    Columns Retained
                  </span>
                  <span className="font-mono text-base font-bold text-[#1D241C] mt-1 block">
                    {activeReport.final_columns} / {activeReport.original_columns}
                  </span>
                </Card>
                <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
                  <span className="text-[10px] uppercase font-mono text-[#475745] block">
                    Total Cell Modifications
                  </span>
                  <span className="font-mono text-base font-bold text-[#789575] mt-1 block">
                    {summary.total_modifications ?? transformationLogs.length}
                  </span>
                </Card>
                <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
                  <span className="text-[10px] uppercase font-mono text-[#475745] block">
                    Quarantined Records
                  </span>
                  <span className="font-mono text-base font-bold text-[#7A2922] mt-1 block">
                    {summary.total_quarantined_records ?? 0}
                  </span>
                </Card>
                <Card padding="sm" className="border-[#AEB693] bg-[#F3F4E4]">
                  <span className="text-[10px] uppercase font-mono text-[#475745] block">
                    Saved JSON Report Path
                  </span>
                  <span className="font-mono text-[11px] text-[#283B26] mt-1 block truncate" title={activeReport.report_path || ''}>
                    {activeReport.report_path || 'data/reports/'}
                  </span>
                </Card>
              </div>

              <Card padding="md" className="border-[#AEB693] bg-[#F3F4E4]">
                <h3 className="text-sm font-semibold text-[#1D241C] mb-3 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#789575]" />
                  Raw Execution Summary Object
                </h3>
                <div className="p-4 rounded-lg bg-[#E5E8CE] border border-[#AEB693] font-mono text-xs text-[#1D241C] overflow-x-auto">
                  <pre className="whitespace-pre-wrap">
                    {activeReport.quality_summary
                      ? JSON.stringify(activeReport.quality_summary, null, 2)
                      : '// No additional summary details.'}
                  </pre>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 3: Power BI Connection */}
          {activeTab === 'powerbi' && (
            <Card padding="md" className="border-[#AEB693] bg-[#F3F4E4] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#789575] border border-[#547054] flex items-center justify-center text-white">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#1D241C]">
                    Connect Microsoft Power BI Desktop
                  </h3>
                  <p className="text-xs text-[#475745]">
                    Direct integration with local MySQL database and processed datasets.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-lg bg-[#E5E8CE] border border-[#AEB693] space-y-2">
                  <h4 className="text-xs font-semibold text-[#547054] uppercase tracking-wider font-mono">
                    Option A: MySQL Database Connector
                  </h4>
                  <p className="text-xs text-[#475745] leading-relaxed">
                    Connect Power BI to your local MySQL instance to query quality metrics, pipeline run statuses, and transformation logs in real-time.
                  </p>
                  <div className="text-xs font-mono bg-[#F3F4E4] p-2.5 rounded border border-[#AEB693] text-[#1D241C] space-y-1">
                    <div>
                      <span className="text-[#475745]">Server:</span> 127.0.0.1:3306
                    </div>
                    <div>
                      <span className="text-[#475745]">Database:</span> etl_platform
                    </div>
                    <div>
                      <span className="text-[#475745]">Tables:</span> datasets, pipeline_runs, data_quality_reports, transformation_logs
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#E5E8CE] border border-[#AEB693] space-y-2">
                  <h4 className="text-xs font-semibold text-[#283B26] uppercase tracking-wider font-mono">
                    Option B: Processed CSV / Folder
                  </h4>
                  <p className="text-xs text-[#475745] leading-relaxed">
                    Point Power BI&apos;s &ldquo;Folder&rdquo; or &ldquo;Text/CSV&rdquo; connector directly to the cleaned data directory for downstream BI modeling.
                  </p>
                  <div className="text-xs font-mono bg-[#F3F4E4] p-2.5 rounded border border-[#AEB693] text-[#1D241C] space-y-1">
                    <div>
                      <span className="text-[#475745]">Processed Folder:</span> data/processed/
                    </div>
                    <div>
                      <span className="text-[#475745]">Reports Folder:</span> data/reports/
                    </div>
                    <div>
                      <span className="text-[#475745]">Format:</span> UTF-8 Comma-Separated Values (CSV)
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <Card padding="lg" className="text-center border-[#AEB693] bg-[#DCE0C2]/60">
          <FileText className="w-10 h-10 text-[#789575] mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-[#1D241C]">
            No Quality Reports Available
          </h3>
          <p className="text-xs text-[#475745] max-w-md mx-auto mt-1">
            Run an ETL pipeline on any dataset in ETL Engine to automatically generate quality reports and audit logs.
          </p>
        </Card>
      )}
    </div>
  );
};
