import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  BarChart3,
  KeyRound,
  Download,
  RefreshCw,
  Search,
  GitCompare,
  AlertTriangle,
  CheckCircle2,
  Database,
  Layers,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { profilingService } from '../services/profilingService';
import {
  ColumnProfile,
  Dataset,
  DatasetProfile,
  DatasetProfileDetail,
  ProfileComparisonResponse,
} from '../types';
import { formatDateTime } from '../utils/formatters';

const TYPE_BADGE_MAP: Record<string, string> = {
  integer: 'bg-[#789575]/20 text-[#263C25] border-[#789575]/40',
  float: 'bg-[#5E7A5B]/20 text-[#1F351E] border-[#5E7A5B]/40',
  string: 'bg-[#E5E8CE] text-[#314431] border-[#AEB693]',
  categorical: 'bg-[#D5DAB8] text-[#1D241C] border-[#96A883]',
  datetime: 'bg-[#C8D7C5] text-[#1E331D] border-[#789575]',
  boolean: 'bg-[#DDE3C8] text-[#2B3D29] border-[#8FA88B]',
  empty: 'bg-rose-100 text-rose-800 border-rose-300',
};

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const DataProfilingPage: React.FC = () => {
  const location = useLocation();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [profileType, setProfileType] = useState<'raw' | 'processed'>('raw');

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);

  const [history, setHistory] = useState<DatasetProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<DatasetProfileDetail | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<ColumnProfile | null>(null);

  const [columnSearch, setColumnSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const [baselineId, setBaselineId] = useState<string>('');
  const [comparisonId, setComparisonId] = useState<string>('');
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<ProfileComparisonResponse | null>(null);

  const selectedDataset = useMemo(
    () => datasets.find((d) => d.id === selectedDatasetId) || null,
    [datasets, selectedDatasetId]
  );

  // Load dataset catalog initially
  useEffect(() => {
    const loadCatalog = async () => {
      try {
        setIsLoadingCatalog(true);
        const res = await datasetService.getDatasets({ page: 1, page_size: 100 });
        setDatasets(res.items);
        const navState = (location.state as { datasetId?: string }) || {};
        const initialId = navState.datasetId || (res.items.length > 0 ? res.items[0].id : '');
        if (initialId) {
          setSelectedDatasetId(initialId);
        }
      } catch (err: any) {
        toastCtx?.addToast('error', 'Failed to load datasets', err.message);
      } finally {
        setIsLoadingCatalog(false);
      }
    };
    loadCatalog();
  }, []);

  // Fetch profile history when dataset changes
  const fetchHistoryAndLatest = async (dsId: string, preferredProfileId?: string) => {
    if (!dsId) return;
    try {
      setIsLoadingProfile(true);
      const res = await profilingService.listDatasetProfiles(dsId, { page: 1, page_size: 30 });
      setHistory(res.profiles);
      setComparisonResult(null);

      const targetId =
        preferredProfileId || (res.profiles.length > 0 ? res.profiles[0].profile_id : '');
      if (targetId) {
        const detail = await profilingService.getProfileDetail(targetId);
        setActiveProfile(detail);
        setSelectedColumn(detail.column_profiles[0] || null);
      } else {
        setActiveProfile(null);
        setSelectedColumn(null);
      }

      // Default baseline/comparison selections when raw & processed exist
      const rawProf = res.profiles.find((p) => p.profile_type === 'raw');
      const procProf = res.profiles.find((p) => p.profile_type === 'processed');
      setBaselineId(rawProf?.profile_id || res.profiles[1]?.profile_id || res.profiles[0]?.profile_id || '');
      setComparisonId(procProf?.profile_id || res.profiles[0]?.profile_id || '');
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load profiles', err.message);
    } finally {
      setIsLoadingProfile(false);
    }
  };

  useEffect(() => {
    if (selectedDatasetId) {
      setProfileType('raw');
      fetchHistoryAndLatest(selectedDatasetId);
    }
  }, [selectedDatasetId]);

  const handleGenerateProfile = async () => {
    if (!selectedDatasetId) return;
    try {
      setIsGenerating(true);
      const detail = await profilingService.generateProfile(selectedDatasetId, profileType);
      setActiveProfile(detail);
      setSelectedColumn(detail.column_profiles[0] || null);
      toastCtx?.addToast(
        'success',
        'Profile Generated',
        `Computed ${detail.total_columns} column profiles across ${detail.total_rows.toLocaleString()} rows (${detail.profile_type}).`
      );
      await fetchHistoryAndLatest(selectedDatasetId, detail.profile_id);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Profiling Failed', err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectProfile = async (profileId: string) => {
    try {
      setIsLoadingProfile(true);
      const detail = await profilingService.getProfileDetail(profileId);
      setActiveProfile(detail);
      setSelectedColumn(detail.column_profiles[0] || null);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to inspect profile', err.message);
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const handleCompare = async () => {
    if (!baselineId || !comparisonId) return;
    try {
      setIsComparing(true);
      const res = await profilingService.compareProfiles(baselineId, comparisonId);
      setComparisonResult(res);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Comparison Failed', err.message);
    } finally {
      setIsComparing(false);
    }
  };

  const filteredColumns = useMemo(() => {
    if (!activeProfile) return [];
    return activeProfile.column_profiles.filter((col) => {
      const matchesType = typeFilter === 'ALL' || col.inferred_type === typeFilter;
      const matchesSearch =
        !columnSearch.trim() ||
        col.column_name.toLowerCase().includes(columnSearch.trim().toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [activeProfile, columnSearch, typeFilter]);

  const datatypeEntries = useMemo(() => {
    const breakdown = activeProfile?.profile_summary?.datatype_breakdown || {};
    return Object.entries(breakdown).sort((a, b) => b[1] - a[1]);
  }, [activeProfile]);

  if (isLoadingCatalog) {
    return <LoadingSpinner message="Loading datasets for profiling..." />;
  }

  if (datasets.length === 0) {
    return (
      <EmptyState
        icon={<Database className="w-8 h-8" />}
        title="No Datasets Registered"
        description="Upload a CSV or Excel dataset first to run column-level profiling and distribution analysis."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#1D241C]">
            Advanced Data Profiling Engine
          </h2>
          <p className="text-xs text-[#475745] mt-1">
            Non-destructive schema inference, statistical distributions, candidate keys, and raw-vs-processed deltas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select Dataset"
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-[#F3F4E4] border border-[#AEB693] text-[#1D241C] focus:outline-none focus:ring-2 focus:ring-[#789575]"
          >
            {datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.dataset_name} ({ds.file_format.toUpperCase()})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#AEB693] bg-[#F3F4E4] p-0.5">
            <button
              type="button"
              onClick={() => setProfileType('raw')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                profileType === 'raw'
                  ? 'bg-[#789575] text-white'
                  : 'text-[#475745] hover:text-[#1D241C]'
              }`}
            >
              Raw File
            </button>
            <button
              type="button"
              disabled={!selectedDataset?.processed_file_path}
              onClick={() => setProfileType('processed')}
              title={
                selectedDataset?.processed_file_path
                  ? 'Profile cleaned processed output'
                  : 'Run ETL processing first to profile processed output'
              }
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                profileType === 'processed'
                  ? 'bg-[#789575] text-white'
                  : 'text-[#475745] hover:text-[#1D241C] disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              Processed
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            isLoading={isGenerating}
            icon={<Sparkles className="w-3.5 h-3.5" />}
            onClick={handleGenerateProfile}
          >
            Generate Profile
          </Button>

          {activeProfile && (
            <>
              <Button
                variant="outline"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() => profilingService.downloadProfile(activeProfile.profile_id, 'json')}
              >
                JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() => profilingService.downloadProfile(activeProfile.profile_id, 'csv')}
              >
                CSV
              </Button>
            </>
          )}
        </div>
      </div>

      {isLoadingProfile ? (
        <LoadingSpinner message="Loading profile metrics..." />
      ) : !activeProfile ? (
        <Card>
          <EmptyState
            icon={<BarChart3 className="w-8 h-8" />}
            title="No Profile Generated Yet"
            description={`Click "Generate Profile" above to inspect column distributions, null rates, and candidate keys for ${selectedDataset?.dataset_name}.`}
          />
        </Card>
      ) : (
        <>
          {/* Sampling Banner */}
          {activeProfile.sampled && activeProfile.sampling_methodology && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#D5DAB8] border border-[#96A883] text-xs text-[#1D241C]">
              <AlertTriangle className="w-4 h-4 text-[#5E7A5B] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Large Dataset Sampling Active: </span>
                <span>{activeProfile.sampling_methodology}</span>
              </div>
            </div>
          )}

          {/* Top KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475745]">Volume &amp; Schema</span>
                <div className="p-2 rounded-lg bg-[#789575] text-white">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold font-mono text-[#1D241C]">
                {activeProfile.total_rows.toLocaleString()}
              </p>
              <p className="text-xs text-[#475745] mt-1">
                {activeProfile.total_columns} columns &bull; {formatFileSize(activeProfile.source_file_size)}
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475745]">Completeness</span>
                <div className="p-2 rounded-lg bg-[#5E7A5B] text-white">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold font-mono text-[#1D241C]">
                {(activeProfile.profile_summary?.completeness_percentage ?? 100 - activeProfile.missing_percentage).toFixed(1)}%
              </p>
              <p className="text-xs text-[#475745] mt-1">
                {activeProfile.total_nulls.toLocaleString()} nulls ({activeProfile.missing_percentage}%)
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475745]">Duplicate Rows</span>
                <div className="p-2 rounded-lg bg-[#D5DAB8] text-[#1D241C] border border-[#AEB693]">
                  <RefreshCw className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold font-mono text-[#1D241C]">
                {activeProfile.duplicate_rows.toLocaleString()}
              </p>
              <p className="text-xs text-[#475745] mt-1">
                {(activeProfile.profile_summary?.duplicate_percentage ?? 0)}% of total records
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475745]">Degenerate Columns</span>
                <div className="p-2 rounded-lg bg-[#D5DAB8] text-[#1D241C] border border-[#AEB693]">
                  <KeyRound className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold font-mono text-[#1D241C]">
                {activeProfile.empty_columns_count} / {activeProfile.constant_columns_count}
              </p>
              <p className="text-xs text-[#475745] mt-1">
                Empty cols / Constant cols ({activeProfile.profile_type.toUpperCase()})
              </p>
            </Card>
          </div>

          {/* Datatype Breakdown & Candidate Keys */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Data Type Distribution" subtitle="Inferred semantic types across schema">
              <div className="space-y-3">
                {datatypeEntries.map(([dtype, count]) => {
                  const pct =
                    activeProfile.total_columns > 0
                      ? Math.round((count / activeProfile.total_columns) * 100)
                      : 0;
                  return (
                    <div key={dtype} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-[#1D241C] uppercase">
                          {dtype}
                        </span>
                        <span className="text-[#475745] font-mono">
                          {count} cols ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#E5E8CE] overflow-hidden border border-[#C6CCA8]">
                        <div
                          className="h-full bg-[#789575] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card
              title="Identifier Keys &amp; Schema Warnings"
              subtitle="Auto-detected primary keys and high-null alerts"
            >
              <div className="space-y-4 text-xs">
                <div>
                  <span className="font-semibold text-[#314431] block mb-1.5">
                    Candidate Primary Keys (100% Unique, Non-Null)
                  </span>
                  {(activeProfile.profile_summary?.candidate_primary_keys || []).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeProfile.profile_summary!.candidate_primary_keys!.map((col) => (
                        <span
                          key={col}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono font-semibold bg-[#789575]/20 text-[#1F351E] border border-[#789575]/50"
                        >
                          <KeyRound className="w-3 h-3" />
                          {col}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#475745] italic">
                      No single-column candidate primary key found.
                    </p>
                  )}
                </div>

                {(activeProfile.profile_summary?.composite_key_suggestions || []).length > 0 && (
                  <div>
                    <span className="font-semibold text-[#314431] block mb-1.5">
                      Suggested Composite Keys
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeProfile.profile_summary!.composite_key_suggestions!.map((pair, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-md font-mono bg-[#E5E8CE] text-[#1D241C] border border-[#AEB693]"
                        >
                          ({pair.join(' + ')})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <span className="font-semibold text-[#314431] block mb-1.5">
                    High-Null Columns (&ge; 20% missing)
                  </span>
                  {(activeProfile.profile_summary?.high_null_columns || []).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeProfile.profile_summary!.high_null_columns!.slice(0, 8).map((item) => (
                        <span
                          key={item.column_name}
                          className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-mono"
                        >
                          {item.column_name}: {item.null_percentage}%
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#5E7A5B] font-medium">
                      No columns exceed the 20% missingness threshold.
                    </p>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Column Explorer & Distribution Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2">
              <Card
                title={`Column Profiles (${filteredColumns.length} / ${activeProfile.total_columns})`}
                subtitle="Click any column row to inspect distributions, quartiles, and top values"
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#475745] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Filter columns..."
                        value={columnSearch}
                        onChange={(e) => setColumnSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C] placeholder-[#5A6C58] focus:outline-none focus:ring-2 focus:ring-[#789575]"
                      />
                    </div>
                    <select
                      aria-label="Filter by inferred type"
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
                    >
                      <option value="ALL">All Types</option>
                      {datatypeEntries.map(([t]) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                }
              >
                <div className="overflow-x-auto max-h-[520px] overflow-y-auto rounded-lg border border-[#C6CCA8]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#D5DAB8] text-[#1D241C] sticky top-0 z-10 border-b border-[#AEB693]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Column</th>
                        <th className="py-2.5 px-3 font-semibold">Type</th>
                        <th className="py-2.5 px-3 font-semibold">Nulls</th>
                        <th className="py-2.5 px-3 font-semibold">Unique</th>
                        <th className="py-2.5 px-3 font-semibold">Min &rarr; Max</th>
                        <th className="py-2.5 px-3 font-semibold">Mean / Cardinality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DAB8]">
                      {filteredColumns.map((col) => {
                        const isSelected = selectedColumn?.id === col.id;
                        const isPk = col.additional_stats?.is_candidate_key;
                        const hasMixed = Boolean(col.additional_stats?.mixed_type_warning);
                        return (
                          <tr
                            key={col.id}
                            onClick={() => setSelectedColumn(col)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#789575]/20'
                                : 'bg-[#F3F4E4] hover:bg-[#E5E8CE]/70'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#1D241C]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{col.column_name}</span>
                                {isPk && (
                                  <span className="px-1.5 py-0.5 text-[10px] rounded bg-[#789575] text-white">
                                    PK
                                  </span>
                                )}
                                {col.is_constant && (
                                  <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 border border-amber-300">
                                    CONST
                                  </span>
                                )}
                                {hasMixed && (
                                  <span className="px-1.5 py-0.5 text-[10px] rounded bg-rose-100 text-rose-800 border border-rose-300">
                                    MIXED
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                                  TYPE_BADGE_MAP[col.inferred_type] || TYPE_BADGE_MAP.string
                                }`}
                              >
                                {col.inferred_type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#314431]">
                              {col.null_count.toLocaleString()} ({col.null_percentage}%)
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#314431]">
                              {col.unique_count.toLocaleString()} ({col.unique_percentage}%)
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#475745] max-w-[180px] truncate">
                              {col.min_value !== null && col.min_value !== undefined
                                ? `${col.min_value} → ${col.max_value}`
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#475745]">
                              {col.mean_value !== null && col.mean_value !== undefined
                                ? `μ ${col.mean_value}`
                                : col.additional_stats?.cardinality || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Selected Column Inspector */}
            <div>
              <Card
                title={selectedColumn ? selectedColumn.column_name : 'Column Inspector'}
                subtitle={
                  selectedColumn
                    ? `Type: ${selectedColumn.inferred_type} • Cardinality: ${
                        selectedColumn.additional_stats?.cardinality || 'n/a'
                      }`
                    : 'Select a column to inspect'
                }
              >
                {!selectedColumn ? (
                  <p className="text-xs text-[#475745]">Select a column from the table.</p>
                ) : (
                  <div className="space-y-4 text-xs">
                    {selectedColumn.additional_stats?.mixed_type_warning && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                        <p className="font-semibold">Pattern Anomaly Detected</p>
                        <p className="mt-0.5">{selectedColumn.additional_stats.mixed_type_warning}</p>
                        {selectedColumn.additional_stats.invalid_pattern_samples && (
                          <p className="mt-1 font-mono text-[11px]">
                            Samples: {selectedColumn.additional_stats.invalid_pattern_samples.join(', ')}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Numeric Summary */}
                    {selectedColumn.mean_value !== null && selectedColumn.mean_value !== undefined && (
                      <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-[#E5E8CE]/60 border border-[#C6CCA8] font-mono">
                        <div>
                          <span className="text-[#475745] block">Mean</span>
                          <span className="font-bold text-[#1D241C]">{selectedColumn.mean_value}</span>
                        </div>
                        <div>
                          <span className="text-[#475745] block">Median</span>
                          <span className="font-bold text-[#1D241C]">{selectedColumn.median_value}</span>
                        </div>
                        <div>
                          <span className="text-[#475745] block">Std Dev</span>
                          <span className="font-bold text-[#1D241C]">{selectedColumn.std_deviation}</span>
                        </div>
                        <div>
                          <span className="text-[#475745] block">Q1 / Q3</span>
                          <span className="font-bold text-[#1D241C]">
                            {selectedColumn.q1_value} / {selectedColumn.q3_value}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Histogram Visualization */}
                    {(selectedColumn.additional_stats?.histogram || []).length > 0 && (
                      <div className="space-y-2">
                        <span className="font-semibold text-[#314431] block">
                          Numeric Histogram
                        </span>
                        <div className="space-y-1.5">
                          {(() => {
                            const bins = selectedColumn.additional_stats!.histogram!;
                            const maxCount = Math.max(...bins.map((b) => b.count), 1);
                            return bins.map((bin, idx) => (
                              <div key={idx} className="space-y-0.5">
                                <div className="flex justify-between font-mono text-[11px] text-[#314431]">
                                  <span>{bin.range}</span>
                                  <span>{bin.count.toLocaleString()}</span>
                                </div>
                                <div className="h-2 rounded-full bg-[#E5E8CE] overflow-hidden border border-[#C6CCA8]">
                                  <div
                                    className="h-full bg-[#789575] rounded-full"
                                    style={{ width: `${Math.round((bin.count / maxCount) * 100)}%` }}
                                  />
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    )}

                    {/* Top Values Visualization */}
                    {(selectedColumn.additional_stats?.top_values || []).length > 0 && (
                      <div className="space-y-2">
                        <span className="font-semibold text-[#314431] block">
                          Top Frequent Values
                        </span>
                        <div className="space-y-1.5">
                          {selectedColumn.additional_stats!.top_values!.slice(0, 8).map((item, idx) => (
                            <div key={idx} className="space-y-0.5">
                              <div className="flex justify-between font-mono text-[11px] text-[#314431] gap-2">
                                <span className="truncate">{item.value}</span>
                                <span className="shrink-0">
                                  {item.count.toLocaleString()} ({item.percentage}%)
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#E5E8CE] overflow-hidden border border-[#C6CCA8]">
                                <div
                                  className="h-full bg-[#5E7A5B] rounded-full"
                                  style={{ width: `${Math.min(100, item.percentage)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* String length / extra metadata */}
                    {selectedColumn.additional_stats?.min_length !== undefined && (
                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#E5E8CE]/60 border border-[#C6CCA8] font-mono">
                        <div>
                          <span className="text-[#475745] block">Min Len</span>
                          <span className="font-bold text-[#1D241C]">
                            {selectedColumn.additional_stats.min_length}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#475745] block">Avg Len</span>
                          <span className="font-bold text-[#1D241C]">
                            {selectedColumn.additional_stats.avg_length}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#475745] block">Max Len</span>
                          <span className="font-bold text-[#1D241C]">
                            {selectedColumn.additional_stats.max_length}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Sample values */}
                    {(selectedColumn.additional_stats?.sample_values || []).length > 0 && (
                      <div>
                        <span className="font-semibold text-[#314431] block mb-1">
                          Sample Values
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {selectedColumn.additional_stats!.sample_values!.map((sv, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded bg-[#E5E8CE] border border-[#AEB693] font-mono text-[11px] text-[#1D241C]"
                            >
                              {sv}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* History & Comparison Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title="Profiling History"
              subtitle={`Recorded snapshots for ${selectedDataset?.dataset_name}`}
            >
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {history.map((item) => {
                  const isActive = item.profile_id === activeProfile.profile_id;
                  return (
                    <div
                      key={item.profile_id}
                      className={`flex items-center justify-between p-3 rounded-lg border text-xs ${
                        isActive
                          ? 'bg-[#789575]/15 border-[#789575]'
                          : 'bg-[#E5E8CE]/40 border-[#C6CCA8]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded font-mono uppercase text-[10px] font-bold bg-[#789575] text-white">
                            {item.profile_type}
                          </span>
                          <span className="font-mono font-semibold text-[#1D241C]">
                            {item.total_rows.toLocaleString()} rows &times; {item.total_columns} cols
                          </span>
                        </div>
                        <p className="text-[#475745] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(item.created_at)} &bull; Missing: {item.missing_percentage}% &bull; Dupes: {item.duplicate_rows}
                        </p>
                      </div>
                      <Button
                        variant={isActive ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => handleSelectProfile(item.profile_id)}
                      >
                        {isActive ? 'Active' : 'Inspect'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card
              title="Raw vs. Processed Comparison"
              subtitle="Compare any two profile snapshots side by side"
            >
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[#314431] block mb-1">
                      Baseline Profile
                    </label>
                    <select
                      value={baselineId}
                      onChange={(e) => setBaselineId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
                    >
                      {history.map((p) => (
                        <option key={p.profile_id} value={p.profile_id}>
                          [{p.profile_type.toUpperCase()}] {formatDateTime(p.created_at)} ({p.total_rows} rows)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-[#314431] block mb-1">
                      Comparison Profile
                    </label>
                    <select
                      value={comparisonId}
                      onChange={(e) => setComparisonId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
                    >
                      {history.map((p) => (
                        <option key={p.profile_id} value={p.profile_id}>
                          [{p.profile_type.toUpperCase()}] {formatDateTime(p.created_at)} ({p.total_rows} rows)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isComparing}
                  disabled={history.length < 2}
                  icon={<GitCompare className="w-3.5 h-3.5" />}
                  onClick={handleCompare}
                >
                  Compare Selected Profiles
                </Button>

                {comparisonResult && (
                  <div className="space-y-3 pt-2 border-t border-[#C6CCA8]">
                    {comparisonResult.comparability_warnings.map((w, idx) => (
                      <div key={idx} className="p-2 rounded bg-amber-100 text-amber-900 border border-amber-300">
                        {w}
                      </div>
                    ))}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                      <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                        <span className="text-[#475745] block">Rows Delta</span>
                        <span className="font-bold text-[#1D241C]">
                          {comparisonResult.dataset_deltas.rows_delta >= 0 ? '+' : ''}
                          {comparisonResult.dataset_deltas.rows_delta}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                        <span className="text-[#475745] block">Missing % Delta</span>
                        <span className="font-bold text-[#1D241C]">
                          {comparisonResult.dataset_deltas.missing_percentage_delta >= 0 ? '+' : ''}
                          {comparisonResult.dataset_deltas.missing_percentage_delta}%
                        </span>
                      </div>
                      <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                        <span className="text-[#475745] block">Duplicates Delta</span>
                        <span className="font-bold text-[#1D241C]">
                          {comparisonResult.dataset_deltas.duplicate_rows_delta >= 0 ? '+' : ''}
                          {comparisonResult.dataset_deltas.duplicate_rows_delta}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                        <span className="text-[#475745] block">Completeness</span>
                        <span className="font-bold text-[#1D241C]">
                          {comparisonResult.dataset_deltas.completeness_delta >= 0 ? '+' : ''}
                          {comparisonResult.dataset_deltas.completeness_delta}%
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[220px] overflow-y-auto rounded-lg border border-[#C6CCA8]">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-[#D5DAB8] text-[#1D241C] sticky top-0 border-b border-[#AEB693]">
                          <tr>
                            <th className="py-1.5 px-2 font-semibold">Column</th>
                            <th className="py-1.5 px-2 font-semibold">Status</th>
                            <th className="py-1.5 px-2 font-semibold">Null % &Delta;</th>
                            <th className="py-1.5 px-2 font-semibold">Unique &Delta;</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D5DAB8]">
                          {comparisonResult.column_comparisons.slice(0, 30).map((cc) => (
                            <tr key={cc.column_name} className="bg-[#F3F4E4]">
                              <td className="py-1.5 px-2 font-mono font-semibold text-[#1D241C]">
                                {cc.column_name}
                              </td>
                              <td className="py-1.5 px-2 font-mono text-[#314431]">
                                {cc.status}
                                {cc.status === 'type_changed' &&
                                  ` (${cc.baseline_type} → ${cc.comparison_type})`}
                              </td>
                              <td className="py-1.5 px-2 font-mono text-[#314431]">
                                {cc.null_pct_delta !== null && cc.null_pct_delta !== undefined
                                  ? `${cc.null_pct_delta >= 0 ? '+' : ''}${cc.null_pct_delta}%`
                                  : '—'}
                              </td>
                              <td className="py-1.5 px-2 font-mono text-[#314431]">
                                {cc.unique_count_delta !== null && cc.unique_count_delta !== undefined
                                  ? `${cc.unique_count_delta >= 0 ? '+' : ''}${cc.unique_count_delta}`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
