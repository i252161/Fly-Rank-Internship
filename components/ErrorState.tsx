interface Props {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: Props) {
  return (
    <div className="card error" role="alert">
      <h2 className="error__title">Couldn&apos;t check this load</h2>
      <p>{message}</p>
      <p className="muted">Your pasted text is still in the box above, so nothing is lost.</p>
      {onRetry && (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
