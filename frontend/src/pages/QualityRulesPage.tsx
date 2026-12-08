import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Plus,
  Play,
  Trash2,
  Edit3,
  Download,
  Search,
  Eye,
  X,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Database,
  Power,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { ToastContext } from '../components/layout/AppLayout';
import { datasetService } from '../services/datasetService';
import { profilingService } from '../services/profilingService';
import { qualityRulesService } from '../services/qualityRulesService';
import {
  Dataset,
  QualityRule,
  QualityRuleCreatePayload,
  QualityRuleResult,
  QualityRuleType,
  QualitySeverity,
  RuleFailureInspectionResponse,
} from '../types';
import { formatDateTime } from '../utils/formatters';

const RULE_TYPES: QualityRuleType[] = [
  'NOT_NULL',
  'UNIQUE',
  'RANGE',
  'REGEX',
  'DATA_TYPE',
  'MIN_LENGTH',
  'MAX_LENGTH',
  'ALLOWED_VALUES',
];

const SEVERITIES: QualitySeverity[] = ['CRITICAL', 'WARNING', 'INFO'];

const SEVERITY_BADGE: Record<QualitySeverity, string> = {
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  WARNING: 'bg-amber-100 text-amber-800 border-amber-300',
  INFO: 'bg-[#DDE3C8] text-[#2B3D29] border-[#8FA88B]',
};

interface RuleFormState {
  rule_name: string;
  scope: 'dataset' | 'global';
  column_name: string;
  rule_type: QualityRuleType;
  severity: QualitySeverity;
  enabled: boolean;
  // Config parameters
  treat_whitespace_as_null: boolean;
  ignore_nulls: boolean;
  allow_nulls: boolean;
  range_min: string;
  range_max: string;
  inclusive: boolean;
  regex_pattern: string;
  match_mode: 'fullmatch' | 'search';
  case_sensitive: boolean;
  expected_type: 'integer' | 'float' | 'numeric' | 'boolean' | 'datetime' | 'string';
  min_length: string;
  max_length: string;
  allowed_values_csv: string;
}

const DEFAULT_FORM: RuleFormState = {
  rule_name: '',
  scope: 'dataset',
  column_name: '',
  rule_type: 'NOT_NULL',
  severity: 'WARNING',
  enabled: true,
  treat_whitespace_as_null: true,
  ignore_nulls: true,
  allow_nulls: true,
  range_min: '',
  range_max: '',
  inclusive: true,
  regex_pattern: '',
  match_mode: 'fullmatch',
  case_sensitive: true,
  expected_type: 'numeric',
  min_length: '1',
  max_length: '255',
  allowed_values_csv: '',
};

