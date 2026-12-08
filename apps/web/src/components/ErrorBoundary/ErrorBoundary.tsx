import { Component, type ReactNode } from 'react';
import { StatusMessage } from '../StatusMessage/StatusMessage';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Injected for tests. */
  onReload?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Last line of defence for rendering bugs: shows a recovery message instead of a blank page.
 * React reports the error itself (to the console by default; wire `onCaughtError` on the
 * root to a monitoring service in production). Error boundaries must be class components.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override render() {
    if (!this.state.hasError) return this.props.children;
    const reload = this.props.onReload ?? (() => window.location.reload());
    return (
      <StatusMessage
        tone="error"
        title="Something went wrong"
        action={{ label: 'Reload the page', onClick: reload }}
      >
        Sorry, this page hit an unexpected problem.
      </StatusMessage>
    );
  }
}
