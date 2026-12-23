export const PANEL_WIDTH = 768;
export const PANEL_PAD = 22;
export const COLUMN_GAP = 26;

const ROOM_FOR_COLUMNS = 560;
const STACK_GAP = 12;

export interface ChartBand {
  stacked: boolean;
  gap: number;
  /** Each chart's own width. */
  chart: number;
}

/** How `count` charts share a panel: side by side, or one above the other where
 * it is too narrow. Computed rather than measured, so a chart is drawn at its
 * size without a layout pass. */
export function chartBand(count: number, panelWidth: number): ChartBand {
  const stacked = panelWidth < ROOM_FOR_COLUMNS;
  const columns = stacked ? 1 : count;
  const inner = panelWidth - PANEL_PAD * 2;
  return {
    stacked,
    gap: stacked ? STACK_GAP : COLUMN_GAP,
    chart: Math.floor((inner - COLUMN_GAP * (columns - 1)) / columns),
  };
}
