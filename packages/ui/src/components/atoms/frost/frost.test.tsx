// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { KitProvider } from '#ui/configure';
import { ScopeCarrier } from '#ui/lib/overlay/scope-carrier.component';
import { contentRoot, declared } from '#ui/testing';
import { Frost } from './frost.component';

afterEach(cleanup);

function Surface({ enabled }: { enabled: boolean }) {
  return (
    <KitProvider config={{ frostEnabled: enabled }}>
      <Frost amount={12}>
        <Box radius="lg" />
      </Frost>
    </KitProvider>
  );
}
describe('root frost preferences', () => {
  it('reaches a surface already on screen through provider updates', () => {
    const root = render(<Surface enabled />);
    const node = contentRoot(root.container);
    if (!node) {
      throw new Error('expected a surface');
    }
    expect(declared(node, 'backdropFilter')).toContain('blur');
    root.rerender(<Surface enabled={false} />);
    expect(declared(node, 'backdropFilter')).toBeNull();
    root.rerender(<Surface enabled />);
    expect(declared(node, 'backdropFilter')).toContain('blur');
    root.unmount();
  });
  it('keeps different mounted roots independent', () => {
    const a = render(<Surface enabled={false} />);
    const b = render(<Surface enabled />);
    const first = contentRoot(a.container);
    const second = contentRoot(b.container);
    if (!(first && second)) {
      throw new Error('expected both surfaces');
    }
    expect(declared(first, 'backdropFilter')).toBeNull();
    expect(declared(second, 'backdropFilter')).toContain('blur');
    a.unmount();
    expect(declared(second, 'backdropFilter')).toContain('blur');
    b.unmount();
  });
});

describe('a frost on a control', () => {
  it('coats one whose child is a render function', () => {
    render(
      <Frost>
        <Focusable label="Open">{() => null}</Focusable>
      </Frost>,
    );

    expect(declared(screen.getByLabelText('Open'), 'backdropFilter')).toContain('blur');
  });
});

describe('a frost on a frost', () => {
  it('leaves the inner surface its plain fill', () => {
    render(
      <Frost>
        <Box testID="card">
          <Frost>
            <Box testID="control" />
          </Frost>
        </Box>
      </Frost>,
    );

    expect(declared(screen.getByTestId('card'), 'backdropFilter')).toContain('blur');
    expect(declared(screen.getByTestId('control'), 'backdropFilter')).toBeNull();
  });

  it('is worn again by what a surface opens over the page', () => {
    render(
      <Frost>
        <Box>
          <ScopeCarrier>
            <Frost>
              <Box testID="panel" />
            </Frost>
          </ScopeCarrier>
        </Box>
      </Frost>,
    );

    expect(declared(screen.getByTestId('panel'), 'backdropFilter')).toContain('blur');
  });

  it('is worn on a surface whose own frost is off', () => {
    render(
      <Frost on={false}>
        <Box>
          <Frost>
            <Box testID="control" />
          </Frost>
        </Box>
      </Frost>,
    );

    expect(declared(screen.getByTestId('control'), 'backdropFilter')).toContain('blur');
  });

  it('keeps what is inside it mounted while the frost is turned off', () => {
    const page = (
      <Frost>
        <Box>
          <Box testID="control" />
        </Box>
      </Frost>
    );
    const { rerender } = render(<KitProvider config={{ frostEnabled: true }}>{page}</KitProvider>);
    const control = screen.getByTestId('control');

    rerender(<KitProvider config={{ frostEnabled: false }}>{page}</KitProvider>);

    expect(screen.getByTestId('control')).toBe(control);
  });
});
