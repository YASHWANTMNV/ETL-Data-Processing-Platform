import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingSpinnerProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  message = 'Loading...',
  size = 'md',
}) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-[#475745]">
      <Loader2 className={`${sizeClasses[size]} animate-spin text-[#789575]`} />
      {message && <p className="text-xs font-medium tracking-wide uppercase text-[#314431]">{message}</p>}
    </div>
  );
};
