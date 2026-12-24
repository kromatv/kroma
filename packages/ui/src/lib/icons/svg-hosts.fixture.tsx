import type { ReactNode } from 'react';

type Holding = Readonly<{ children?: ReactNode }>;

/** What a glyph sent to the platform's svg and path views. */
const sent: { svg: object[]; path: object[] } = { svg: [], path: [] };

function Svg({ children, ...props }: Holding) {
  sent.svg.push(props);
  return children;
}

const Group = ({ children }: Holding) => children;

function Path(props: object) {
  sent.path.push(props);
  return null;
}

export { Group as RNSVGGroup, Path as RNSVGPath, sent, Svg as RNSVGSvgAndroid, Svg as RNSVGSvgIOS };
