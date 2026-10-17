import React from 'react';
import { getStatusTheme } from '../../utils/formatters';

interface BadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({ status, label, size = 'md' }) => {
  const theme = getStatusTheme(status);
  const displayLabel = label || status.replace('_', ' ').toUpperCase();

  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${theme.bg} ${theme.text} ${theme.border} ${sizeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${theme.dot}`} />
      <span className="capitalize">{displayLabel.toLowerCase()}</span>
    </span>
  );
};
