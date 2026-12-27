import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

type Holding = Readonly<{ children?: ReactNode }>;

const Drawn = ({ children }: Holding) => <>{children}</>;

function Svg({ height, children }: Holding & Readonly<{ height: number }>) {
  return (
    <View testID="ramp" style={{ height }}>
      {children}
    </View>
  );
}

function Stop({ stopColor, stopOpacity, offset }: Readonly<Record<string, string | number>>) {
  return <Text>{`${stopColor} ${stopOpacity} at ${offset}`}</Text>;
}

interface MaskedProps extends Holding {
  style?: object;
  contentStyle?: object;
  maskElement: ReactNode;
  onLayout?: () => void;
}

function StableMaskedView({
  style,
  contentStyle,
  maskElement,
  onLayout,
  children,
}: Readonly<MaskedProps>) {
  return (
    <View testID="masked" style={style} onLayout={onLayout}>
      <View testID="mask">{maskElement}</View>
      <View testID="content" style={contentStyle}>
        {children}
      </View>
    </View>
  );
}

export { Drawn as Defs, Drawn as LinearGradient, Drawn as Rect, StableMaskedView, Stop, Svg };
export default Svg;
