from urllib.parse import quote

SCENES = [
    ('dark-bar', None, '/admin/lab?items=menu&edge=hard&name=Utilisateurs'),
    ('follow-bar', 'look?light', '/admin/lab?items=menu&edge=hard&name=Utilisateurs'),
    ('follow-page', None, '/admin/lab?at=page&edge=hard'),
    ('follow-users', None, '/admin/users'),
    ('back-dark', 'look?dark', '/admin/lab?items=one&edge=hard'),
    ('start-light', 'look?light', None),
    ('fresh-bar', 'relaunch?now', '/admin/lab?items=menu&edge=hard&name=Utilisateurs'),
    ('fresh-settings', None, '/settings'),
    ('chosen-dark', 'set?mode%20dark', '/admin/lab?items=menu&edge=hard&name=Utilisateurs'),
    ('chosen-light', 'set?mode%20light', '/admin/lab?items=menu&edge=hard&name=Utilisateurs'),
]


def order(command):
    quoted = quote(command, safe='')
    return f"- evalScript: ${{http.get('http://localhost:9191/set?{quoted}')}}"


def shot(name):
    return f'- takeScreenshot: "{name}"'


def lines():
    yield 'appId: tv.kroma.app'
    yield '---'
    for name, first, path in SCENES:
        if first:
            yield f"- evalScript: ${{http.get('http://localhost:9191/{first}')}}"
            if first.startswith('relaunch'):
                yield '- waitForAnimationToEnd:\n    timeout: 12000'
        if path is None:
            yield shot(f'{name}-top')
            continue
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


print('\n'.join(lines()))
