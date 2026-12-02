interface LoadingSpinnerProps {
  label: string;
  compact?: boolean;
}

export function LoadingSpinner({
  label,
  compact = false,
}: LoadingSpinnerProps) {
  return (
    <div
      className={`loading-state${compact ? ' loading-state--compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
