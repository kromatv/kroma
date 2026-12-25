/** No-op off the web. See `modal-portal.hook.web.ts` for what this repairs. */
function useModalPortalRepair(_mounted: boolean): void {
  // Nothing to repair: the native Modal is a platform view, not a DOM portal.
}

export { useModalPortalRepair };
