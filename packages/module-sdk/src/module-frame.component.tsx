import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, type ReactNode, Suspense } from 'react';
import { ModuleScope } from './scope';

/** What a {@link ModuleFrame} hands its `failure` once the module has thrown. */
export interface ModuleFailure {
  error: unknown;
  retry: () => void;
}

interface BoundaryProps {
  failure: (failure: ModuleFailure) => ReactNode;
  onRetry: () => void;
  children: ReactNode;
}

interface BoundaryState {
  thrown: { error: unknown } | null;
}

class ModuleBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { thrown: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { thrown: { error } };
  }

  private readonly retry = (): void => {
    this.props.onRetry();
    this.setState({ thrown: null });
  };

  render(): ReactNode {
    const { thrown } = this.state;
    if (!thrown) {
      return this.props.children;
    }
    return this.props.failure({ error: thrown.error, retry: this.retry });
  }
}

/**
 * What the host renders anything of a module's in: the module's scope, what
 * shows while its code or data is on its way, and what shows in its place
 * should it throw. A module that fails or loads slowly does so alone, and a
 * retry asks its failed queries again.
 */
export function ModuleFrame({
  moduleId,
  loading,
  failure,
  children,
}: Readonly<{
  moduleId: string;
  loading: ReactNode;
  failure: (failure: ModuleFailure) => ReactNode;
  children: ReactNode;
}>) {
  const { reset } = useQueryErrorResetBoundary();
  return (
    <ModuleBoundary failure={failure} onRetry={reset}>
      <Suspense fallback={loading}>
        <ModuleScope id={moduleId}>{children}</ModuleScope>
      </Suspense>
    </ModuleBoundary>
  );
}
