import { forwardRef } from 'preact/compat';
import type { JSX } from 'preact';

export interface RadioProps extends Omit<JSX.HTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  ({ className = '', label, error, id, ...props }, ref) => {
    const inputId = id || `radio-${Math.random().toString(36).substr(2, 9)}`;

    return (
      <div className={`flex items-center ${className}`}>
        <input
          id={inputId}
          ref={ref}
          type="radio"
          className={`h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 ${
            error ? 'border-red-500' : ''
          }`}
          {...props}
        />
        {label && (
          <label htmlFor={inputId} className="ml-3 block text-sm font-medium text-gray-700">
            {label}
          </label>
        )}
      </div>
    );
  }
);

Radio.displayName = 'Radio';
