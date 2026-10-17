import React, { useState, useEffect } from 'react';
import { Database } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { datasetService } from '../../services/datasetService';
import { Dataset, DataQualityReport } from '../../types';

export const DataQualityDashboard: React.FC = () => {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [qualityReport, setQualityReport] = useState<DataQualityReport | null>(null);
  const [isLoadingDatasets, setIsLoadingDatasets] = useState(true);
  const [isLoadingReport, setIsLoadingReport] = useState(false);

  useEffect(() => {
    const fetchDatasets = async () => {
      try {
        setIsLoadingDatasets(true);
        const res = await datasetService.getDatasets({ page_size: 50 });
        setDatasets(res.items);
        if (res.items.length > 0) {
          setSelectedDatasetId(res.items[0].id);
        }
      } catch (err) {
        console.error('Error fetching datasets for quality view:', err);
      } finally {
        setIsLoadingDatasets(false);
      }
    };
    fetchDatasets();
  }, []);

  useEffect(() => {
    if (!selectedDatasetId) {
      setQualityReport(null);
      return;
    }
    const fetchReport = async () => {
      try {
        setIsLoadingReport(true);
        const rep = await datasetService.getDatasetQuality(selectedDatasetId);
        setQualityReport(rep);
      } catch {
        // Expected when no pipeline has profiled the dataset yet
        setQualityReport(null);
      } finally {
        setIsLoadingReport(false);
      }
    };
    fetchReport();
  }, [selectedDatasetId]);

  if (isLoadingDatasets) {
    return <LoadingSpinner message="Loading dataset profiles..." />;
  }

  if (datasets.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Data Quality & Profiling
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            PySpark validation rules, missing values, duplicate detection, and rejection audit.
          </p>
        </div>
        <EmptyState
          title="No datasets available for quality profiling"
          description="Upload a CSV dataset to view schema profiling and validation metrics."
        />
      </div>
    );
  }

  const selectedDataset = datasets.find((d) => d.id === selectedDatasetId);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Data Quality & Profiling
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Automated PySpark validation rules, missing value profiling, and rejected records.
          </p>
        </div>

        {/* Dataset Selector */}
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-400" />
          <select
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.original_filename})
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoadingReport ? (
        <LoadingSpinner message="Fetching quality telemetry..." />
      ) : qualityReport ? (
        <div className="space-y-6">
          {/* Quality Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card padding="sm">
              <span className="text-[10px] font-bold uppercase text-slate-400">Total Scanned</span>
              <p className="text-xl font-bold font-mono text-slate-100 mt-1">
                {qualityReport.total_records.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">Records processed</span>
            </Card>

            <Card padding="sm">
              <span className="text-[10px] font-bold uppercase text-emerald-400">Valid Ingested</span>
              <p className="text-xl font-bold font-mono text-emerald-400 mt-1">
                {qualityReport.valid_records.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">Loaded to warehouse</span>
            </Card>

            <Card padding="sm">
              <span className="text-[10px] font-bold uppercase text-rose-400">Rejected</span>
              <p className="text-xl font-bold font-mono text-rose-400 mt-1">
                {qualityReport.rejected_records.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">Sent to rejected bucket</span>
            </Card>

            <Card padding="sm">
              <span className="text-[10px] font-bold uppercase text-amber-400">Duplicate Rows</span>
              <p className="text-xl font-bold font-mono text-amber-400 mt-1">
                {qualityReport.duplicate_rows.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">Deduplicated</span>
            </Card>

            <Card padding="sm">
              <span className="text-[10px] font-bold uppercase text-cyan-400">Null / Missing</span>
              <p className="text-xl font-bold font-mono text-cyan-400 mt-1">
                {qualityReport.missing_values_count.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">Detected missing fields</span>
            </Card>
          </div>

          {/* Validation Rules and Column Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card title="Applied PySpark Validation Rules" subtitle="Automated generic quality checks">
              <div className="space-y-3 font-mono text-xs">
                {Object.keys(qualityReport.validation_rules_applied || {}).length > 0 ? (
                  Object.entries(qualityReport.validation_rules_applied).map(([rule, val]) => (
                    <div key={rule} className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between">
                      <span className="text-slate-300">{rule}</span>
                      <span className="text-indigo-400">{JSON.stringify(val)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-400 font-mono text-xs">Standard nullability and data-type conformance rules applied.</p>
                )}
              </div>
            </Card>

            <Card title="Column-Level Distribution" subtitle="Missing percentages and cardinality">
              <div className="space-y-2 font-mono text-xs">
                {Object.keys(qualityReport.column_statistics || {}).length > 0 ? (
                  Object.entries(qualityReport.column_statistics).map(([col, stats]) => (
                    <div key={col} className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between">
                      <span className="text-slate-200">{col}</span>
                      <span className="text-slate-400">{JSON.stringify(stats)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-400 font-mono text-xs">Column profiling awaiting detailed metrics run.</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        <EmptyState
          title={`No Quality Metrics Generated for "${selectedDataset?.name}"`}
          description="Data quality metrics, duplicate counts, and rejected record audits are populated once a PySpark ETL run completes on this dataset."
        />
      )}
    </div>
  );
};
