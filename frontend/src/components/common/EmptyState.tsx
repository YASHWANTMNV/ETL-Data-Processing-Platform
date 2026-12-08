import React from 'react';
import { Database, Plus } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-[#789575]/60 rounded-xl bg-[#E5E8CE]/60">
      <div className="w-12 h-12 mb-4 rounded-xl bg-[#789575] border border-[#547054] flex items-center justify-center text-white">
        {icon || <Database className="w-6 h-6 text-white" />}
      </div>
      <h3 className="text-base font-semibold text-[#1D241C]">{title}</h3>
      <p className="max-w-md mt-1 text-sm text-[#475745]">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
};
