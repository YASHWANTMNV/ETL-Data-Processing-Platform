import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Workflow,
  Database,
  BarChart3,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { healthService } from '../../services/healthService';
import { HealthCheckResponse } from '../../types';

export const IntegrationsStatus: React.FC = () => {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchHealth = async () => {
    try {
      setIsLoading(true);
      const data = await healthService.getHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">
            Platform Integrations & Infrastructure
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time verification of cloud storage, workflow orchestrator, and analytics warehouse.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchHealth}
          >
            Re-test Connectivity
          </Button>
        </div>
      </div>

      {isLoading ? (
        <LoadingSpinner message="Testing platform integrations..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 1. Supabase Cloud Storage */}
          <Card
            title="Supabase Cloud Storage"
            subtitle="Private object storage for raw, processed, and rejected datasets"
            action={
              <Badge
                status={health?.services?.supabase_storage?.status || 'not_configured'}
                size="sm"
              />
            }
          >
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-950/60 border border-emerald-800/80 flex items-center justify-center text-emerald-400 flex-shrink-0">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Private Bucket Architecture</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Utilizes 3 isolated private storage buckets:
                  </p>
                  <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
                    <li>&bull; <code className="text-indigo-300">raw-datasets</code>: Immutable uploaded CSV files</li>
                    <li>&bull; <code className="text-cyan-300">processed-datasets</code>: Curated output from PySpark</li>
                    <li>&bull; <code className="text-rose-300">rejected-datasets</code>: Quarantine audit for failed records</li>
                  </ul>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400">
                <span className="text-slate-500 block text-[10px]">VERIFIED BACKEND STATUS:</span>
                <span className="text-slate-300">
                  {health?.services?.supabase_storage?.details || 'Awaiting SUPABASE_URL in backend configuration.'}
                </span>
              </div>
            </div>
          </Card>

          {/* 2. Apache Airflow Orchestrator */}
          <Card
            title="Apache Airflow Orchestrator"
            subtitle="DAG scheduling, dependency graph, and task execution"
            action={
              <Badge
                status={health?.services?.airflow?.status || 'not_configured'}
                size="sm"
              />
            }
          >
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-800/80 flex items-center justify-center text-cyan-400 flex-shrink-0">
                  <Workflow className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">DAG Pipeline Controller</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Dispatches asynchronous batch tasks. Datasets are passed via storage paths, never through XCom.
                  </p>
                  <div className="mt-2 font-mono text-[11px] text-slate-300">
                    Primary DAG: <code className="text-cyan-300">generic_csv_etl</code>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400">
                <span className="text-slate-500 block text-[10px]">VERIFIED BACKEND STATUS:</span>
                <span className="text-slate-300">
                  {health?.services?.airflow?.details || 'Airflow orchestrator service awaiting start.'}
                </span>
                {health?.services?.airflow?.latency_ms && (
                  <span className="text-slate-500 block mt-0.5">
                    Latency: {health.services.airflow.latency_ms}ms
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* 3. MySQL Analytics Warehouse */}
          <Card
            title="MySQL Analytics Warehouse & Metadata"
            subtitle="Relational warehouse and application metadata catalog"
            action={
              <Badge
                status={health?.services?.mysql?.status || 'unavailable'}
                size="sm"
              />
            }
          >
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-950/60 border border-indigo-800/80 flex items-center justify-center text-indigo-400 flex-shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Dynamic Warehouse Tables</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Houses metadata models alongside safely parameterized dynamic dataset warehouse tables (<code className="text-indigo-300 font-mono">wh_ds_*</code>).
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400">
                <span className="text-slate-500 block text-[10px]">VERIFIED BACKEND STATUS:</span>
                <span className="text-slate-300">
                  {health?.services?.mysql?.details || 'Database connection status pending.'}
                </span>
                {health?.services?.mysql?.latency_ms && (
                  <span className="text-slate-500 block mt-0.5">
                    Query Latency: {health.services.mysql.latency_ms}ms
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* 4. Microsoft Power BI Desktop */}
          <Card
            title="Microsoft Power BI Desktop"
            subtitle="Business intelligence reporting and analytical dashboards"
            action={<Badge status="healthy" label="Documentation Ready" size="sm" />}
          >
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-950/60 border border-amber-800/80 flex items-center justify-center text-amber-400 flex-shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-200">Connector Mode: Import Mode</h4>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    The native Power BI MySQL connector operates using <strong>Import mode</strong>. Scheduled dataset refreshes load curated tables from the MySQL warehouse into the Power BI VertiPaq engine.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400">
                <span className="text-slate-500 block text-[10px]">POWER BI DATA MODEL PLAN:</span>
                <span className="text-slate-300">
                  Documented under <code className="text-amber-300">docs/POWERBI.md</code> with starter SQL analytical warehouse views.
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Security Banner */}
      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-3 text-xs text-slate-400">
        <ShieldCheck className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
        <div>
          <h4 className="font-semibold text-slate-200">Enterprise Security Boundary</h4>
          <p className="mt-0.5 leading-relaxed">
            All private keys, connection strings, service-role tokens, and database passwords are restricted strictly to the FastAPI backend and server environment variables. Browser code never receives privileged credentials.
          </p>
        </div>
      </div>
    </div>
  );
};
