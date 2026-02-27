import type { ComponentChildren, JSX } from 'preact';

export interface Tab {
  id: string;
  label: string;
  icon?: ComponentChildren;
  disabled?: boolean;
}

export interface TabsProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  tabs: Tab[];
  activeId: string;
  onChange: (id: string) => void;
  variant?: 'line' | 'pills';
  fullWidth?: boolean;
}

export const Tabs = ({
  tabs,
  activeId,
  onChange,
  variant = 'line',
  fullWidth = false,
  className = '',
  ...props
}: TabsProps) => {
  return (
    <div className={className} {...props}>
      <div className={variant === 'line' ? 'border-b border-gray-200' : ''}>
        <nav
          className={`flex ${variant === 'pills' ? 'space-x-2' : '-mb-px space-x-8'} ${
            fullWidth ? 'w-full' : ''
          }`}
          aria-label="Tabs"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeId;
            
            let tabClasses = '';
            if (variant === 'line') {
              tabClasses = `
                whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium
                ${
                  isActive
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }
                ${tab.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
                ${fullWidth ? 'flex-1 text-center' : ''}
              `;
            } else {
              tabClasses = `
                whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium
                ${
                  isActive
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-500 hover:text-gray-700'
                }
                ${tab.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
                ${fullWidth ? 'flex-1 text-center' : ''}
              `;
            }

            return (
              <button
                key={tab.id}
                onClick={() => !tab.disabled && onChange(tab.id)}
                className={tabClasses}
                aria-current={isActive ? 'page' : undefined}
                disabled={tab.disabled}
              >
                <div className={`flex items-center justify-center gap-2 ${fullWidth ? 'w-full' : ''}`}>
                  {tab.icon && <span className="h-5 w-5">{tab.icon}</span>}
                  {tab.label}
                </div>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
