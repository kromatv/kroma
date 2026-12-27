import json
import subprocess
from unittest.mock import patch

import kroma_updater as updater

from test_support import request, UpdaterCase

BEFORE = {'version': '0.1.41', 'build': 3500000}
HEALTH = {'instanceId': 'server', **BEFORE}
UNHEALTHY = RuntimeError('The selected build did not become healthy.')


class GoingBackTests(UpdaterCase):
    def setUp(self):
        super().setUp()
        updater.write_json(self.bridge / 'request.json', request())
        self.labels = {updater.GOES_BACK: '1'}
        self.commands = []
        self.refused = ()

    def run_command(self, command, **_):
        self.commands.append(command)
        if any(word in command for word in self.refused):
            raise subprocess.CalledProcessError(1, command, stderr='no')
        if command[:3] == ['docker', 'image', 'inspect']:
            return json.dumps([{'Config': {'Labels': self.labels}}])
        return 'sha256:running' if command[:2] == ['docker', 'inspect'] else ''

    def update(self, health):
        def install(config, target, before_apply):
            before_apply()

        with patch.object(updater, 'fetch_json', return_value=HEALTH), \
                patch.object(updater, 'release_for', return_value=[]), \
                patch.object(updater, 'docker_update', side_effect=install), \
                patch.object(updater, 'run', side_effect=self.run_command), \
                patch.object(updater, 'wait_for_build', side_effect=health) as wait, \
                patch('builtins.print'):
            updater.process(self.config)
        self.waited = [call.args[1] for call in wait.call_args_list]
        return updater.read_json(self.bridge / 'result.json')

    def asked_of_compose(self):
        verbs = {'stop', 'run', 'up'}
        return [verbs.intersection(command).pop() for command in self.commands
                if command[1] == 'compose' and verbs.intersection(command)]

    def test_a_build_that_never_serves_gives_way_to_the_image_before_it(self):
        result = self.update([UNHEALTHY, None])

        override = updater.read_json(self.state / 'image.compose.json')
        self.assertIn(['docker', 'tag', 'sha256:running', updater.BEFORE], self.commands)
        self.assertEqual(self.asked_of_compose(), ['stop', 'run', 'up'])
        self.assertEqual(override['services']['kroma']['image'], updater.BEFORE)
        self.assertEqual(self.waited[1], BEFORE)
        self.assertEqual(result['phase'], 'failed')
        self.assertIn('went back to the build before it', result['message'])

    def test_an_image_that_cannot_look_after_the_database_only_starts_again(self):
        self.labels = None

        self.update([UNHEALTHY, None])

        self.assertEqual(self.asked_of_compose(), ['stop', 'up'])

    def test_a_way_back_that_fails_is_told_with_the_reason_of_the_update(self):
        result = self.update([UNHEALTHY, RuntimeError('Still down.')])

        self.assertIn('did not become healthy', result['message'])
        self.assertIn('failed too: Still down.', result['message'])

    def test_an_image_that_could_not_be_kept_does_not_stop_the_update(self):
        self.refused = ('tag',)

        result = self.update([None])

        self.assertEqual(result['phase'], 'complete')
        self.assertIsNone(result['before'])

    def test_a_build_that_serves_leaves_the_image_before_it_alone(self):
        result = self.update([None])

        self.assertEqual(result['phase'], 'complete')
        self.assertEqual(self.asked_of_compose(), [])
