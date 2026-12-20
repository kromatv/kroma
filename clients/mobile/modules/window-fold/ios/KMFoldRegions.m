#import "KMFoldRegions.h"

NSArray<NSValue *> *KMActiveFoldFrames(UIView *view) {
#if defined(__IPHONE_27_1) && __IPHONE_OS_VERSION_MAX_ALLOWED >= __IPHONE_27_1
  if (@available(iOS 27.1, *)) {
    NSArray<UIViewReservedRegion *> *regions =
        [view reservedRegionsOfKind:[UIViewReservedRegionKind divisionRegionKind]];
    NSMutableArray<NSValue *> *frames = [NSMutableArray arrayWithCapacity:regions.count];
    for (UIViewReservedRegion *region in regions) {
      [frames addObject:[NSValue valueWithCGRect:region.frame]];
    }
    return frames;
  }
#endif
  return @[];
}
