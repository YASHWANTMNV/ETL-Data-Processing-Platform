import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  title,
  subtitle,
  action,
  padding = 'md',
}) => {
  const paddingClasses = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  return (
    <div
      className={`bg-[#F3F4E4] border border-[#AEB693] rounded-xl shadow-sm ${className}`}
    >
      {(title || subtitle || action) && (
        <div className="flex items-center justify-between px-6 py-4 bg-[#E5E8CE]/75 border-b border-[#AEB693] rounded-t-xl">
          <div>
            {title && (
              <h3 className="text-base font-semibold text-[#1D241C]">{title}</h3>
            )}
            {subtitle && (
              <p className="text-xs text-[#475745] mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className={paddingClasses[padding]}>{children}</div>
    </div>
  );
};
