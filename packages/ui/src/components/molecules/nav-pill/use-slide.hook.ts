import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';
import { useWindowZoom } from '#ui/lib/layout/window-zoom';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import {
  type Axis,
  axisOf,
  type Drag,
  measureStart,
  type SlideAt,
  slideResponder,
  type SlideSteps,
  slideTarget,
} from './nav-pill-axis';
import type { LensOwner } from './use-lens-owner.hook';
import { type Preview, usePreview } from './use-preview.hook';

const SETTLE_MS = 64;

interface Slide {
  axis: Axis;
  owner: LensOwner | null;
  onPreview: ((label: string | null) => void) | undefined;
}

function useSettle(done: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = useStableCallback(() => clearTimeout(timer.current));
  const settle = useStableCallback(() => {
    timer.current = setTimeout(done, SETTLE_MS);
  });
  useEffect(() => hold, [hold]);
  return { hold, settle };
}

function useAim(axis: Axis) {
  const capsule = useRef<View>(null);
  const origin = useRef<number | null>(null);
  const zoom = useWindowZoom();
  const land = () => {
    origin.current = null;
    measureStart(capsule.current, axis, (start) => {
      origin.current = start;
    });
  };
  const hit = (targets: SlideAt['targets'], drag: Drag) =>
    slideTarget({ targets, drag, origin: origin.current, zoom, axis });
  return { capsule, land, hit };
}

interface Steps {
  aim: Pick<ReturnType<typeof useAim>, 'land' | 'hit'>;
  finger: Preview;
  owner: LensOwner | null;
}

function useSteps({ aim, finger, owner }: Readonly<Steps>): SlideSteps {
  const { targets, under, show, preview } = finger;
  const ownerId = owner?.id ?? null;
  const cancel = useStableCallback(() => preview(null));
  const { hold, settle } = useSettle(cancel);
  const grab = useStableCallback(() => {
    hold();
    show(ownerId);
    aim.land();
  });
  const drag = useStableCallback((at: Drag) => {
    const hit = aim.hit(targets.current, at);
    if (hit && hit !== under.current) {
      preview(hit);
    }
  });
  const drop = useStableCallback(() => {
    const rested = under.current;
    if (rested === null || rested === ownerId) {
      cancel();
      return;
    }
    targets.current.get(rested)?.select();
    // The preview holds while the host navigates so the lens never dips back
    // toward the old owner; the timer is the safety net for a host that
    // declines the switch. Effects flush before timers, so a claim that was
    // coming has already landed by the time this fires.
    settle();
  });
  return { grab, drag, drop, cancel };
}

/** A finger sliding along the capsule: the item it is over, the box the lens
 *  takes there, and the register of the items it can land on. */
export function useSlide({ axis, owner, onPreview }: Readonly<Slide>) {
  const { capsule, land, hit } = useAim(axis);
  const finger = usePreview(onPreview);
  const { hover, enrol, withdraw } = finger;
  const steps = useSteps({ aim: { land, hit }, finger, owner });
  const [pans] = useState(() => ({
    horizontal: slideResponder(axisOf('horizontal'), steps),
    vertical: slideResponder(axisOf('vertical'), steps),
  }));
  return {
    capsule,
    pan: pans[axis.name],
    over: hover?.id ?? null,
    rect: hover?.rect ?? owner?.rect ?? null,
    enrol,
    withdraw,
  };
}