export const QualityRulesPage: React.FC = () => {
  const location = useLocation();
  const toastCtx = useContext(ToastContext);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [targetType, setTargetType] = useState<'raw' | 'processed'>('raw');
  const [knownColumns, setKnownColumns] = useState<string[]>([]);

  const [rules, setRules] = useState<QualityRule[]>([]);
  const [results, setResults] = useState<QualityRuleResult[]>([]);
  const [latestAssessment, setLatestAssessment] = useState<{
    assessment_id: string;
    overall_score: number | null;
    assessment_status: string;
    target_type: string;
    created_at: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [includeGlobal, setIncludeGlobal] = useState(true);

  // Modal state
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [form, setForm] = useState<RuleFormState>(DEFAULT_FORM);

  // Failure sample modal
  const [failureModalData, setFailureModalData] = useState<RuleFailureInspectionResponse | null>(
    null
  );
  const [isLoadingFailures, setIsLoadingFailures] = useState(false);

  const selectedDataset = useMemo(
    () => datasets.find((d) => d.id === selectedDatasetId) || null,
    [datasets, selectedDatasetId]
  );

  useEffect(() => {
    const loadDatasets = async () => {
      try {
        setIsLoading(true);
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
        setIsLoading(false);
      }
    };
    loadDatasets();
  }, []);

  const fetchRulesAndResults = async (dsId: string) => {
    if (!dsId) return;
    try {
      const [rulesRes, resultsRes, profilesRes] = await Promise.all([
        qualityRulesService.listRules({
          dataset_id: dsId,
          include_global: includeGlobal,
          page: 1,
          page_size: 200,
        }),
        qualityRulesService.listDatasetResults(dsId, { page: 1, page_size: 100 }),
        profilingService.listDatasetProfiles(dsId, { page: 1, page_size: 1 }),
      ]);
      setRules(rulesRes.rules);
      setResults(resultsRes.results);
      setLatestAssessment(resultsRes.latest_assessment || null);

      if (profilesRes.profiles.length > 0) {
        const colsRes = await profilingService.getProfileColumns(
          profilesRes.profiles[0].profile_id
        );
        setKnownColumns(colsRes.columns.map((c) => c.column_name));
      } else {
        setKnownColumns([]);
      }
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load rules data', err.message);
    }
  };

  useEffect(() => {
    if (selectedDatasetId) {
      setTargetType('raw');
      fetchRulesAndResults(selectedDatasetId);
    }
  }, [selectedDatasetId, includeGlobal]);

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      const matchesSeverity = severityFilter === 'ALL' || r.severity === severityFilter;
      const matchesType = typeFilter === 'ALL' || r.rule_type === typeFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        r.rule_name.toLowerCase().includes(q) ||
        r.column_name.toLowerCase().includes(q);
      return matchesSeverity && matchesType && matchesSearch;
    });
  }, [rules, severityFilter, typeFilter, searchTerm]);

  const openCreateModal = () => {
    setEditingRuleId(null);
    setForm({
      ...DEFAULT_FORM,
      column_name: knownColumns[0] || '',
    });
    setShowRuleModal(true);
  };

  const openEditModal = (rule: QualityRule) => {
    const cfg = (rule.rule_config || {}) as Record<string, any>;
    setEditingRuleId(rule.rule_id);
    setForm({
      rule_name: rule.rule_name,
      scope: rule.dataset_id ? 'dataset' : 'global',
      column_name: rule.column_name,
      rule_type: rule.rule_type,
      severity: rule.severity,
      enabled: rule.enabled,
      treat_whitespace_as_null: Boolean(cfg.treat_whitespace_as_null ?? true),
      ignore_nulls: Boolean(cfg.ignore_nulls ?? true),
      allow_nulls: Boolean(cfg.allow_nulls ?? true),
      range_min: cfg.min !== undefined && cfg.min !== null ? String(cfg.min) : '',
      range_max: cfg.max !== undefined && cfg.max !== null ? String(cfg.max) : '',
      inclusive: Boolean(cfg.inclusive ?? true),
      regex_pattern: String(cfg.pattern ?? ''),
      match_mode: cfg.match_mode === 'search' ? 'search' : 'fullmatch',
      case_sensitive: Boolean(cfg.case_sensitive ?? true),
      expected_type: (cfg.expected_type as RuleFormState['expected_type']) || 'numeric',
      min_length: cfg.min_length !== undefined ? String(cfg.min_length) : '1',
      max_length: cfg.max_length !== undefined ? String(cfg.max_length) : '255',
      allowed_values_csv: Array.isArray(cfg.allowed_values)
        ? cfg.allowed_values.join(', ')
        : '',
    });
    setShowRuleModal(true);
  };

  const buildRuleConfig = (): Record<string, unknown> => {
    switch (form.rule_type) {
      case 'NOT_NULL':
        return { treat_whitespace_as_null: form.treat_whitespace_as_null };
      case 'UNIQUE':
        return { ignore_nulls: form.ignore_nulls };
      case 'RANGE': {
        const cfg: Record<string, unknown> = {
          inclusive: form.inclusive,
          allow_nulls: form.allow_nulls,
        };
        if (form.range_min.trim() !== '') cfg.min = Number(form.range_min);
        if (form.range_max.trim() !== '') cfg.max = Number(form.range_max);
        return cfg;
      }
      case 'REGEX':
        return {
          pattern: form.regex_pattern,
          match_mode: form.match_mode,
          case_sensitive: form.case_sensitive,
          allow_nulls: form.allow_nulls,
        };
      case 'DATA_TYPE':
        return {
          expected_type: form.expected_type,
          allow_nulls: form.allow_nulls,
        };
      case 'MIN_LENGTH':
        return {
          min_length: parseInt(form.min_length, 10),
          allow_nulls: form.allow_nulls,
        };
      case 'MAX_LENGTH':
        return {
          max_length: parseInt(form.max_length, 10),
          allow_nulls: form.allow_nulls,
        };
      case 'ALLOWED_VALUES': {
        const items = form.allowed_values_csv
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        return {
          allowed_values: items,
          case_sensitive: form.case_sensitive,
          allow_nulls: form.allow_nulls,
        };
      }
      default:
        return {};
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingRule(true);
      const ruleConfig = buildRuleConfig();
      if (editingRuleId) {
        await qualityRulesService.updateRule(editingRuleId, {
          rule_name: form.rule_name,
          column_name: form.column_name,
          rule_type: form.rule_type,
          rule_config: ruleConfig,
          severity: form.severity,
          enabled: form.enabled,
        });
        toastCtx?.addToast('success', 'Rule Updated', `Updated quality rule "${form.rule_name}".`);
      } else {
        const payload: QualityRuleCreatePayload = {
          dataset_id: form.scope === 'dataset' ? selectedDatasetId : null,
          rule_name: form.rule_name,
          column_name: form.column_name,
          rule_type: form.rule_type,
          rule_config: ruleConfig,
          severity: form.severity,
          enabled: form.enabled,
        };
        await qualityRulesService.createRule(payload);
        toastCtx?.addToast('success', 'Rule Created', `Added quality rule "${form.rule_name}".`);
      }
      setShowRuleModal(false);
      await fetchRulesAndResults(selectedDatasetId);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to Save Rule', err.message);
    } finally {
      setIsSavingRule(false);
    }
  };

  const handleToggleRule = async (rule: QualityRule) => {
    try {
      await qualityRulesService.updateRule(rule.rule_id, { enabled: !rule.enabled });
      setRules((prev) =>
        prev.map((r) => (r.rule_id === rule.rule_id ? { ...r, enabled: !r.enabled } : r))
      );
      toastCtx?.addToast(
        'info',
        rule.enabled ? 'Rule Disabled' : 'Rule Enabled',
        `"${rule.rule_name}" is now ${rule.enabled ? 'inactive' : 'active'}.`
      );
    } catch (err: any) {
      toastCtx?.addToast('error', 'Toggle Failed', err.message);
    }
  };

  const handleDeleteRule = async (rule: QualityRule) => {
    try {
      await qualityRulesService.deleteRule(rule.rule_id);
      toastCtx?.addToast('info', 'Rule Deleted', `Removed "${rule.rule_name}".`);
      await fetchRulesAndResults(selectedDatasetId);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Delete Failed', err.message);
    }
  };

  const handleRunQualityCheck = async () => {
    if (!selectedDatasetId) return;
    try {
      setIsExecuting(true);
      const res = await qualityRulesService.executeQualityCheck(selectedDatasetId, {
        target_type: targetType,
        include_global_rules: includeGlobal,
      });
      toastCtx?.addToast(
        res.assessment_status === 'ASSESSMENT_ERROR' ? 'error' : 'success',
        'Quality Check Completed',
        `Evaluated ${res.total_rules} rule(s). Status: ${res.assessment_status}${
          res.overall_score !== null ? ` (${res.overall_score}/100)` : ''
        }.`
      );
      await fetchRulesAndResults(selectedDatasetId);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Quality Check Failed', err.message);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleInspectFailures = async (resultId: string) => {
    try {
      setIsLoadingFailures(true);
      const data = await qualityRulesService.getFailureInspection(resultId, 100);
      setFailureModalData(data);
    } catch (err: any) {
      toastCtx?.addToast('error', 'Failed to load failure samples', err.message);
    } finally {
      setIsLoadingFailures(false);
    }
  };

  if (isLoading) {
    return <LoadingSpinner message="Loading Data Quality Rules engine..." />;
  }

  if (datasets.length === 0) {
    return (
      <EmptyState
        icon={<Database className="w-8 h-8" />}
        title="No Datasets Registered"
        description="Upload a CSV or Excel dataset first to configure and execute data quality rules."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[#AEB693]">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#1D241C]">
            Configurable Data Quality Rules
          </h2>
          <p className="text-xs text-[#475745] mt-1">
            Define allowlisted declarative validation rules without code injection or source mutation.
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
            <button
              type="button"
              onClick={() => setTargetType('raw')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                targetType === 'raw' ? 'bg-[#789575] text-white' : 'text-[#475745]'
              }`}
            >
              Raw
            </button>
            <button
              type="button"
              disabled={!selectedDataset?.processed_file_path}
              onClick={() => setTargetType('processed')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                targetType === 'processed'
                  ? 'bg-[#789575] text-white'
                  : 'text-[#475745] disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              Processed
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            New Rule
          </Button>

          <Button
            variant="primary"
            size="sm"
            isLoading={isExecuting}
            icon={<Play className="w-3.5 h-3.5" />}
            onClick={handleRunQualityCheck}
          >
            Run Quality Check
          </Button>
        </div>
      </div>

      {/* Latest Assessment Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <span className="text-xs font-semibold text-[#475745]">Applicable Active Rules</span>
          <p className="mt-2 text-2xl font-bold font-mono text-[#1D241C]">
            {rules.filter((r) => r.enabled).length} / {rules.length}
          </p>
          <p className="text-xs text-[#475745] mt-1">
            {rules.filter((r) => !r.dataset_id).length} global &bull;{' '}
            {rules.filter((r) => Boolean(r.dataset_id)).length} dataset-scoped
          </p>
        </Card>

        <Card>
          <span className="text-xs font-semibold text-[#475745]">Latest Assessment Score</span>
          <p className="mt-2 text-2xl font-bold font-mono text-[#1D241C]">
            {latestAssessment?.overall_score !== null && latestAssessment?.overall_score !== undefined
              ? `${latestAssessment.overall_score} / 100`
              : latestAssessment?.assessment_status || 'NOT_ASSESSED'}
          </p>
          <p className="text-xs text-[#475745] mt-1">
            {latestAssessment
              ? `Status: ${latestAssessment.assessment_status} (${latestAssessment.target_type.toUpperCase()})`
              : 'Execute rules to score dataset'}
          </p>
        </Card>

        <Card>
          <span className="text-xs font-semibold text-[#475745]">Recorded Rule Executions</span>
          <p className="mt-2 text-2xl font-bold font-mono text-[#1D241C]">
            {results.length}
          </p>
          <p className="text-xs text-[#475745] mt-1">
            Failing rules logged non-destructively with samples
          </p>
        </Card>
      </div>

      {/* Rules Registry Card */}
      <Card
        title="Configured Quality Rules"
        subtitle="Enable, edit, filter, or delete validation rules"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#314431] mr-1 cursor-pointer">
              <input
                type="checkbox"
                checked={includeGlobal}
                onChange={(e) => setIncludeGlobal(e.target.checked)}
                className="rounded border-[#AEB693] text-[#789575]"
              />
              Include Global Rules
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#475745] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search rule or column..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
            >
              <option value="ALL">All Severities</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-[#E5E8CE]/60 border border-[#AEB693] text-[#1D241C]"
            >
              <option value="ALL">All Rule Types</option>
              {RULE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {filteredRules.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-7 h-7" />}
            title="No Quality Rules Matching Filter"
            description="Create a rule to enforce completeness, uniqueness, value ranges, data types, regex formats, or allowed values."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#C6CCA8]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#D5DAB8] text-[#1D241C] border-b border-[#AEB693]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Rule Name</th>
                  <th className="py-2.5 px-3 font-semibold">Column</th>
                  <th className="py-2.5 px-3 font-semibold">Type &amp; Parameters</th>
                  <th className="py-2.5 px-3 font-semibold">Severity</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DAB8]">
                {filteredRules.map((rule) => (
                  <tr key={rule.rule_id} className="bg-[#F3F4E4] hover:bg-[#E5E8CE]/60">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#1D241C] flex items-center gap-1.5">
                        <span>{rule.rule_name}</span>
                        {!rule.dataset_id && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E5E8CE] border border-[#AEB693] text-[10px] font-mono text-[#314431]">
                            <Globe className="w-2.5 h-2.5" /> GLOBAL
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-[#314431]">
                      {rule.column_name}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#475745]">
                      <span className="font-semibold text-[#1D241C]">{rule.rule_type}</span>
                      {rule.rule_config && Object.keys(rule.rule_config).length > 0 && (
                        <span className="ml-2 text-[11px] text-[#5A6C58]">
                          {JSON.stringify(rule.rule_config)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold ${
                          SEVERITY_BADGE[rule.severity]
                        }`}
                      >
                        {rule.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleRule(rule)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border ${
                          rule.enabled
                            ? 'bg-[#789575]/20 text-[#1F351E] border-[#789575]'
                            : 'bg-[#E5E8CE] text-[#5A6C58] border-[#AEB693]'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {rule.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(rule)}
                          title="Edit rule"
                          className="p-1.5 rounded hover:bg-[#D5DAB8] text-[#314431]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule)}
                          title="Delete rule"
                          className="p-1.5 rounded hover:bg-rose-100 text-rose-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Rule Execution Results Table */}
      <Card
        title="Rule Execution History &amp; Failures"
        subtitle="Inspect rule pass/fail metrics and download failing record samples"
      >
        {results.length === 0 ? (
          <p className="text-xs text-[#475745] py-4">
            No quality rule runs recorded yet for {selectedDataset?.dataset_name}. Click &ldquo;Run Quality Check&rdquo; above.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-lg border border-[#C6CCA8]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#D5DAB8] text-[#1D241C] sticky top-0 border-b border-[#AEB693]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Rule &amp; Column</th>
                  <th className="py-2.5 px-3 font-semibold">Target</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Pass Rate</th>
                  <th className="py-2.5 px-3 font-semibold">Passed / Failed</th>
                  <th className="py-2.5 px-3 font-semibold">Executed</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Failures</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DAB8]">
                {results.map((res) => (
                  <tr key={res.result_id} className="bg-[#F3F4E4] hover:bg-[#E5E8CE]/50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#1D241C]">
                        {res.rule_name || res.rule_id}
                      </div>
                      <div className="font-mono text-[11px] text-[#475745]">
                        {res.column_name} &bull; {res.rule_type} &bull; {res.severity}
                      </div>
                      {res.execution_message && (
                        <p className="text-[11px] text-rose-700 mt-0.5">{res.execution_message}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase text-[11px]">
                      {res.target_type}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[11px] border ${
                          res.execution_status === 'success'
                            ? 'bg-[#789575]/20 text-[#1F351E] border-[#789575]/40'
                            : res.execution_status === 'error'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-[#E5E8CE] text-[#475745] border-[#AEB693]'
                        }`}
                      >
                        {res.execution_status === 'success' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {res.execution_status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <div className="w-28 space-y-1">
                        <span className="font-semibold text-[#1D241C]">{res.pass_percentage}%</span>
                        <div className="h-1.5 rounded-full bg-[#E5E8CE] overflow-hidden border border-[#C6CCA8]">
                          <div
                            className={`h-full rounded-full ${
                              res.pass_percentage >= 95 ? 'bg-[#789575]' : 'bg-amber-600'
                            }`}
                            style={{ width: `${res.pass_percentage}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <span className="text-[#263C25]">{res.passed_count.toLocaleString()}</span> /{' '}
                      <span className={res.failed_count > 0 ? 'text-rose-700 font-bold' : 'text-[#475745]'}>
                        {res.failed_count.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#475745]">
                      {formatDateTime(res.executed_at)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {res.failed_count > 0 ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Eye className="w-3 h-3" />}
                            onClick={() => handleInspectFailures(res.result_id)}
                          >
                            Samples
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Download className="w-3 h-3" />}
                            onClick={() => qualityRulesService.downloadFailures(res.result_id, 'csv')}
                          >
                            CSV
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[#5E7A5B] font-mono">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Rule Modal */}
      {showRuleModal && (
        <div className="fixed inset-0 z-50 bg-[#1D241C]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#F3F4E4] border border-[#AEB693] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#D5DAB8] border-b border-[#AEB693]">
              <h3 className="text-sm font-bold text-[#1D241C]">
                {editingRuleId ? 'Edit Quality Rule' : 'Create Data Quality Rule'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRuleModal(false)}
                className="p-1 rounded hover:bg-[#E5E8CE] text-[#314431]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-[#314431] block mb-1">Rule Name</label>
                  <input
                    required
                    type="text"
                    value={form.rule_name}
                    onChange={(e) => setForm({ ...form, rule_name: e.target.value })}
                    placeholder="e.g., Valid Customer Email"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#AEB693] text-[#1D241C]"
                  />
                </div>

                {!editingRuleId && (
                  <div>
                    <label className="font-semibold text-[#314431] block mb-1">Rule Scope</label>
                    <select
                      value={form.scope}
                      onChange={(e) =>
                        setForm({ ...form, scope: e.target.value as 'dataset' | 'global' })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#AEB693] text-[#1D241C]"
                    >
                      <option value="dataset">
                        Selected Dataset ({selectedDataset?.dataset_name})
                      </option>
                      <option value="global">Global Reusable Rule</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="font-semibold text-[#314431] block mb-1">Target Column</label>
                  <input
                    required
                    list="known-columns-list"
                    type="text"
                    value={form.column_name}
                    onChange={(e) => setForm({ ...form, column_name: e.target.value })}
                    placeholder="Column name..."
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#AEB693] text-[#1D241C] font-mono"
                  />
                  <datalist id="known-columns-list">
                    {knownColumns.map((col) => (
                      <option key={col} value={col} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="font-semibold text-[#314431] block mb-1">Rule Type</label>
                  <select
                    value={form.rule_type}
                    onChange={(e) =>
                      setForm({ ...form, rule_type: e.target.value as QualityRuleType })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#AEB693] text-[#1D241C] font-mono"
                  >
                    {RULE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[#314431] block mb-1">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) =>
                      setForm({ ...form, severity: e.target.value as QualitySeverity })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#AEB693] text-[#1D241C]"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Rule Parameters */}
              <div className="p-3 rounded-lg bg-[#E5E8CE]/60 border border-[#C6CCA8] space-y-3">
                <span className="font-semibold text-[#1D241C] block">
                  Parameters ({form.rule_type})
                </span>

                {form.rule_type === 'NOT_NULL' && (
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.treat_whitespace_as_null}
                      onChange={(e) =>
                        setForm({ ...form, treat_whitespace_as_null: e.target.checked })
                      }
                    />
                    Treat empty / whitespace-only strings as null
                  </label>
                )}

                {form.rule_type === 'UNIQUE' && (
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.ignore_nulls}
                      onChange={(e) => setForm({ ...form, ignore_nulls: e.target.checked })}
                    />
                    Ignore null values during duplicate uniqueness check
                  </label>
                )}

                {form.rule_type === 'RANGE' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block mb-1 text-[#475745]">Min Bound</label>
                      <input
                        type="number"
                        step="any"
                        value={form.range_min}
                        onChange={(e) => setForm({ ...form, range_min: e.target.value })}
                        placeholder="Optional min"
                        className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-[#475745]">Max Bound</label>
                      <input
                        type="number"
                        step="any"
                        value={form.range_max}
                        onChange={(e) => setForm({ ...form, range_max: e.target.value })}
                        placeholder="Optional max"
                        className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 col-span-2">
                      <input
                        type="checkbox"
                        checked={form.inclusive}
                        onChange={(e) => setForm({ ...form, inclusive: e.target.checked })}
                      />
                      Inclusive boundaries
                    </label>
                  </div>
                )}

                {form.rule_type === 'REGEX' && (
                  <div className="space-y-2">
                    <div>
                      <label className="block mb-1 text-[#475745]">Regex Pattern</label>
                      <input
                        required
                        type="text"
                        value={form.regex_pattern}
                        onChange={(e) => setForm({ ...form, regex_pattern: e.target.value })}
                        placeholder="e.g., ^[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9-.]+$"
                        className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-4">
                      <select
                        value={form.match_mode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            match_mode: e.target.value as 'fullmatch' | 'search',
                          })
                        }
                        className="px-2 py-1 rounded bg-white border border-[#AEB693]"
                      >
                        <option value="fullmatch">Full Match</option>
                        <option value="search">Substring Search</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.case_sensitive}
                          onChange={(e) => setForm({ ...form, case_sensitive: e.target.checked })}
                        />
                        Case Sensitive
                      </label>
                    </div>
                  </div>
                )}

                {form.rule_type === 'DATA_TYPE' && (
                  <div>
                    <label className="block mb-1 text-[#475745]">Expected Data Type</label>
                    <select
                      value={form.expected_type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          expected_type: e.target.value as RuleFormState['expected_type'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                    >
                      <option value="integer">integer</option>
                      <option value="float">float</option>
                      <option value="numeric">numeric</option>
                      <option value="boolean">boolean</option>
                      <option value="datetime">datetime</option>
                      <option value="string">string</option>
                    </select>
                  </div>
                )}

                {form.rule_type === 'MIN_LENGTH' && (
                  <div>
                    <label className="block mb-1 text-[#475745]">Minimum Length</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={form.min_length}
                      onChange={(e) => setForm({ ...form, min_length: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                    />
                  </div>
                )}

                {form.rule_type === 'MAX_LENGTH' && (
                  <div>
                    <label className="block mb-1 text-[#475745]">Maximum Length</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={form.max_length}
                      onChange={(e) => setForm({ ...form, max_length: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                    />
                  </div>
                )}

                {form.rule_type === 'ALLOWED_VALUES' && (
                  <div className="space-y-2">
                    <label className="block mb-1 text-[#475745]">
                      Allowed Values (comma-separated)
                    </label>
                    <input
                      required
                      type="text"
                      value={form.allowed_values_csv}
                      onChange={(e) => setForm({ ...form, allowed_values_csv: e.target.value })}
                      placeholder="e.g., active, inactive, pending"
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-[#AEB693] font-mono"
                    />
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.case_sensitive}
                        onChange={(e) => setForm({ ...form, case_sensitive: e.target.checked })}
                      />
                      Case Sensitive
                    </label>
                  </div>
                )}

                {!['NOT_NULL', 'UNIQUE'].includes(form.rule_type) && (
                  <label className="inline-flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      checked={form.allow_nulls}
                      onChange={(e) => setForm({ ...form, allow_nulls: e.target.checked })}
                    />
                    Allow null values (check nulls separately with NOT_NULL)
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#C6CCA8]">
                <Button variant="outline" size="sm" type="button" onClick={() => setShowRuleModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" isLoading={isSavingRule}>
                  {editingRuleId ? 'Save Changes' : 'Create Rule'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Failure Samples Inspection Modal */}
      {(failureModalData || isLoadingFailures) && (
        <div className="fixed inset-0 z-50 bg-[#1D241C]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#F3F4E4] border border-[#AEB693] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#D5DAB8] border-b border-[#AEB693]">
              <div>
                <h3 className="text-sm font-bold text-[#1D241C]">
                  {failureModalData
                    ? `Failed Records: ${failureModalData.rule_name} (${failureModalData.column_name})`
                    : 'Loading Failed Records...'}
                </h3>
                {failureModalData && (
                  <p className="text-[11px] text-[#475745] font-mono">
                    {failureModalData.failed_count.toLocaleString()} failing records of{' '}
                    {failureModalData.total_evaluated.toLocaleString()} evaluated ({failureModalData.source} scan)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFailureModalData(null)}
                className="p-1 rounded hover:bg-[#E5E8CE] text-[#314431]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {isLoadingFailures ? (
                <LoadingSpinner message="Scanning failed samples..." />
              ) : (
                failureModalData && (
                  <>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Download className="w-3.5 h-3.5" />}
                        onClick={() =>
                          qualityRulesService.downloadFailures(failureModalData.result_id, 'json')
                        }
                      >
                        Download JSON
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Download className="w-3.5 h-3.5" />}
                        onClick={() =>
                          qualityRulesService.downloadFailures(failureModalData.result_id, 'csv')
                        }
                      >
                        Download CSV
                      </Button>
                    </div>

                    <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-lg border border-[#C6CCA8]">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-[#D5DAB8] text-[#1D241C] sticky top-0 border-b border-[#AEB693]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Row #</th>
                            <th className="py-2 px-3 font-semibold">Failing Value</th>
                            <th className="py-2 px-3 font-semibold">Row Context Preview</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D5DAB8]">
                          {failureModalData.samples.map((s, idx) => (
                            <tr key={idx} className="bg-[#F3F4E4]">
                              <td className="py-2 px-3 font-mono font-semibold text-[#1D241C]">
                                {s.row_index}
                              </td>
                              <td className="py-2 px-3 font-mono text-rose-700 font-semibold">
                                {s.value === null || s.value === '' ? '<NULL/EMPTY>' : s.value}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#475745] max-w-md truncate">
                                {JSON.stringify(s.record || s.record_preview || {})}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
