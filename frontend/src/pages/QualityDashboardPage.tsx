import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCircle2,
  GitCompare,
  Database,
  ShieldCheck,
  BarChart3,
  Lightbulb,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { qualityInsightsService } from '../services/qualityInsightsService';
import {
  AssessmentComparisonResponse,
  Dataset,
  QualityHistoryResponse,
  QualityInsightsResponse,
  QualityScoreResponse,
} from '../types';
import { formatDateTime } from '../utils/formatters';

const INSIGHT_STYLE: Record<
  'CRITICAL' | 'WARNING' | 'INFO' | 'POSITIVE',
  { border: string; badge: string; icon: React.ReactNode }
> = {
  CRITICAL: {
    border: 'border-rose-300 bg-rose-50/70',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
    icon: <AlertOctagon className="w-4 h-4 text-rose-700 shrink-0" />,
  },
  WARNING: {
    border: 'border-amber-300 bg-amber-50/70',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />,
  },
  INFO: {
    border: 'border-[#AEB693] bg-[#E5E8CE]/50',
    badge: 'bg-[#D5DAB8] text-[#1D241C] border-[#AEB693]',
    icon: <Info className="w-4 h-4 text-[#475745] shrink-0" />,
  },
  POSITIVE: {
    border: 'border-[#789575] bg-[#789575]/15',
    badge: 'bg-[#789575] text-white border-[#5E7A5B]',
    icon: <CheckCircle2 className="w-4 h-4 text-[#263C25] shrink-0" />,
  },
};

