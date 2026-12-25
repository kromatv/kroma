import { useT } from '@kromatv/module-sdk';
import { Box, ListRow, Section } from '@kromatv/ui/kit';
import { useRules } from './api.gen';
import { BinSection } from './bin-section.component';
import { KeptSection } from './kept-section.component';
import { RuleRow } from './rule-row.component';

/** The rule of each library, where what is removed waits, and what is always
 *  kept. */
export function RulesView() {
  const t = useT();
  const libraries = useRules();
  return (
    <Box gap={28}>
      <Section.Root>
        <Section.Header>
          <Section.Title>{t('cleanup.tab.rules')}</Section.Title>
        </Section.Header>
        <ListRow.Group>
          {libraries.map((library) => (
            <RuleRow key={library.id} library={library} />
          ))}
        </ListRow.Group>
        <Section.Footer>{t('cleanup.rulesNote')}</Section.Footer>
      </Section.Root>
      <BinSection />
      <KeptSection />
    </Box>
  );
}
