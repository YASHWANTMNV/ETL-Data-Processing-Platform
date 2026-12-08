import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, X, Info } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none">
      {toasts.map((toast) => {
        const icons = {
          success: <CheckCircle2 className="w-5 h-5 text-[#547054]" />,
          error: <AlertCircle className="w-5 h-5 text-[#9B3B33]" />,
          warning: <AlertTriangle className="w-5 h-5 text-[#8A6218]" />,
          info: <Info className="w-5 h-5 text-[#789575]" />,
        };

        const borderColors = {
          success: 'border-[#789575] bg-[#F3F4E4]',
          error: 'border-[#C9857D] bg-[#F5E7E4]',
          warning: 'border-[#C4AC6E] bg-[#F3ECD6]',
          info: 'border-[#789575] bg-[#F3F4E4]',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg ${borderColors[toast.type]} transition-all animate-in slide-in-from-bottom-2`}
          >
            <div className="flex-shrink-0 mt-0.5">{icons[toast.type]}</div>
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-semibold text-[#1D241C]">{toast.title}</h4>
              {toast.message && (
                <p className="text-xs text-[#475745] mt-0.5 line-clamp-3">{toast.message}</p>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="text-[#475745] hover:text-[#1D241C] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
