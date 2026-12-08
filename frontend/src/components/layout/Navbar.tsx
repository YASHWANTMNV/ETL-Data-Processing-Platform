import React, { useEffect, useState } from 'react';
import { healthService } from '../../services/healthService';
import { HealthCheckResponse } from '../../types';
import { Server, CheckCircle2, AlertCircle, Database } from 'lucide-react';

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

  const dbConnected = Boolean(health?.database?.connected);

  return (
    <header className="h-16 bg-[#F3F4E4]/95 backdrop-blur-md border-b border-[#AEB693] px-8 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono uppercase tracking-widest text-white bg-[#789575] border border-[#5E7A5B] px-2.5 py-1 rounded font-semibold">
          ETL Orchestrator
        </span>
        <span className="text-xs text-[#475745] font-medium hidden md:inline">
          Local Dataset Ingestion, Cleaning &amp; Quality Audit Engine
        </span>
      </div>

      <div className="flex items-center gap-3">
        {/* MySQL Database Connectivity Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693] text-xs">
          <Database className="w-3.5 h-3.5 text-[#547054]" />
          <span className="text-[#475745]">MySQL:</span>
          {!health ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#475745]">
              {isChecking ? 'Checking...' : 'Offline'}
            </span>
          ) : dbConnected ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[#283B26]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#547054]" />
              Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-[#7A2922]">
              <AlertCircle className="w-3.5 h-3.5 text-[#A8382F]" />
              Disconnected
            </span>
          )}
        </div>

        {/* Backend Connectivity Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#E5E8CE] border border-[#AEB693] text-xs">
          <Server className="w-3.5 h-3.5 text-[#547054]" />
          <span className="text-[#475745]">API:</span>
          {health ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[#283B26]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#547054]" />
              Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-[#664A15]">
              <AlertCircle className="w-3.5 h-3.5 text-[#9E7823]" />
              {isChecking ? 'Checking...' : 'Awaiting Service'}
            </span>
          )}
        </div>

        {/* Environment Badge */}
        <span className="text-[11px] font-mono uppercase text-white bg-[#547054] border border-[#435B43] px-2.5 py-1 rounded-full hidden sm:inline-block font-medium">
          {health?.environment || 'Dev Mode'}
        </span>
      </div>
    </header>
  );
};
