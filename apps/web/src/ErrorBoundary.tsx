import { Component, type ReactNode } from 'react';

/** Shows a readable message instead of a blank page if a view crashes. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-lg space-y-3 rounded-2xl border border-line bg-white p-6 text-center">
        <b className="text-lg">Something went wrong</b>
        <p className="text-sm text-mut">{this.state.error.message}</p>
        <button className="rounded-xl bg-grab px-4 py-2 font-semibold text-white" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
