interface LoadingSpinnerProps {
  label?: string
  className?: string
}

/** Indeterminate spinner using the native <progress> element for accessible busy state. */
export function LoadingSpinner({
  label = 'Loading',
  className = '',
}: LoadingSpinnerProps) {
  return (
    <progress
      aria-label={label}
      className={`loading-spinner ${className}`}
    />
  )
}
