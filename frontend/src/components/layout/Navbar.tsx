import React, { useEffect, useState } from 'react';
import { healthService } from '../../services/healthService';
import { HealthCheckResponse } from '../../types';
import { Server, CheckCircle2, AlertCircle } from 'lucide-react';

export const Navbar: React.FC = () => {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchHealth = async () => {
      try {
        setIsChecking(true);
        const data = await healthService.getHealth();
        if (isMounted) setHealth(data);
      } catch {
        if (isMounted) setHealth(null);
      } finally {
        if (isMounted) setIsChecking(false);
      }
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <header className="h-16 bg-[#0B0F19]/80 backdrop-blur-md border-b border-slate-800/80 px-8 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono uppercase tracking-widest text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded">
          ETL Orchestrator
        </span>
        <span className="text-xs text-slate-400 hidden md:inline">
          Universal Data Ingestion & Transformation Engine
        </span>
      </div>

      <div className="flex items-center gap-4">
        {/* Backend Connectivity Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
          <Server className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400">Backend:</span>
          {health ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-amber-400">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
              {isChecking ? 'Checking...' : 'Awaiting Service'}
            </span>
          )}
        </div>

        {/* Environment Badge */}
        <span className="text-[11px] font-mono uppercase text-indigo-400 bg-indigo-950/60 border border-indigo-800/60 px-2.5 py-1 rounded-full">
          Dev Mode
        </span>
      </div>
    </header>
  );
};
