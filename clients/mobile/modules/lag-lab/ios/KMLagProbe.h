#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface KMLagProbe : NSObject
+ (void)startProfile:(double)hertz;
+ (void)stopProfile:(NSString *)path;
+ (NSDictionary<NSString *, NSNumber *> *)threadMilliseconds;
+ (double)footprintMegabytes;
@end

NS_ASSUME_NONNULL_END
