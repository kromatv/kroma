// @vitest-environment jsdom

import { Button } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsSection } from './settings-section.component';

afterEach(cleanup);

describe('SettingsSection', () => {
  it('names the section, then says what it is for under its content', () => {
    render(
      <SettingsSection title="Devices" hint="Sign out what you no longer use.">
        <Button>Living room</Button>
      </SettingsSection>,
    );

    const texts = document.body.textContent;

    expect(texts).toBe('DevicesLiving roomSign out what you no longer use.');
  });

  it('puts what acts on the whole section on the line of its title', () => {
    render(
      <SettingsSection title="Devices" actions={<Button>Sign out the others</Button>}>
        <Button>Living room</Button>
      </SettingsSection>,
    );

    const buttons = screen.getAllByRole('button').map((button) => button.textContent);

    expect(buttons).toEqual(['Sign out the others', 'Living room']);
  });
});
