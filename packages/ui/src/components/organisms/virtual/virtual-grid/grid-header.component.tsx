import { NavigatorNode, type NodeHandle } from '@kromatv/spatial-nav/react';
import { type ReactElement, useCallback } from 'react';
import { View } from 'react-native';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusReporter } from '#ui/lib/focus/focus-report';

interface GridHeaderProps {
  children: ReactElement | undefined;
  onRing: (row: number) => void;
  onNode: (row: number, node: NodeHandle | null) => void;
}

const boxesDefinition = styles({
  header: { position: 'absolute', start: 0, top: 0 },
});

/** What scrolls with the first row of a `<VirtualGrid>`, and holds row 0 of the list. */
export function GridHeader({ children, onRing, onNode }: Readonly<GridHeaderProps>) {
  const boxes = useStyles(boxesDefinition);
  const attach = useCallback((node: NodeHandle | null) => onNode(0, node), [onNode]);
  const ring = useCallback(() => onRing(0), [onRing]);

  return (
    <NavigatorNode ref={attach} index={0} orientation="horizontal">
      <FocusReporter onFocus={ring}>
        <View style={boxes.header}>{children}</View>
      </FocusReporter>
    </NavigatorNode>
  );
}
