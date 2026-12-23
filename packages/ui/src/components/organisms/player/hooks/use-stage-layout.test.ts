// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WEB_FLAGS } from '../types';
import { useStageLayout } from './use-stage-layout.hook';

const box = (width: number, height: number) => ({ nativeEvent: { layout: { width, height } } });

const stage = () => renderHook(() => useStageLayout({ flags: WEB_FLAGS, hasNext: true })).result;

describe('useStageLayout', () => {
  it('fits the row and the panel to the stage it is told about, to the pixel', () => {
    const result = stage();

    act(() => result.current.onStageLayout(box(420.4, 799.6)));

    expect(result.current.stageSize).toEqual({ width: 420, height: 800 });
    expect(result.current.metrics.overflow).toContain('pip');
    expect(result.current.panel).toEqual({ width: 420, covers: true });
  });

  it('holds every control on a wide stage, the next title among them', () => {
    const result = stage();

    act(() => result.current.onStageLayout(box(1920, 1080)));

    expect(result.current.metrics).toMatchObject({ scale: 1, overflow: [] });
    expect(result.current.metrics.controls).toContain('next');
  });

  it('keeps the size it had for a stage laid out at nothing, or at the same size', () => {
    const result = stage();
    act(() => result.current.onStageLayout(box(800, 600)));
    const before = result.current.stageSize;

    act(() => result.current.onStageLayout(box(0, 600)));
    act(() => result.current.onStageLayout(box(800.2, 600)));

    expect(result.current.stageSize).toBe(before);
  });

  it('takes any size there is, down to a pixel', () => {
    const result = stage();

    act(() => result.current.onStageLayout(box(1, 1)));
    act(() => result.current.onTransportLayout(box(1, 1)));

    expect(result.current.stageSize).toEqual({ width: 1, height: 1 });
    expect(result.current.transportHeight).toBe(1);
  });

  it('takes a height that moved alone', () => {
    const result = stage();
    act(() => result.current.onStageLayout(box(800, 600)));

    act(() => result.current.onStageLayout(box(800, 500)));

    expect(result.current.stageSize).toEqual({ width: 800, height: 500 });
  });

  it('keeps the last height the transport measured', () => {
    const result = stage();
    const before = result.current.transportHeight;
    act(() => result.current.onTransportLayout(box(700, 131.6)));

    act(() => result.current.onTransportLayout(box(700, 0)));

    expect(before).toBe(0);
    expect(result.current.transportHeight).toBe(132);
  });
});
