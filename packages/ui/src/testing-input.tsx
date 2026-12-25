import {
  type RenderHookOptions,
  type RenderHookResult,
  type RenderOptions,
  type RenderResult,
  renderHook as renderReactHook,
  render as renderTree,
} from '@testing-library/react';
import { type ComponentType, createElement, type ReactNode } from 'react';
import { createInputGate, type InputGate, InputGateProvider } from './lib/input/input-gate';

export type InputTestHost = InputGate & {
  render: (ui: ReactNode, options?: RenderOptions) => RenderResult;
  renderHook: <Result, Props>(
    callback: (props: Props) => Result,
    options?: RenderHookOptions<Props>,
  ) => RenderHookResult<Result, Props>;
  inputGate: InputGate;
  Host: ComponentType<{ children: ReactNode }>;
};

interface InputTestHostOptions {
  wrapper?: ComponentType<{ children?: ReactNode }>;
  /** Ignores a press that comes right after a screen mounts, as an app does. */
  guarded?: true;
}

/** Binds test controls to the same gate the rendered controls read. Every press
 *  lands, unless the host is `guarded`. */
export function createInputTestHost(options?: InputTestHostOptions): InputTestHost {
  const gate = createInputGate();
  if (!options?.guarded) {
    gate.pressGuardActive = () => false;
  }
  function Host({ children }: { children: ReactNode }) {
    const content = createElement(InputGateProvider, { value: gate }, children);
    return options?.wrapper ? createElement(options.wrapper, null, content) : content;
  }
  function render(ui: ReactNode, renderOptions?: RenderOptions) {
    const Outer = renderOptions?.wrapper;
    function Wrapper({ children }: { children: ReactNode }) {
      return createElement(Host, null, Outer ? createElement(Outer, null, children) : children);
    }
    return renderTree(ui, { ...renderOptions, wrapper: Wrapper });
  }
  function renderHook<Result, Props>(
    callback: (props: Props) => Result,
    hookOptions?: RenderHookOptions<Props>,
  ) {
    const Outer = hookOptions?.wrapper;
    function Wrapper({ children }: { children: ReactNode }) {
      return createElement(Host, null, Outer ? createElement(Outer, null, children) : children);
    }
    return renderReactHook(callback, { ...hookOptions, wrapper: Wrapper });
  }
  return { ...gate, render, renderHook, inputGate: gate, Host };
}
