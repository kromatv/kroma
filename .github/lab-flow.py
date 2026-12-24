from urllib.parse import quote

SCENES = [
    ('first', '/admin'),
    ('first-page', '/admin?at=page'),
    ('in-page', '/admin/lab?at=page'),
    ('out-page', '/lab?at=page'),
    ('in-late', '/admin/lab?at=late'),
    ('out-late', '/lab?at=late'),
    ('one', '/admin/lab?items=one'),
    ('pair', '/admin/lab?items=pair&name=Mises%20à%20jour%20du%20serveur'),
    ('busy', '/admin/lab?items=busy&name=Mises%20à%20jour%20du%20serveur'),
    ('menu', '/admin/lab?items=menu&name=Utilisateurs'),
    ('edge-soft', '/admin/lab?edge=soft&items=one'),
    ('edge-auto', '/admin/lab?edge=automatic&items=one'),
    ('light-one', '/admin/lab?items=one'),
    ('light-page', '/admin/lab?at=page'),
    ('light-late', '/admin/lab?at=late'),
]


def order(command):
    quoted = quote(command, safe='')
    return f"- evalScript: ${{http.get('http://localhost:9191/set?{quoted}')}}"


def shot(name):
    return f'- takeScreenshot: "{name}"'


def lines():
    yield 'appId: tv.kroma.app'
    yield '---'
    for name, path in SCENES:
        if name == 'light-one':
            yield "- evalScript: ${http.get('http://localhost:9191/look?light')}"
        yield order('tab /profile')
        yield order(f'go {path}')
        yield '- waitForAnimationToEnd:\n    timeout: 3000'
        yield shot(f'{name}-top')
        yield '- swipe:\n    start: "50%,70%"\n    end: "50%,56%"\n    duration: 700'
        yield '- waitForAnimationToEnd:\n    timeout: 1500'
        yield shot(f'{name}-moving')
        yield '- swipe:\n    start: "50%,70%"\n    end: "50%,61%"\n    duration: 700'
        yield '- waitForAnimationToEnd:\n    timeout: 1500'
        yield shot(f'{name}-scrolled')
        if name == 'menu':
            yield '- tapOn: "Plus d.actions"'
            yield '- waitForAnimationToEnd:\n    timeout: 1500'
            yield shot('menu-open-scrolled')
            yield '- tapOn:\n    point: "50%,85%"'


print('\n'.join(lines()))
