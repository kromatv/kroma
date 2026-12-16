// @vitest-environment jsdom

import type { RequestStatus } from '@kromatv/client/requests';
import { I18nProvider } from '@kromatv/ui';
import { declared } from '@kromatv/ui/testing';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestStatusChip } from '#admin/features/requests/request-status-chip.component';

afterEach(cleanup);

const LABELS: readonly [RequestStatus, string][] = [
  ['pending', 'Pending'],
  ['approved', 'Approved'],
  ['searching', 'Searching'],
  ['downloading', 'Downloading'],
  ['importing', 'Importing'],
  ['available', 'Available'],
  ['partially_available', 'Partial'],
  ['failed', 'Failed'],
  ['denied', 'Denied'],
];

function chip(props: ComponentProps<typeof RequestStatusChip>) {
  return render(
    <I18nProvider locale="en">
      <RequestStatusChip {...props} />
    </I18nProvider>,
  );
}

const animated = (container: HTMLElement) =>
  [...container.querySelectorAll('*')].filter((el) => declared(el, 'animation-name'));

describe('RequestStatusChip', () => {
  beforeEach(() => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });

  it.each(LABELS)('labels a %s request %s', (status, label) => {
    chip({ status });

    expect(screen.getByText(label)).toBeTruthy();
  });

  it('draws how far a download has come as a ring beside its share', () => {
    chip({ status: 'downloading', progress: 0.42 });

    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');
    expect(screen.getByText('Downloading')).toBeTruthy();
    expect(screen.getByText('42%')).toBeTruthy();
  });

  it('says the share in place of the label over artwork', () => {
    chip({ status: 'downloading', progress: 0.42, variant: 'card' });

    expect(screen.getByText('42%')).toBeTruthy();
    expect(screen.queryByText('Downloading')).toBeNull();
  });

  it('keeps the dot for a download whose share is not known yet', () => {
    chip({ status: 'downloading', progress: null, variant: 'hero' });

    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('breathes while work is under way', async () => {
    const { container } = chip({ status: 'searching' });

    await waitFor(() => expect(animated(container)).toHaveLength(1));
  });

  it('holds still once the request has settled', () => {
    const { container } = chip({ status: 'available' });

    expect(animated(container)).toEqual([]);
  });

  it('holds still when the reader asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    const { container } = chip({ status: 'searching' });

    await waitFor(() => expect(animated(container)).toEqual([]));
  });
});
