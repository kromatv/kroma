import { Component, type ComponentType, type ReactNode } from 'react';
import type { TroubleProps } from '#mobile/components/trouble.component';
import { useT } from '#mobile/lib/i18n';
import { messageOf } from '#mobile/lib/message-of';

interface FailureProps {
  error: unknown;
  retry: () => void;
  /** What says it: `Trouble` in a page that scrolls, `TroublePage` for a whole one. */
  as: ComponentType<TroubleProps>;
}

interface FailureBoundaryProps extends Pick<FailureProps, 'as'> {
  children: ReactNode;
}

interface FailureBoundaryState {
  thrown: Pick<FailureProps, 'error'> | null;
}

/** What went wrong with something that threw while it was drawn, and a way to draw it again. */
export function Failure({ error, retry, as: Said }: Readonly<FailureProps>) {
  const t = useT();
  return (
    <Said
      kromie="broken"
      title={t('crash.title')}
      hint={t('crash.body')}
      detail={messageOf(error)}
      onRetry={retry}
    />
  );
}

/** Its children, or in their place, should one throw while it is drawn, its `Failure`: a page that
 *  breaks never closes the app. */
export class FailureBoundary extends Component<
  Readonly<FailureBoundaryProps>,
  FailureBoundaryState
> {
  state: FailureBoundaryState = { thrown: null };

  static getDerivedStateFromError(error: unknown): FailureBoundaryState {
    return { thrown: { error } };
  }

  private readonly retry = (): void => {
    this.setState({ thrown: null });
  };

  render(): ReactNode {
    const { thrown } = this.state;
    return thrown ? (
      <Failure error={thrown.error} retry={this.retry} as={this.props.as} />
    ) : (
      this.props.children
    );
  }
}
