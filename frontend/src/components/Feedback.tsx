import type { PropsWithChildren } from 'react';

interface FeedbackProps extends PropsWithChildren {
  variant: 'error' | 'success' | 'info';
  className?: string;
}

export function Feedback({
  children,
  className = '',
  variant,
}: FeedbackProps) {
  return (
    <div
      className={`feedback feedback--${variant} ${className}`.trim()}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
    >
      <span className="feedback__icon" aria-hidden="true">
        {variant === 'error' ? '!' : variant === 'success' ? '✓' : 'i'}
      </span>
      <span>{children}</span>
    </div>
  );
}
