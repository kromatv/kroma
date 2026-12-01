import { KromaApiError } from '@kromatv/client';
import { Denied, ModuleFailed, ModuleLoading, ModuleScope } from '@kromatv/module-sdk';
import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, type ReactNode, Suspense } from 'react';

interface BoundaryProps {
  onRetry: () => void;
  children: ReactNode;
}

interface BoundaryState {
  failure: { error: unknown } | null;
}

class PageBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { failure: { error } };
  }

  private readonly retry = (): void => {
    this.props.onRetry();
    this.setState({ failure: null });
  };

  render(): ReactNode {
    const { failure } = this.state;
    if (!failure) {
      return this.props.children;
    }
    if (failure.error instanceof KromaApiError && failure.error.status === 403) {
      return <Denied />;
    }
    return <ModuleFailed error={failure.error} retry={this.retry} />;
  }
}

/** What the host renders a module's page in: the module's scope, its loading
 *  state while the page's code or data is on its way, and its failure, or the
 *  access-denied panel when a route answered `403`, should either fail. */
export function ModulePageFrame({
  moduleId,
  children,
}: Readonly<{ moduleId: string; children: ReactNode }>) {
  const { reset } = useQueryErrorResetBoundary();
  return (
    <PageBoundary onRetry={reset}>
      <Suspense fallback={<ModuleLoading />}>
        <ModuleScope id={moduleId}>{children}</ModuleScope>
      </Suspense>
    </PageBoundary>
  );
}
