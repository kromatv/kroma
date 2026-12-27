import type { DeclaredPurpose, Rule, RulesUpdate } from '@kromatv/client/network';
import type { MessageKey } from '@kromatv/i18n';
import { CORE_CALLER } from '#admin/shared/network/network-callers.hook';
import { distinctSorted } from '#admin/shared/network/network-flows';
import { DEFAULT_NETWORK } from '#admin/shared/network/network-rules';

export type RulePreset = 'downloadsVpn' | 'everythingVpn' | 'bareMinimum';

export interface PresetWords {
  preset: RulePreset;
  labelKey: MessageKey;
  hintKey: MessageKey;
}

export const RULE_PRESETS: readonly PresetWords[] = [
  {
    preset: 'downloadsVpn',
    labelKey: 'network.presetDownloads',
    hintKey: 'network.presetDownloadsHint',
  },
  {
    preset: 'everythingVpn',
    labelKey: 'network.presetEverything',
    hintKey: 'network.presetEverythingHint',
  },
  {
    preset: 'bareMinimum',
    labelKey: 'network.presetMinimum',
    hintKey: 'network.presetMinimumHint',
  },
];

type Matcher = Omit<Rule, 'id' | 'note'>;

function numbered(matchers: readonly Matcher[]): Rule[] {
  return matchers.map((matcher, index) => ({ id: `r-${index + 1}`, note: null, ...matcher }));
}

function moduleCallers(purposes: readonly DeclaredPurpose[]): string[] {
  return distinctSorted(
    purposes.map((declared) => declared.caller).filter((caller) => caller !== CORE_CALLER),
  );
}

const throughVpn = (caller: string | null): Matcher => ({
  caller,
  purpose: null,
  host: null,
  action: DEFAULT_NETWORK,
});

const RULES_OF: Record<RulePreset, (purposes: readonly DeclaredPurpose[]) => RulesUpdate> = {
  downloadsVpn: (purposes) => ({
    defaultAction: 'allow',
    rules: numbered(moduleCallers(purposes).map((caller) => throughVpn(caller))),
  }),
  everythingVpn: () => ({ defaultAction: 'allow', rules: numbered([throughVpn(null)]) }),
  bareMinimum: (purposes) => ({
    defaultAction: 'block',
    rules: numbered(
      purposes
        .filter((declared) => declared.caller === CORE_CALLER)
        .map(({ caller, purpose }) => ({ caller, purpose, host: null, action: 'direct' })),
    ),
  }),
};

/** The whole list a preset stands for, built from the purposes the server
 * declared. `core` is the server itself; every other caller is a module. */
export function presetRules(preset: RulePreset, purposes: readonly DeclaredPurpose[]): RulesUpdate {
  return RULES_OF[preset](purposes);
}
