import React from 'react';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { PipelineRun } from '../../types';
import { formatDateTime, formatDuration } from '../../utils/formatters';
import { Terminal, AlertCircle, Info, Cpu } from 'lucide-react';

interface RunDetailModalProps {
  run: PipelineRun | null;
  onClose: () => void;
}

const STAGE_LABELS: Record<string, string> = {
  ingest_raw_data: '1. Ingest Raw Data (Supabase Storage)',
  detect_schema: '2. Schema Detection & Type Inference',
  profile_quality: '3. Data Quality Profiling & Metrics',
  transform_clean: '4. Clean & Standardize Records',
  separate_datasets: '5. Separate Valid & Quarantined Records',
  load_supabase_warehouse: '6. Load Supabase PostgreSQL Warehouse',
  // Backwards compatibility mappings for older runs
  validate_raw_csv: '1. Validate Raw CSV',
  spark_transform: '2. Clean & Profile Quality',
  load_mysql_warehouse: '3. Load Analytical Warehouse',
};

/** Returns styling + label for the error_message block based on run status */
function getMessageContext(status: string): {
  wrapperClass: string;
  iconClass: string;
  Icon: React.FC<{ className?: string }>;
  label: string;
} {
  const s = status.toLowerCase();
  if (s === 'failed') {
    return {
      wrapperClass: 'bg-rose-950/40 border border-rose-800/80 text-rose-300',
      iconClass: 'text-rose-400',
      Icon: AlertCircle,
      label: 'Failure Diagnostic Log',
    };
  }
  if (s === 'queued' || s === 'pending') {
    return {
      wrapperClass: 'bg-indigo-950/40 border border-indigo-800/60 text-indigo-300',
      iconClass: 'text-indigo-400',
      Icon: Info,
      label: 'PostgreSQL Queue Status',
    };
  }
  if (s === 'running' || s === 'processing') {
    return {
      wrapperClass: 'bg-cyan-950/40 border border-cyan-800/60 text-cyan-300',
      iconClass: 'text-cyan-400',
      Icon: Info,
      label: 'Worker Execution In Progress',
    };
  }
  return {
    wrapperClass: 'bg-amber-950/40 border border-amber-800/60 text-amber-300',
    iconClass: 'text-amber-400',
    Icon: AlertCircle,
    label: 'Status Note',
  };
}

export const RunDetailModal: React.FC<RunDetailModalProps> = ({ run, onClose }) => {
  if (!run) return null;

  const msgCtx = getMessageContext(run.status);
  const { Icon } = msgCtx;

  return (
    <Modal
      isOpen={!!run}
      onClose={onClose}
      title={`Pipeline Run Telemetry`}
      subtitle={`Run ID: ${run.id}`}
      maxWidth="2xl"
    >
      <div className="space-y-6 text-xs">
        {/* Status Header */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-slate-400 block uppercase text-[10px] font-bold">Execution Status</span>
            <div className="mt-1 flex items-center gap-2">
              <Badge status={run.status} size="md" />
              <span className="text-slate-400">via {run.trigger_type} trigger</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-slate-400 block uppercase text-[10px] font-bold">Duration</span>
            <span className="mt-1 inline-block font-mono text-slate-100 font-semibold text-sm">
              {formatDuration(run.duration_seconds)}
            </span>
          </div>
        </div>

        {/* Identifiers and Timestamps */}
        <div className="grid grid-cols-2 gap-4 font-mono">
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Dataset ID</span>
            <span className="text-slate-200 truncate block">{run.dataset_id}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Queue Job ID</span>
            <span className="text-slate-200 truncate block">{run.job_id || 'Awaiting Worker Claim'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">ETL Worker Instance</span>
            <span className="text-slate-200 truncate block">{run.worker_id || 'Dedicated Python Worker Pool'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Started At</span>
            <span className="text-slate-200">{formatDateTime(run.started_at)}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 col-span-2">
            <span className="text-slate-400 text-[10px] block">Completed At</span>
            <span className="text-slate-200">{formatDateTime(run.completed_at)}</span>
          </div>
        </div>

        {/* Status Message */}
        {run.error_message && (
          <div className={`p-4 rounded-xl ${msgCtx.wrapperClass}`}>
            <div className="flex items-center gap-2 font-semibold mb-1">
              <Icon className={`w-4 h-4 ${msgCtx.iconClass}`} />
              <span>{msgCtx.label}</span>
            </div>
            <p className="font-mono text-[11px] whitespace-pre-wrap">{run.error_message}</p>
          </div>
        )}

        {/* Task-Level Execution Progress */}
        <div>
          <h4 className="font-semibold text-slate-200 mb-2 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <span>6-Stage Task Execution Sequence</span>
          </h4>

          {run.task_logs && run.task_logs.length > 0 ? (
            <div className="space-y-2">
              {run.task_logs.map((task) => (
                <div
                  key={task.id}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between"
                >
                  <div className="flex-1 mr-4">
                    <span className="font-mono font-medium text-slate-200">
                      {STAGE_LABELS[task.task_name] || task.task_name}
                    </span>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {task.log_excerpt || 'No excerpt available'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-[11px] font-mono text-slate-400">
                      Proc: {task.records_processed ?? 0} | Rej: {task.records_rejected ?? 0}
                    </span>
                    <Badge status={task.status} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 text-center font-mono text-[11px] flex items-center justify-center gap-2">
              <Cpu className="w-4 h-4 text-purple-400 animate-pulse" />
              <span>Task execution awaiting Python ETL Worker pickup from PostgreSQL queue.</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
