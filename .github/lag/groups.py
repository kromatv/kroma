import re, sys, collections
rows = []
on = False
for line in open(sys.argv[1], errors='replace'):
    if not on and re.match(r'^    \d+ Thread_.*(com\.apple\.main-thread|Main Thread)', line):
        on = True
        continue
    if on and re.match(r'^    \d+ Thread_', line):
        break
    m = on and re.match(r'^([ +!:|]*)(\d+) (.*?)  \(in ([^)]+)\)', line)
    if m:
        rows.append((len(m.group(1)), int(m.group(2)), m.group(3), m.group(4)))
GROUPS = [
    ('push/pop of the navigator', r'RNSScreenStack|pushViewController|popViewController|setViewControllers|UINavigationController'),
    ('mount of React views', r'RCTMountingManager|RCTPerformMountInstructions|performTransaction'),
    ('create views', r'dequeueComponentView|createComponentView|componentViewWithComponentHandle'),
    ('update props', r'updateProps:|finalizeUpdates:|updateLayoutMetrics'),
    ('layout', r'layoutSublayers|layoutSubviews|layoutIfNeeded|layout_if_needed'),
    ('commit to the render server', r'CA::Transaction::commit|CA::Context::commit_transaction|encode_set_object|CA::Render::Encoder'),
    ('drawing', r'drawRect|drawLayer|display_if_needed|CA::Layer::display|CABackingStore'),
    ('text', r'NSLayoutManager|CoreText|CTLine|TLine|NSString\(|RCTParagraph|RCTTextLayout|NSTextStorage'),
    ('glass or blur', r'Glass|UIVisualEffect|BackdropView|CABackdrop'),
    ('gradient', r'Gradient'),
    ('pictures', r'ImageIO|SDWebImage|SDAnimated|ExpoImage|CGImage|UIImage'),
    ('SwiftUI', r'SwiftUI|UIHosting|ViewGraph|AttributeGraph'),
    ('sheets', r'FormSheet|RNSBottomSheet|UISheetPresentation'),
    ('tab bar', r'UITabBar|RNSTabs|RNSBottomTabs'),
    ('bars and titles of the navigator', r'UINavigationBar|_UIBar|UIBarButton'),
    ('menus', r'ContextMenu|HeldMenu'),
    ('worklets', r'reanimated|worklets|REANodes'),
    ('gestures', r'RNGesture|UIGestureRecognizer|UITouch'),
    ('traits', r'traitCollection|TraitCollection|UITrait'),
    ('accessibility', r'ccessibility'),
    ('expo modules props', r'ExpoModulesCore|ExpoFabricView'),
    ('dealloc', r'dealloc|objc_release|_objc_rootDealloc|objc_destructInstance'),
]
GROUPS = [(n, re.compile(p)) for n, p in GROUPS]
incl = collections.Counter()
self_ = collections.Counter()
group = collections.Counter()
own = collections.Counter()
busy = 0
stack = []
for i, (depth, n, name, lib) in enumerate(rows):
    while stack and stack[-1][0] >= depth:
        stack.pop()
    kids, base, j = 0, None, i + 1
    while j < len(rows) and rows[j][0] > depth:
        base = rows[j][0] if base is None else base
        kids += rows[j][1] if rows[j][0] == base else 0
        j += 1
    stack.append((depth, name, lib))
    left = n - kids
    if left <= 0 or 'mach_msg2_trap' in name:
        continue
    busy += left
    self_[(name[:80], lib)] += left
    own[lib] += left
    text = [f'{a[1]} ({a[2]}' for a in stack]
    for who in {(a[1][:110], a[2]) for a in stack}:
        incl[who] += left
    for title, pattern in GROUPS:
        if any(pattern.search(t) for t in text):
            group[title] += left
print('main thread', rows[0][1] if rows else 0, 'samples, busy', busy)
print('\nGROUPS (a sample can be in several)')
for title, c in group.most_common():
    print(f'{c:6d} {100 * c / busy:5.1f}%  {title}')
print('\nOWN TIME BY BINARY')
for lib, c in own.most_common(16):
    print(f'{c:6d} {100 * c / busy:5.1f}%  {lib}')
print('\nOWN TIME BY CALL')
for (name, lib), c in self_.most_common(25):
    print(f'{c:6d}  {name}  [{lib}]')
print('\nINCLUSIVE')
for (name, lib), c in incl.most_common(140):
    if c < busy * 0.93:
        print(f'{c:6d}  {name}  [{lib}]')
