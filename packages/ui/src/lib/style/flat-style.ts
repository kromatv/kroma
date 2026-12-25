import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

// The react-native-tvos fork's ViewStyle and mainline's are not assignable to each other.
const flat = (style: StyleProp<ViewStyle>): ViewStyle | undefined => StyleSheet.flatten(style);

export { flat };
