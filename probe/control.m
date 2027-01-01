#import <UIKit/UIKit.h>

@interface Control : UIResponder <UIApplicationDelegate, UISearchResultsUpdating>
@property (nonatomic, strong) UIWindow *window;
@end

@implementation Control
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
  UISearchController *search = [[UISearchController alloc] initWithSearchResultsController:[UIViewController new]];
  search.searchResultsUpdater = self;
  UIViewController *holder = [[UISearchContainerViewController alloc] initWithSearchController:search];
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  self.window.rootViewController = [[UINavigationController alloc] initWithRootViewController:holder];
  [self.window makeKeyAndVisible];
  return YES;
}
- (void)updateSearchResultsForSearchController:(UISearchController *)search {
  NSLog(@"KROMA-PROBE the field says %@", search.searchBar.text);
}
@end

int main(int argc, char **argv) {
  @autoreleasepool { return UIApplicationMain(argc, argv, nil, @"Control"); }
}
