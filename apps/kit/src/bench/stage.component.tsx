import { Component, Fragment, type ReactNode, useLayoutEffect } from 'react';
import type { Draw } from './run';

interface CatchProps {
  readonly onError: (error: unknown) => void;
  readonly children: ReactNode;
}

class Catch extends Component<CatchProps, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.broken ? null : this.props.children;
  }
}

function Copies({ draw }: Readonly<{ draw: Draw }>) {
  'use no memo';
  draw.begin();
  useLayoutEffect(() => draw.settle(), [draw]);
  return Array.from({ length: draw.copies }, (_, copy) => (
    <Fragment key={copy}>{draw.scene.render()}</Fragment>
  ));
}

/** Draws one measurement, in a tree of its own for each scene. */
export function Stage({ draw }: Readonly<{ draw: Draw | null }>) {
  return draw ? (
    <Catch key={draw.scene.id} onError={draw.fail}>
      <Copies draw={draw} />
    </Catch>
  ) : null;
}
