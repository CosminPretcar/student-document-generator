interface ProgressStepsProps {
  currentStep: 1 | 2 | 3;
  completeAll?: boolean;
}

const STEPS = [
  'Student information',
  'Review document',
  'Sign and download',
] as const;

export function ProgressSteps({
  currentStep,
  completeAll = false,
}: ProgressStepsProps) {
  return (
    <ol className="progress-steps" aria-label="Document creation progress">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const isComplete = completeAll || step < currentStep;
        const isCurrent = !completeAll && step === currentStep;
        return (
          <li
            className={[
              'progress-step',
              isComplete ? 'progress-step--complete' : '',
              isCurrent ? 'progress-step--current' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            key={label}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className="progress-step__number" aria-hidden="true">
              {isComplete ? '✓' : step}
            </span>
            <span className="progress-step__label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
