/** Consistent loading, empty and error states used by every page. */

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="state state-empty">
      <strong>{title}</strong>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

/**
 * Shows an ApiError (or any Error). A network error gets a hint about the server, since that
 * is by far the most common cause during local development.
 */
export function ErrorState({ error, onRetry }) {
  if (!error) return null;
  const offline = error.code === 'NETWORK_ERROR';
  return (
    <div className="state state-error" role="alert">
      <strong>{offline ? 'API unreachable' : 'Something went wrong'}</strong>
      <div>{error.message}</div>
      {error.code && !offline && <code className="muted">{error.code}</code>}
      {offline && <div className="muted">Start it with npm run dev, then retry.</div>}
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

/** Render loading/error/children for a TanStack Query result. */
export function QueryState({ query, children }) {
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return children(query.data);
}
