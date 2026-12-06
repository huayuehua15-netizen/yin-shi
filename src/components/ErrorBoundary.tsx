import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Cadence UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-paper px-6">
        <div className="w-full max-w-lg">
          <div className="flex items-center gap-2">
            <span className="w-6 h-px bg-slate-300" aria-hidden="true" />
            <span className="eyebrow text-slate-400">Recovery</span>
          </div>
          <h1 className="mt-4 font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-slate-950">
            Something went wrong / 页面出现异常
          </h1>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-500">
            The workspace hit an unexpected error. Reload to restore your call library.
            <br />
            工作区遇到意外错误，刷新页面即可恢复通话库。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center justify-center px-4 py-2 rounded-md bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            Reload / 刷新页面
          </button>
        </div>
      </div>
    );
  }
}
