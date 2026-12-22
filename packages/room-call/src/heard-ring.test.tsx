// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall } from '@kromatv/core/test';
import { onScreen } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HeardRing } from './heard-ring.component';

const ANA = UserId.parse('u-ana');
const MAX = UserId.parse('u-max');

function Ringed({ call }: Readonly<{ call: FakeCall }>) {
  return (
    <RoomCallContext value={call}>
      <HeardRing userId={ANA}>
        <p>Ana</p>
      </HeardRing>
    </RoomCallContext>
  );
}

const drawn = () => screen.getByText('Ana').parentElement?.childElementCount;

describe('HeardRing', () => {
  it('rings a face only while its person is heard', () => {
    const call = new FakeCall();
    render(onScreen(<Ringed call={call} />));
    const quiet = drawn();

    call.hear(ANA);
    const heard = drawn();
    call.hear(MAX);

    expect([quiet, heard, drawn()]).toEqual([1, 2, 1]);
  });
});
