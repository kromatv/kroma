// react-native-web's <Modal> pins its layer at 9999, and a popup in the document root is its
// sibling: lower, it draws under the scrim.

const MODAL_LAYER = 9999;

export const OVERLAY_Z = {
  backdrop: MODAL_LAYER + 1,
  panel: MODAL_LAYER + 2,
  tooltip: MODAL_LAYER + 3,
} as const;
