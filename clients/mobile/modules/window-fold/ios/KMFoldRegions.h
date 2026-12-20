#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

/// The frames, in the view's own coordinates, of the active fold regions that
/// overlap the view. Empty before iOS 27.1 and in a build made with an SDK
/// that has no fold.
FOUNDATION_EXPORT NSArray<NSValue *> *KMActiveFoldFrames(UIView *view);

NS_ASSUME_NONNULL_END
