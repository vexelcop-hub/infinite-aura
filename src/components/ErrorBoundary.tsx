import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Route-level error boundary — a crash in one page never kills the store. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log to console only — never ship error details to a third party.
    console.error('[INFINITE AURA] Render error:', error.message, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="wrap section">
          <div className="empty-state">
            <p className="eyebrow">Signal lost</p>
            <h1 className="display">The aura flickered.</h1>
            <p className="lede" style={{ textAlign: 'center' }}>
              Something went wrong while rendering this page. Your cart is safe — it lives in your
              browser, not on this screen.
            </p>
            <div className="row mt-2">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => this.setState({ hasError: false })}
              >
                Try again
              </button>
              <Link to="/" className="btn btn-primary">
                Return home
              </Link>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
