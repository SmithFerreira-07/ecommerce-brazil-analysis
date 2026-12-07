import { Button } from "@ui-sdk/react/button";

export function LoadingNote({ label }: { label: string }) {
  return (
    <p className="state-note" role="status">
      <span className="state-dot" aria-hidden="true" />
      {label}
    </p>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-note state-note-error" role="alert">
      <p className="state-head">Could not reach the API.</p>
      <p>
        Start the server with <code>bun dev</code> (or <code>bun start</code>) and try again. If it is already running,
        build the database with <code>bun run fetch</code>.
      </p>
      <p className="state-detail">{message}</p>
      {onRetry ? (
        <Button className="text-button" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyNote({ onClear }: { onClear: () => void }) {
  return (
    <div className="state-note" role="status">
      <p className="state-head">No orders match these filters.</p>
      <p>Try a wider date range or remove a filter.</p>
      <Button className="text-button" onClick={onClear}>
        Clear all filters
      </Button>
    </div>
  );
}
