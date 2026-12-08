import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import { ToastContainer } from '../common/Toast';
import { useToast } from '../../hooks/useToast';

export const ToastContext = React.createContext<ReturnType<typeof useToast> | null>(null);

export const AppLayout: React.FC = () => {
  const toastState = useToast();

  return (
    <ToastContext.Provider value={toastState}>
      <div className="flex min-h-screen bg-[#E5E8CE] text-[#1D241C]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar />
          <main className="flex-1 p-8 max-w-7xl w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
      <ToastContainer toasts={toastState.toasts} onDismiss={toastState.dismissToast} />
    </ToastContext.Provider>
  );
};
