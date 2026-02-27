import type { JSX } from 'preact';

export interface LoadingProps extends JSX.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg';
  text?: string;
  fullScreen?: boolean;
}

export const Loading = ({
  size = 'md',
  text,
  fullScreen = false,
  className = '',
  ...props
}: LoadingProps) => {
  const sizes = {
    sm: 'h-4 w-4 border-2',
    md: 'h-8 w-8 border-3',
    lg: 'h-12 w-12 border-4',
  };

  const spinner = (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`} {...props}>
      <div
        className={`animate-spin rounded-full border-gray-200 border-t-blue-500 ${sizes[size]}`}
      />
      {text && <p className="text-sm text-gray-500">{text}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm animate-fade-in">
        {spinner}
      </div>
    );
  }

  return spinner;
};
