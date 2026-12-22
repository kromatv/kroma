#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// The WebRTC engine of a room's call, before anything starts it.
@interface KMCallEngine : NSObject

/// Has the engine offer keys a quantum computer cannot work out, X25519 and
/// ML-KEM-768 together, keep the network watcher the library turns on when
/// nobody sets it up, and keep an iPad's camera going beside another app where
/// the iPad allows it.
+ (void)setUp;

@end

NS_ASSUME_NONNULL_END
