import { Button, EmptyState } from '@kromatv/ui/kit';
import { Component, type ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';

interface Thrown {
  error: unknown;
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  thrown: Thrown | null;
}

function causeOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function Failure({ error, retry }: Readonly<Thrown & { retry: () => void }>) {
  const t = useT();
  return (
    <EmptyState.Root icon="alert-triangle">
      <EmptyState.Title>{t('crash.title')}</EmptyState.Title>
      <EmptyState.Hint>{t('crash.body')}</EmptyState.Hint>
      <EmptyState.Detail>{causeOf(error)}</EmptyState.Detail>
      <EmptyState.Actions>
        <Button variant="glass" icon="refresh" label={t('error.retry')} onPress={retry} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { thrown: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { thrown: { error } };
  }

  private readonly retry = (): void => {
    this.setState({ thrown: null });
  };

  render(): ReactNode {
    const { thrown } = this.state;
    return thrown ? <Failure error={thrown.error} retry={this.retry} /> : this.props.children;
  }
}

/** A console page, or in its place, should it throw while drawing, what went
 *  wrong and a way to draw it again: one broken page never closes the app. */
export function ConsoleFailure({ children }: Readonly<{ children: ReactNode }>) {
  return <Boundary>{children}</Boundary>;
}
