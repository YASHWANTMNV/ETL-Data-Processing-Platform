import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center font-medium transition-all duration-150 rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#E5E8CE] disabled:opacity-50 disabled:cursor-not-allowed';

  const sizeClasses = {
    sm: 'text-xs px-2.5 py-1.5 gap-1.5',
    md: 'text-sm px-4 py-2 gap-2',
    lg: 'text-base px-5 py-2.5 gap-2.5',
  };

  const variantClasses = {
    primary:
      'bg-[#789575] hover:bg-[#5E7A5B] text-white border border-[#5E7A5B] shadow-sm font-semibold focus:ring-[#789575]',
    secondary:
      'bg-[#547054] hover:bg-[#435B43] text-[#F3F4E4] border border-[#435B43] shadow-sm focus:ring-[#789575]',
    outline:
      'bg-[#F3F4E4] hover:bg-[#D5DAB8] text-[#1D241C] border border-[#789575] focus:ring-[#789575]',
    danger:
      'bg-[#9B3B33] hover:bg-[#7D2C26] text-white border border-[#7D2C26] focus:ring-[#9B3B33]',
    ghost:
      'bg-transparent hover:bg-[#D5DAB8] text-[#314431] hover:text-[#1D241C] focus:ring-[#789575]',
  };

  return (
    <button
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-current" />
      ) : (
        icon && <span className="flex-shrink-0">{icon}</span>
      )}
      <span>{children}</span>
    </button>
  );
};
