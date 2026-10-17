import React from 'react';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { PipelineRun } from '../../types';
import { formatDateTime, formatDuration } from '../../utils/formatters';
import { Terminal, AlertCircle } from 'lucide-react';

interface RunDetailModalProps {
  run: PipelineRun | null;
  onClose: () => void;
}

export const RunDetailModal: React.FC<RunDetailModalProps> = ({ run, onClose }) => {
  if (!run) return null;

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
            <span className="text-slate-200">{run.dataset_id}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Airflow DAG Run ID</span>
            <span className="text-slate-200">{run.airflow_dag_run_id || 'Awaiting Airflow Scheduler'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Started At</span>
            <span className="text-slate-200">{formatDateTime(run.started_at)}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 text-[10px] block">Completed At</span>
            <span className="text-slate-200">{formatDateTime(run.completed_at)}</span>
          </div>
        </div>

        {/* Error Details */}
        {run.error_message && (
          <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-300">
            <div className="flex items-center gap-2 font-semibold mb-1">
              <AlertCircle className="w-4 h-4 text-rose-400" />
              <span>Failure Log Excerpt</span>
            </div>
            <p className="font-mono text-[11px] whitespace-pre-wrap">{run.error_message}</p>
          </div>
        )}

        {/* Task-Level Execution Progress */}
        <div>
          <h4 className="font-semibold text-slate-200 mb-2 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <span>Task-Level Execution Sequence</span>
          </h4>

          {run.task_logs && run.task_logs.length > 0 ? (
            <div className="space-y-2">
              {run.task_logs.map((task) => (
                <div
                  key={task.id}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between"
                >
                  <div>
                    <span className="font-mono font-medium text-slate-200">{task.task_name}</span>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {task.log_excerpt || 'No excerpt available'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-mono text-slate-400">
                      Proc: {task.records_processed} | Rej: {task.records_rejected}
                    </span>
                    <Badge status={task.status} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 text-center font-mono text-[11px]">
              Task progression awaiting Airflow scheduler execution.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
