import { Component, type ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { AlertSign } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

function Reload() {
  const t = useT();
  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-4">
      <div role="alert" className="alert-in flex w-full max-w-90 flex-col gap-4 rounded-card bg-surface p-6 text-center shadow-float">
        <AlertSign tone="error" />
        <div className="flex flex-col gap-2"><h1 className="type-h2">{t('Something went wrong')}</h1><p className="type-body text-text-2">{t('This page stopped. What you already sent is safe.')}</p></div>
        <div className="flex flex-col gap-2">
          <Button block onClick={() => location.reload()}>{t('Reload')}</Button>
          <Button block variant="secondary" onClick={() => location.assign('/' + location.pathname.split('/')[1])}>{t('Go to the start')}</Button>
        </div>
      </div>
    </div>
  );
}

export default class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Reload /> : this.props.children;
  }
}
