import type { ComponentChildren, JSX } from 'preact';

export interface CardProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ComponentChildren;
  footer?: ComponentChildren;
  children: ComponentChildren;
  noPadding?: boolean;
}
export const Card = ({
  title,
  footer,
  children,
  className = '',
  noPadding = false,
  ...props
}: CardProps) => {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200/90 bg-white shadow-sm ${className}`}
      {...props}
    >
      {title && (
        <div className="border-b border-gray-200 bg-gray-50/60 px-6 py-4">
          {typeof title === 'string' ? (
            <h3 className="text-lg font-medium text-gray-900">{title}</h3>
          ) : (
            title
          )}
        </div>
      )}
      
      <div className={noPadding ? '' : 'p-6'}>{children}</div>
      
      {footer && (
        <div className="border-t border-gray-200 bg-gray-50/70 px-6 py-4">
          {footer}
        </div>
      )}
    </div>
  );
};
