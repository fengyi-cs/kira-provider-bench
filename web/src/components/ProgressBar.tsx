import type { JSX } from 'preact';

export interface ProgressBarProps extends JSX.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  size?: 'sm' | 'md' | 'lg';
  color?: 'primary' | 'success' | 'warning' | 'danger';
}

export const ProgressBar = ({
  value,
  max = 100,
  label,
  showValue = false,
  size = 'md',
  color = 'primary',
  className = '',
  ...props
}: ProgressBarProps) => {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));

  const sizes = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  };

  const colors = {
    primary: 'bg-blue-600',
    success: 'bg-green-600',
    warning: 'bg-yellow-500',
    danger: 'bg-red-600',
  };

  return (
    <div className={`w-full ${className}`} {...props}>
      {(label || showValue) && (
        <div className="mb-1 flex justify-between text-sm font-medium">
          {label && <span className="text-gray-700">{label}</span>}
          {showValue && <span className="text-gray-500">{`${Math.round(percentage)}%`}</span>}
        </div>
      )}
      <div className={`w-full overflow-hidden rounded-full bg-gray-200 ${sizes[size]}`}>
        <div
          className={`rounded-full transition-all duration-300 ease-in-out ${sizes[size]} ${colors[color]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
