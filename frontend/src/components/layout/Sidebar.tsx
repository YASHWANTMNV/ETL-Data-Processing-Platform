import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  Database,
  Sliders,
  PlayCircle,
  FileText,
  Workflow,
  BarChart3,
  ShieldCheck,
  Award,
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/upload', label: 'Upload Dataset', icon: UploadCloud },
  { path: '/datasets', label: 'Dataset Registry', icon: Database },
  { path: '/pipelines', label: 'Pipeline Registry', icon: Sliders },
  { path: '/processing', label: 'ETL Engine', icon: PlayCircle },
  { path: '/profiling', label: 'Data Profiling', icon: BarChart3 },
  { path: '/quality-rules', label: 'Quality Rules', icon: ShieldCheck },
  { path: '/quality-dashboard', label: 'Quality Dashboard', icon: Award },
  { path: '/reports', label: 'Quality & Audit Reports', icon: FileText },
];

export const Sidebar: React.FC = () => {
  return (
    <aside className="w-64 flex-shrink-0 flex flex-col bg-[#789575] border-r border-[#5E7A5B] min-h-screen">
      {/* Brand Header */}
      <div className="h-16 flex items-center gap-3 px-6 border-b border-[#5E7A5B]">
        <div className="w-8 h-8 rounded-lg bg-[#E5E8CE] border border-[#5E7A5B] flex items-center justify-center text-[#1D241C] shadow-sm">
          <Workflow className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-white tracking-tight leading-tight">
            ETL Data Platform
          </h1>
          <p className="text-[10px] text-[#E5E8CE] font-mono tracking-wider font-semibold">
            FOUNDATION v1.0
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#E5E8CE] text-[#1D241C] border border-[#5E7A5B] font-semibold shadow-sm'
                    : 'text-white/95 hover:text-white hover:bg-[#627E5F]'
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
      <div className="p-4 mx-3 mb-4 rounded-xl bg-[#627E5F] border border-[#526C4F] shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold text-white">Stack Status</span>
          <span className="inline-block w-2 h-2 rounded-full bg-[#E5E8CE] animate-pulse" />
        </div>
        <p className="text-[10px] text-[#E5E8CE] leading-relaxed font-mono">
          MySQL 8.0 &bull; Local Storage &bull; FastAPI &bull; Power BI
        </p>
      </div>
    </aside>
  );
};
