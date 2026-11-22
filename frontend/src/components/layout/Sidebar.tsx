import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  Database,
  PlayCircle,
  ShieldCheck,
  Settings2,
  Workflow,
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/upload', label: 'Upload Dataset', icon: UploadCloud },
  { path: '/datasets', label: 'Dataset Registry', icon: Database },
  { path: '/runs', label: 'Pipeline Runs', icon: PlayCircle },
  { path: '/quality', label: 'Data Quality', icon: ShieldCheck },
  { path: '/integrations', label: 'Integrations', icon: Settings2 },
];

export const Sidebar: React.FC = () => {
  return (
    <aside className="w-64 flex-shrink-0 flex flex-col bg-slate-950 border-r border-slate-800/80 min-h-screen">
      {/* Brand Header */}
      <div className="h-16 flex items-center gap-3 px-6 border-b border-slate-800/80">
        <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
          <Workflow className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-slate-100 tracking-tight leading-tight">
            Data Platform
          </h1>
          <p className="text-[10px] text-slate-400 font-mono tracking-wider">
            FOUNDATION v0.1
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600/15 text-indigo-400 border border-indigo-500/30 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Engine Architecture Status */}
      <div className="p-4 mx-3 mb-4 rounded-xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-medium text-slate-300">Stack Status</span>
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          Supabase PostgreSQL &bull; Storage &bull; ETL Worker &bull; Power BI
        </p>
      </div>
    </aside>
  );
};
