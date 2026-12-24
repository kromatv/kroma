SCENES = [('menu', '/admin')]
for place, base in (('out', '/lab'), ('in', '/admin/lab')):
    for refresh in '01':
        SCENES.append((f'{place}-r{refresh}-hard', f'{base}?refresh={refresh}&edge=hard'))
SCENES += [
    ('out-r0-soft', '/lab?edge=soft&items=plain'),
    ('out-r0-automatic', '/lab?edge=automatic&items=prominent'),
    ('in-r1-soft', '/admin/lab?refresh=1&edge=soft&items=two'),
    ('in-r1-automatic', '/admin/lab?refresh=1&edge=automatic&items=pair'),
    ('settings', '/settings'),
]


def order(command):
    quoted = command.replace(' ', '%20').replace('?', '%3F').replace('&', '%26').replace('=', '%3D')
    return f"- evalScript: ${{http.get('http://localhost:9191/set?{quoted}')}}"


def shot(name):
    return f'- takeScreenshot: "{name}"'


def lines():
    yield 'appId: tv.kroma.app'
    yield '---'
    for name, path in SCENES:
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
