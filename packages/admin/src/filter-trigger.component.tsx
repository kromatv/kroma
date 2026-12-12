import { Select, styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';

/** The trigger of a filter's select, for a wrapping row of filters. On a phone
 *  it takes the small shell and widens to fill its line, so the row reads as
 *  even lines rather than one select per line, each at its own width. */
export function FilterTrigger() {
  const s = useStyles(sDefinition);
  if (useBreakpoint() !== 'base') {
    return <Select.Trigger />;
  }
  return <Select.Trigger size="sm" style={s.fill} />;
}

const sDefinition = styles({ fill: { grow: 1 } });
