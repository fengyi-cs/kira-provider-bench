import { forwardRef } from 'preact/compat';
import type { JSX } from 'preact';

export interface CheckboxProps extends Omit<JSX.HTMLAttributes<HTMLInputElement>, 'type' | 'checked'> {
  label?: string;
  error?: string;
  checked?: boolean;
  disabled?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className = '', label, error, id, ...props }, ref) => {
    const inputId = id || `checkbox-${Math.random().toString(36).substr(2, 9)}`;

    return (
      <div className={`flex items-start ${className}`}>
        <div className="flex h-5 items-center">
          <input
            id={inputId}
            ref={ref}
            type="checkbox"
            className={`h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 ${
              error ? 'border-red-500' : ''
            }`}
            {...props}
          />
        </div>
        {label && (
          <div className="ml-3 text-sm">
            <label htmlFor={inputId} className="font-medium text-gray-700">
              {label}
            </label>
            {error && <p className="text-red-500">{error}</p>}
          </div>
        )}
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';
