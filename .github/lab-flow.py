from urllib.parse import quote

SCENES = [
    ('in-page', '/admin/lab?at=page&edge=soft'),
    ('out-page', '/lab?at=page'),
    ('first', '/admin'),
    ('edge-hard', '/admin/lab?edge=hard&items=one'),
    ('edge-soft', '/admin/lab?edge=soft&items=one'),
    ('edge-auto', '/admin/lab?edge=automatic&items=one'),
    ('pair', '/admin/lab?items=pair&edge=soft&name=Mises%20à%20jour%20du%20serveur'),
    ('menu', '/admin/lab?items=menu&edge=soft&name=Utilisateurs'),
    ('light-one', '/admin/lab?items=one&edge=soft'),
    ('light-hard', '/admin/lab?items=one&edge=hard'),
    ('light-page', '/admin/lab?at=page&edge=soft'),
    ('light-menu', '/admin/lab?items=menu&edge=soft&name=Utilisateurs'),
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
            yield order('mode light')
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
        if name.endswith('menu'):
            yield '- tapOn: "Plus d.actions"'
            yield '- waitForAnimationToEnd:\n    timeout: 1500'
            yield shot(f'{name}-open-scrolled')
            yield '- tapOn:\n    point: "50%,85%"'

    yield order('tab /')
    yield '- tapOn:\n    text: "Cosmos Laundromat.*"\n    optional: true'
    yield '- waitForAnimationToEnd:\n    timeout: 3000'
    yield shot('film-top')
    for step in ('one', 'two', 'three', 'four'):
        yield '- swipe:\n    start: "50%,80%"\n    end: "50%,62%"\n    duration: 700'
        yield '- waitForAnimationToEnd:\n    timeout: 1500'
        yield shot(f'film-{step}-scrolled')


print('\n'.join(lines()))
