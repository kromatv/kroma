#import "KMCallEngine.h"

#import "WebRTCModuleOptions.h"

@implementation KMCallEngine

+ (void)setUp {
  WebRTCModuleOptions *options = [WebRTCModuleOptions sharedInstance];
  options.enableMultitaskingCameraAccess = YES;
  options.fieldTrials = @{
    @"WebRTC-EnableDtlsPqc" : @"Enabled",
    @"WebRTC-Network-UseNWPathMonitor" : @"Enabled",
  };
}

@end
