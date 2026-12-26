// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { QuestionnaireMember } from './questionnaire-context';
import { useFlags, useMembers } from './questionnaire-members.hook';

function member(name: string, over: Partial<QuestionnaireMember> = {}): QuestionnaireMember {
  return { name, required: false, disabled: false, ...over };
}

function placedInOrder(...names: string[]) {
  const view = renderHook(() => useMembers());
  act(() => {
    for (const name of names) {
      view.result.current.place(member(name));
    }
  });
  return view;
}

describe('the items a questionnaire holds', () => {
  it('lists the items in the order they mounted', () => {
    const { result } = placedInOrder('agent', 'model');

    expect(result.current.members.map((each) => each.name)).toEqual(['agent', 'model']);
  });

  it('keeps an item in its place when it turns required', () => {
    const { result } = placedInOrder('agent', 'model');

    act(() => result.current.place(member('agent', { required: true })));

    expect(result.current.members).toEqual([member('agent', { required: true }), member('model')]);
  });

  it('keeps an item in its place when it turns disabled', () => {
    const { result } = placedInOrder('agent', 'model');

    act(() => result.current.place(member('model', { disabled: true })));

    expect(result.current.members).toEqual([member('agent'), member('model', { disabled: true })]);
  });

  it('leaves the list as it was when an item places itself again unchanged', () => {
    const { result } = placedInOrder('agent', 'model');
    const before = result.current.members;

    act(() => result.current.place(member('agent')));

    expect(result.current.members).toBe(before);
  });

  it('drops an item that unmounts', () => {
    const { result } = placedInOrder('agent', 'model');

    act(() => result.current.drop('agent'));

    expect(result.current.members).toEqual([member('model')]);
  });
});

it('draws nothing again for an error raised twice, nor for one never raised', () => {
  const { result } = renderHook(() => useFlags());
  act(() => result.current.flag('agent'));
  const before = result.current.flags;

  act(() => result.current.flag('agent'));
  act(() => result.current.unflag('model'));

  expect(result.current.flags).toBe(before);
});
