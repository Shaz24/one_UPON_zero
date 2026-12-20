import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-dvh flex items-center justify-center p-6 observatory-backdrop text-[var(--ink-primary)]">
        <div className="max-w-md w-full rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] p-6 text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-[20px] font-semibold text-[var(--ink-primary)]">
              Something went wrong
            </h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white keep-white text-[13px] font-semibold hover:brightness-110 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.assign('/discover')}
              className="px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-primary)] text-[13px] font-medium hover:border-[var(--border-strong)] transition-colors"
            >
              Go home
            </button>
          </div>
        </div>
      </main>
    );
  }
}
