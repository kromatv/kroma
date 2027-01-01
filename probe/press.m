#import <UIKit/UIKit.h>
#import <objc/runtime.h>

static void (*original)(id, SEL, UIGestureRecognizer *);

static void added(UIView *self, SEL _cmd, UIGestureRecognizer *recognizer) {
  NSString *name = NSStringFromClass(recognizer.class);
  BOOL all = [NSProcessInfo.processInfo.environment[@"PROBE_WAY"] isEqual:@"all"];
  if (all || [name isEqual:@"RCTTVRemoteSelectGestureRecognizer"]) {
    recognizer.cancelsTouchesInView = NO;
    NSLog(@"KROMA-PROBE %@ on %@ lets the press through", name, self.class);
  }
  original(self, _cmd, recognizer);
}

__attribute__((constructor)) static void start(void) {
  Method method = class_getInstanceMethod(UIView.class, @selector(addGestureRecognizer:));
  original = (void *)method_getImplementation(method);
  method_setImplementation(method, (IMP)added);
}
