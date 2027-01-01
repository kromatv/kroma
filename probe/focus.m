#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <stdarg.h>
#import <stdio.h>

static FILE *out;
static NSString *way;
static BOOL hostWatched;

static void say(NSString *format, ...) {
  va_list list;
  va_start(list, format);
  NSString *said = [[NSString alloc] initWithFormat:format arguments:list];
  va_end(list);
  if (out) {
    fprintf(out, "%.3f %s\n", NSDate.date.timeIntervalSince1970, said.UTF8String);
    fflush(out);
  }
}

static NSString *nameOf(id thing) {
  if (!thing) {
    return @"nothing";
  }
  NSString *label = [thing respondsToSelector:@selector(accessibilityLabel)] ? [thing accessibilityLabel] : nil;
  return [NSString stringWithFormat:@"%@(%@)", NSStringFromClass([thing class]), label ?: @""];
}

static NSString *chainOf(id<UIFocusEnvironment> environment) {
  NSMutableArray<NSString *> *names = [NSMutableArray array];
  id<UIFocusEnvironment> at = environment;
  while (at && names.count < 24) {
    [names addObject:NSStringFromClass([(id)at class])];
    at = at.parentFocusEnvironment;
  }
  return [names componentsJoinedByString:@" < "];
}

static NSString *callers(void) {
  NSArray<NSString *> *stack = NSThread.callStackSymbols;
  NSMutableArray<NSString *> *names = [NSMutableArray array];
  for (NSUInteger i = 2; i < MIN(stack.count, (NSUInteger)14); i++) {
    NSArray<NSString *> *parts = [[stack[i] componentsSeparatedByCharactersInSet:NSCharacterSet.whitespaceCharacterSet]
        filteredArrayUsingPredicate:[NSPredicate predicateWithFormat:@"length > 0"]];
    if (parts.count > 3) {
      [names addObject:[[parts subarrayWithRange:NSMakeRange(3, parts.count - 3)] componentsJoinedByString:@" "]];
    }
  }
  return [names componentsJoinedByString:@" <- "];
}

static BOOL isHost(id thing) {
  return thing && [NSStringFromClass([thing class]) containsString:@"ResultsFocusHost"];
}

static id focusedNow(void) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if ([scene isKindOfClass:UIWindowScene.class]) {
      id item = ((UIWindowScene *)scene).focusSystem.focusedItem;
      if (item) {
        return item;
      }
    }
  }
  return nil;
}

static void (*askedBefore)(id, SEL, id);
static void asked(id self, SEL _cmd, id environment) {
  BOOL refused = [way isEqual:@"stay"] && isHost(focusedNow()) && [environment isKindOfClass:UISearchController.class];
  say(@"ASK focus to %@%@ | on %@ | by %@", nameOf(environment), refused ? @" REFUSED" : @"", nameOf(focusedNow()), callers());
  if (!refused) {
    askedBefore(self, _cmd, environment);
  }
}

static void (*neededBefore)(id, SEL);
static void needed(UIView *self, SEL _cmd) {
  NSString *name = NSStringFromClass(self.class);
  BOOL ours = [name hasPrefix:@"RCT"] || [name containsString:@"NativeSearch"];
  BOOL refused = [way isEqual:@"root"] && ours && isHost(focusedNow());
  if (ours) {
    id wanted = [self respondsToSelector:NSSelectorFromString(@"reactPreferredFocusedView")] ? [self valueForKey:@"reactPreferredFocusedView"] : nil;
    say(@"NEED focus on %@, wants %@%@ | by %@", name, nameOf(wanted), refused ? @" REFUSED" : @"", callers());
  }
  if (!refused) {
    neededBefore(self, _cmd);
  }
}

static BOOL (*mayBefore)(id, SEL, UIFocusUpdateContext *);
static BOOL may(id self, SEL _cmd, UIFocusUpdateContext *context) {
  BOOL answer = mayBefore(self, _cmd, context);
  say(@"MAY the focus go from %@ to %@: %@", nameOf(context.previouslyFocusedItem), nameOf(context.nextFocusedItem), answer ? @"yes" : @"no");
  return answer;
}

static void (*toldBefore)(id, SEL, UIFocusUpdateContext *, id);
static void told(UIView *self, SEL _cmd, UIFocusUpdateContext *context, id coordinator) {
  UIView *view = context.nextFocusedView;
  say(@"TOLD the search: item %@, view %@, inside %d", nameOf(context.nextFocusedItem), nameOf(view), view ? [view isDescendantOfView:self] : -1);
  toldBefore(self, _cmd, context, coordinator);
}

static void *swap(Class class, SEL name, void *now) {
  Method method = class_getInstanceMethod(class, name);
  void *before = (void *)method_getImplementation(method);
  if (!class_addMethod(class, name, (IMP)now, method_getTypeEncoding(method))) {
    method_setImplementation(method, (IMP)now);
  }
  return before;
}

static void watchHost(id host) {
  if (hostWatched || !isHost(host)) {
    return;
  }
  hostWatched = YES;
  mayBefore = swap([host class], @selector(shouldUpdateFocusInContext:), may);
}

__attribute__((constructor)) static void start(void) {
  NSDictionary *given = NSProcessInfo.processInfo.environment;
  way = given[@"PROBE_WAY"] ?: @"look";
  NSString *file = given[@"PROBE_LOG"];
  out = file ? fopen(file.UTF8String, "a") : NULL;
  say(@"START %@", way);
  askedBefore = swap(UIFocusSystem.class, @selector(requestFocusUpdateToEnvironment:), asked);
  neededBefore = swap(UIView.class, @selector(setNeedsFocusUpdate), needed);
  NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
  [center addObserverForName:UIApplicationDidFinishLaunchingNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
    for (NSString *name in @[ @"NativeSearch.NativeSearchView", @"KROMA.NativeSearchView" ]) {
      Class search = NSClassFromString(name);
      if (search) {
        say(@"FOUND %@", name);
        toldBefore = swap(search, @selector(didUpdateFocusInContext:withAnimationCoordinator:), told);
        break;
      }
    }
  }];
  [center addObserverForName:UIFocusDidUpdateNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
    UIFocusUpdateContext *context = note.userInfo[UIFocusUpdateContextKey];
    say(@"FOCUS %@ -> %@ heading %lu | %@ | by %@", nameOf(context.previouslyFocusedItem), nameOf(context.nextFocusedItem),
        (unsigned long)context.focusHeading, chainOf(context.nextFocusedItem), callers());
    watchHost(context.nextFocusedItem);
  }];
  [center addObserverForName:UIFocusMovementDidFailNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
    say(@"STUCK on %@", nameOf(focusedNow()));
  }];
  [center addObserverForName:nil object:nil queue:nil usingBlock:^(NSNotification *note) {
    if ([note.name hasPrefix:@"RCTTV"]) {
      say(@"EVENT %@ %@", note.name, [[note.object description] stringByReplacingOccurrencesOfString:@"\n" withString:@" "]);
    }
  }];
}
