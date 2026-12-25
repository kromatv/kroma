import type { KromaClient } from '@kromatv/client';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { buildCrashReport } from '#tv/app/crash-report';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';

interface Props {
  client: KromaClient | null;
  platform: string;
  fallback: (retry: () => void) => ReactNode;
  resetKey?: unknown;
  children: ReactNode;
}

interface State {
  crashed: boolean;
  resetKey: unknown;
}

class OwnedCrashBoundary extends Component<Props & { reporting: () => boolean }, State> {
  state: State = { crashed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { crashed: false, resetKey: props.resetKey };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    if (!this.props.reporting()) {
      return;
    }
    const { client, platform } = this.props;
    if (!client) {
      return;
    }
    const report = buildCrashReport(error, info.componentStack, platform, Date.now());
    client.diagnostics.crash(report).catch(() => {});
  }

  private readonly retry = (): void => {
    this.setState({ crashed: false });
  };

  render(): ReactNode {
    return this.state.crashed ? this.props.fallback(this.retry) : this.props.children;
  }
}

export function CrashBoundary(props: Readonly<Props>) {
  const { crashReporting } = useDevicePreferences();
  return <OwnedCrashBoundary {...props} reporting={() => crashReporting.get() === 'on'} />;
}