export const QualityDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [targetFilter, setTargetFilter] = useState<'all' | 'raw' | 'processed'>('all');

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);

  const [scoreData, setScoreData] = useState<QualityScoreResponse | null>(null);
  const [historyData, setHistoryData] = useState<QualityHistoryResponse | null>(null);
  const [insightsData, setInsightsData] = useState<QualityInsightsResponse | null>(null);

  const [baselineId, setBaselineId] = useState('');
  const [comparisonId, setComparisonId] = useState('');
  const [comparisonResult, setComparisonResult] = useState<AssessmentComparisonResponse | null>(
    null
  );
  const [isComparing, setIsComparing] = useState(false);

  useEffect(() => {
    const loadCatalog = async () => {
      try {
        setIsLoadingCatalog(true);
        const res = await datasetService.getDatasets({ page: 1, page_size: 100 });
        setDatasets(res.items);
        if (res.items.length > 0) {
          setSelectedDatasetId(res.items[0].id);
        }
      } catch (err: any) {
        toastCtx?.addToast('error', 'Failed to load datasets', err.message);
      } finally {
        setIsLoadingCatalog(false);
      }
    };
    loadCatalog();
  }, []);

  const loadDashboard = async (dsId: string, filterMode: 'all' | 'raw' | 'processed') => {
    if (!dsId) return;
    try {
      setIsLoadingDashboard(true);
      setComparisonResult(null);
      const targetArg = filterMode === 'all' ? undefined : filterMode;
      const [scoreRes, histRes, insRes] = await Promise.all([
        qualityInsightsService.getQualityScore(dsId, targetArg),
        qualityInsightsService.getQualityHistory(dsId, 50),
        qualityInsightsService.getQualityInsights(dsId),
      ]);
      setScoreData(scoreRes);
      setHistoryData(histRes);
      setInsightsData(insRes);

      if (histRes.assessments.length >= 2) {
        const rawA = histRes.assessments.find((a) => a.target_type === 'raw');
        const procA = [...histRes.assessments]
          .reverse()
          .find((a) => a.target_type === 'processed');
        setBaselineId(rawA?.assessment_id || histRes.assessments[0].assessment_id);
        setComparisonId(
          procA?.assessment_id ||
            histRes.assessments[histRes.assessments.length - 1].assessment_id
        );
      } else {
        setBaselineId('');
        setComparisonId('');
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load Quality Dashboard', err.message);
    } finally {
      setIsLoadingDashboard(false);
    }
  };

  useEffect(() => {
    if (selectedDatasetId) {
      loadDashboard(selectedDatasetId, targetFilter);
    }
  }, [selectedDatasetId, targetFilter]);

  const handleCompareAssessments = async () => {
    if (!baselineId || !comparisonId) return;
    try {
      setIsComparing(true);
      const res = await qualityInsightsService.compareAssessments(baselineId, comparisonId);
      setComparisonResult(res);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Assessment Comparison Failed', err.message);
    } finally {
      setIsComparing(false);
    }
  };

  const scoredHistory = useMemo(
    () =>
      (historyData?.assessments || []).filter(
        (a) => a.assessment_status === 'ASSESSED' && a.overall_score !== null
      ),
    [historyData]
  );

  // SVG Gauge computation
  const gaugeMetrics = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const score = scoreData?.overall_score;
    const status = scoreData?.assessment_status || 'NOT_ASSESSED';
    if (status !== 'ASSESSED' || score === null || score === undefined) {
      return {
        radius,
        circumference,
        dashOffset: circumference,
        stroke: status === 'ASSESSMENT_ERROR' ? '#e11d48' : '#AEB693',
      };
    }
    const clamped = Math.max(0, Math.min(100, score));
    const dashOffset = circumference - (clamped / 100) * circumference;
    let stroke = '#5E7A5B';
    if (clamped < 50) stroke = '#e11d48';
    else if (clamped < 75) stroke = '#d97706';
    else if (clamped < 90) stroke = '#789575';
    return { radius, circumference, dashOffset, stroke };
  }, [scoreData]);

  if (isLoadingCatalog) {
    return <LoadingSpinner message="Loading Data Quality Dashboard..." />;
  }

  if (datasets.length === 0) {
    return (
      <EmptyState
        icon={<Database className="w-8 h-8" />}
        title="No Datasets Available"
        description="Upload a dataset, generate profiles, and run quality rules to populate the Quality Intelligence Dashboard."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#1D241C]">
            Data Quality Score &amp; Intelligence Dashboard
          </h2>
          <p className="text-xs text-[#475745] mt-1">
            Weighted rule scoring (CRITICAL 3x, WARNING 2x, INFO 1x), historical trends, and deterministic insights.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select Dataset"
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-[#F3F4E4] border border-[#AEB693] text-[#1D241C]"
          >
            {datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.dataset_name} ({ds.file_format.toUpperCase()})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#AEB693] bg-[#F3F4E4] p-0.5">
            {(['all', 'raw', 'processed'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTargetFilter(mode)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${
                  targetFilter === mode ? 'bg-[#789575] text-white' : 'text-[#475745]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={() => qualityInsightsService.downloadQualityReport(selectedDatasetId, 'json')}
          >
            Report JSON
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={() => qualityInsightsService.downloadQualityReport(selectedDatasetId, 'csv')}
          >
            Report CSV
          </Button>
        </div>
      </div>

      {isLoadingDashboard || !scoreData ? (
        <LoadingSpinner message="Computing weighted score and deterministic insights..." />
      ) : (
        <>
          {/* Top Gauge + Severity Weight Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Radial Score Gauge */}
            <Card>
              <div className="flex flex-col items-center justify-center py-2 text-center">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                    <circle
                      cx="70"
                      cy="70"
                      r={gaugeMetrics.radius}
                      stroke="#E5E8CE"
                      strokeWidth="12"
                      fill="none"
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={gaugeMetrics.radius}
                      stroke={gaugeMetrics.stroke}
                      strokeWidth="12"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={gaugeMetrics.circumference}
                      strokeDashoffset={gaugeMetrics.dashOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    {scoreData.assessment_status === 'ASSESSED' &&
                    scoreData.overall_score !== null ? (
                      <>
                        <span className="text-2xl font-bold font-mono text-[#1D241C]">
                          {scoreData.overall_score.toFixed(1)}
                        </span>
                        <span className="text-[11px] font-semibold text-[#475745]">/ 100 SCORE</span>
                      </>
                    ) : (
                      <span className="text-xs font-bold font-mono text-[#475745] px-2">
                        {scoreData.assessment_status.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  <p className="text-xs font-semibold text-[#1D241C]">{scoreData.dataset_name}</p>
                  {scoreData.latest_assessment ? (
                    <p className="text-[11px] text-[#475745] font-mono">
                      Target: {scoreData.latest_assessment.target_type.toUpperCase()} &bull;{' '}
                      {scoreData.latest_assessment.total_records_evaluated.toLocaleString()} rows
                    </p>
                  ) : (
                    <div className="pt-1 flex gap-2 justify-center">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<ShieldCheck className="w-3 h-3" />}
                        onClick={() =>
                          navigate('/quality-rules', { state: { datasetId: selectedDatasetId } })
                        }
                      >
                        Run Rules
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<BarChart3 className="w-3 h-3" />}
                        onClick={() =>
                          navigate('/profiling', { state: { datasetId: selectedDatasetId } })
                        }
                      >
                        Profile
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* Severity Breakdown Cards (CRITICAL=3, WARNING=2, INFO=1) */}
            {(['CRITICAL', 'WARNING', 'INFO'] as const).map((sev) => {
              const item = scoreData.severity_breakdown.find((s) => s.severity === sev);
              const weightLabel = sev === 'CRITICAL' ? '3x Weight' : sev === 'WARNING' ? '2x Weight' : '1x Weight';
              return (
                <Card key={sev}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1D241C]">{sev} Rules</span>
                    <span className="px-2 py-0.5 rounded font-mono text-[10px] font-semibold bg-[#D5DAB8] text-[#1D241C] border border-[#AEB693]">
                      {weightLabel}
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-bold font-mono text-[#1D241C]">
                    {item && item.weighted_pass_percentage !== null && item.weighted_pass_percentage !== undefined
                      ? `${item.weighted_pass_percentage.toFixed(1)}%`
                      : '—'}
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-[#475745] font-mono">
                    <div className="flex justify-between">
                      <span>Passed / Failing:</span>
                      <span>
                        <strong className="text-[#263C25]">{item?.passed_rules ?? 0}</strong> /{' '}
                        <strong className={item && item.failing_rules > 0 ? 'text-rose-700' : ''}>
                          {item?.failing_rules ?? 0}
                        </strong>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Exec Errors:</span>
                      <span>{item?.error_rules ?? 0}</span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Critical Failures Alert Panel */}
          {scoreData.critical_failures.length > 0 && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 text-xs font-bold">
                <AlertOctagon className="w-4 h-4" />
                <span>
                  {scoreData.critical_failures.length} CRITICAL Rule Failure(s) Requiring Immediate Attention
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {scoreData.critical_failures.map((cf) => (
                  <div
                    key={cf.result_id}
                    className="p-2.5 rounded-lg bg-white border border-rose-200 text-xs"
                  >
                    <p className="font-semibold text-[#1D241C]">{cf.rule_name}</p>
                    <p className="font-mono text-[11px] text-[#475745]">
                      Col: {cf.column_name} ({cf.rule_type})
                    </p>
                    <p className="font-mono text-[11px] text-rose-700 mt-1 font-semibold">
                      {cf.failed_count.toLocaleString()} failed ({cf.failure_percentage}%) &bull;{' '}
                      {cf.pass_percentage}% pass
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Charts: Rule Pass/Failure Bars + Historical Score Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title="Rule Pass &amp; Failure Rates"
              subtitle="Per-rule compliance sorted by lowest pass rate"
            >
              {scoreData.rule_failures.length === 0 ? (
                <p className="text-xs text-[#475745] py-4">
                  No scored rule executions available for the current filter.
                </p>
              ) : (
                <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                  {scoreData.rule_failures.map((rf) => (
                    <div key={rf.result_id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1D241C] truncate">
                          {rf.rule_name}{' '}
                          <span className="font-mono text-[#475745] font-normal">
                            ({rf.column_name})
                          </span>
                        </span>
                        <span className="font-mono text-[11px] shrink-0 text-[#314431]">
                          {rf.pass_percentage}% ({rf.failed_count.toLocaleString()} failed)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-rose-100 border border-[#C6CCA8] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            rf.pass_percentage >= 95
                              ? 'bg-[#5E7A5B]'
                              : rf.pass_percentage >= 75
                              ? 'bg-[#789575]'
                              : 'bg-rose-600'
                          }`}
                          style={{ width: `${rf.pass_percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Historical Score Trend"
              subtitle="Quality score progression across persisted assessments"
            >
              {scoredHistory.length === 0 ? (
                <p className="text-xs text-[#475745] py-4">
                  Run quality checks on Raw and Processed datasets to chart quality score improvements.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="w-full bg-[#E5E8CE]/60 rounded-xl border border-[#C6CCA8] p-3">
                    <svg viewBox="0 0 420 150" className="w-full h-36 overflow-visible">
                      {/* Horizontal reference lines */}
                      {[100, 75, 50, 25, 0].map((val) => {
                        const y = 125 - (val / 100) * 105;
                        return (
                          <g key={val}>
                            <line
                              x1="34"
                              y1={y}
                              x2="405"
                              y2={y}
                              stroke="#AEB693"
                              strokeDasharray="3 3"
                              strokeWidth="0.8"
                            />
                            <text x="4" y={y + 3} fontSize="9" fill="#475745" fontFamily="monospace">
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {/* Polyline */}
                      {scoredHistory.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#5E7A5B"
                          strokeWidth="2.5"
                          points={scoredHistory
                            .map((item, idx) => {
                              const x =
                                44 +
                                (idx / Math.max(1, scoredHistory.length - 1)) * 350;
                              const y = 125 - ((item.overall_score || 0) / 100) * 105;
                              return `${x},${y}`;
                            })
                            .join(' ')}
                        />
                      )}

                      {/* Data points */}
                      {scoredHistory.map((item, idx) => {
                        const x =
                          scoredHistory.length === 1
                            ? 220
                            : 44 + (idx / Math.max(1, scoredHistory.length - 1)) * 350;
                        const score = item.overall_score || 0;
                        const y = 125 - (score / 100) * 105;
                        return (
                          <g key={item.assessment_id}>
                            <circle
                              cx={x}
                              cy={y}
                              r="4.5"
                              fill={item.target_type === 'processed' ? '#263C25' : '#789575'}
                              stroke="#F3F4E4"
                              strokeWidth="1.5"
                            />
                            <text
                              x={x}
                              y={y - 9}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="bold"
                              fill="#1D241C"
                              fontFamily="monospace"
                            >
                              {score.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <div className="space-y-1.5 max-h-[110px] overflow-y-auto text-[11px]">
                    {[...scoredHistory].reverse().slice(0, 6).map((item) => (
                      <div
                        key={item.assessment_id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#E5E8CE]/50 border border-[#C6CCA8]"
                      >
                        <span className="font-mono font-semibold uppercase text-[#1D241C]">
                          {item.target_type} &bull; {formatDateTime(item.created_at)}
                        </span>
                        <span className="font-mono font-bold text-[#263C25]">
                          {item.overall_score?.toFixed(1)} / 100
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Insights & Recommendations */}
          <Card
            title="Deterministic Quality Insights &amp; Recommendations"
            subtitle="Automated diagnostics derived from column profiles and rule outcomes"
          >
            {!insightsData ? (
              <p className="text-xs text-[#475745]">No insights available.</p>
            ) : (
              <div className="space-y-4">
                {insightsData.recommendations.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-[#D5DAB8]/70 border border-[#AEB693] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D241C]">
                      <Lightbulb className="w-4 h-4 text-[#5E7A5B]" />
                      <span>Prioritized Action Plan</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#263C25]">
                      {insightsData.recommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {insightsData.insights.map((ins) => {
                    const style = INSIGHT_STYLE[ins.severity] || INSIGHT_STYLE.INFO;
                    return (
                      <div key={ins.insight_id} className={`p-3.5 rounded-xl border ${style.border} text-xs`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-[#1D241C]">
                            {style.icon}
                            <span>{ins.title}</span>
                          </div>
                          {ins.metric_value && (
                            <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${style.badge}`}>
                              {ins.metric_value}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[#314431]">{ins.description}</p>
                        <p className="mt-1.5 text-[11px] font-medium text-[#1D241C]">
                          Recommendation: {ins.recommendation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Column Health + Raw vs Processed Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title="Column Quality Overview"
              subtitle="Rule pass percentages grouped by dataset column"
            >
              {scoreData.column_quality.length === 0 ? (
                <p className="text-xs text-[#475745]">Run quality rules to inspect per-column compliance.</p>
              ) : (
                <div className="overflow-x-auto max-h-[300px] overflow-y-auto rounded-lg border border-[#C6CCA8]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#D5DAB8] text-[#1D241C] sticky top-0 border-b border-[#AEB693]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Column</th>
                        <th className="py-2 px-3 font-semibold">Rules</th>
                        <th className="py-2 px-3 font-semibold">Avg Pass %</th>
                        <th className="py-2 px-3 font-semibold">Worst Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D5DAB8]">
                      {scoreData.column_quality.map((cq) => (
                        <tr key={cq.column_name} className="bg-[#F3F4E4]">
                          <td className="py-2 px-3 font-mono font-semibold text-[#1D241C]">
                            {cq.column_name}
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {cq.passed_rules}/{cq.rules_evaluated} passed
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-[#263C25]">
                            {cq.avg_pass_percentage}%
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {cq.worst_severity || 'NONE'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card
              title="Assessment Comparison (Raw vs. Processed)"
              subtitle="Compare score progression across two rule assessments"
            >
              {!historyData || historyData.assessments.length < 2 ? (
                <p className="text-xs text-[#475745]">
                  At least two quality assessments are required to compare before vs. after scores.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={baselineId}
                      onChange={(e) => setBaselineId(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
                    >
                      {historyData.assessments.map((a) => (
                        <option key={a.assessment_id} value={a.assessment_id}>
                          [{a.target_type.toUpperCase()}] {formatDateTime(a.created_at)} ({a.overall_score ?? a.assessment_status})
                        </option>
                      ))}
                    </select>
                    <select
                      value={comparisonId}
                      onChange={(e) => setComparisonId(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
                    >
                      {historyData.assessments.map((a) => (
                        <option key={a.assessment_id} value={a.assessment_id}>
                          [{a.target_type.toUpperCase()}] {formatDateTime(a.created_at)} ({a.overall_score ?? a.assessment_status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={isComparing}
                    icon={<GitCompare className="w-3.5 h-3.5" />}
                    onClick={handleCompareAssessments}
                  >
                    Compare Assessments
                  </Button>

                  {comparisonResult && (
                    <div className="space-y-2.5 pt-2 border-t border-[#C6CCA8]">
                      <div className="grid grid-cols-3 gap-2 font-mono">
                        <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                          <span className="text-[#475745] block">Score Delta</span>
                          <span className="font-bold text-[#1D241C]">
                            {comparisonResult.score_delta !== null
                              ? `${comparisonResult.score_delta >= 0 ? '+' : ''}${comparisonResult.score_delta}`
                              : 'N/A'}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                          <span className="text-[#475745] block">Passed &Delta;</span>
                          <span className="font-bold text-[#1D241C]">
                            {comparisonResult.passed_rules_delta >= 0 ? '+' : ''}
                            {comparisonResult.passed_rules_delta}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-[#E5E8CE]/70 border border-[#C6CCA8]">
                          <span className="text-[#475745] block">Failing &Delta;</span>
                          <span className="font-bold text-[#1D241C]">
                            {comparisonResult.failing_rules_delta >= 0 ? '+' : ''}
                            {comparisonResult.failing_rules_delta}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
