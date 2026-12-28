import subprocess
from unittest.mock import patch

import kroma_updater as updater

from test_support import UpdaterCase

BUILD = {'version': '0.1.42', 'build': 3600000}
HEALTHY = {'status': 'ok', 'instanceId': 'server', **BUILD}
NOT_YET = OSError('Connection refused')


class WaitingTests(UpdaterCase):
    def wait(self, answers, state):
        def run_command(command, **_):
            if isinstance(state, Exception):
                raise state
            return state if command[:2] == ['docker', 'inspect'] else 'container'

        with patch.object(updater, 'fetch_json', side_effect=answers) as asked, \
                patch.object(updater, 'run', side_effect=run_command), \
                patch.object(updater.time, 'monotonic', side_effect=range(0, 10_000, 60)), \
                patch.object(updater.time, 'sleep'):
            self.asked = asked
            updater.wait_for_build(self.config, BUILD, 'server')

    def test_a_server_that_takes_twenty_minutes_to_start_is_waited_for(self):
        self.wait([NOT_YET] * 20 + [HEALTHY], 'running 0')

        self.assertEqual(self.asked.call_count, 21)

    def test_one_restart_of_the_container_does_not_end_the_wait(self):
        self.wait([NOT_YET, HEALTHY], 'running 1')

        self.assertEqual(self.asked.call_count, 2)

    def test_a_container_that_keeps_ending_is_not_waited_for(self):
        for state in ('exited 0', 'dead 0', 'restarting 2'):
            with self.subTest(state), self.assertRaisesRegex(RuntimeError, 'healthy'):
                self.wait([NOT_YET] * 40, state)
            self.assertEqual(self.asked.call_count, 1)

    def test_a_docker_that_does_not_answer_says_nothing_of_the_server(self):
        self.wait([NOT_YET, HEALTHY], subprocess.CalledProcessError(1, ['docker']))

        self.assertEqual(self.asked.call_count, 2)

    def test_only_docker_is_asked_about_its_container(self):
        self.config['platform'] = 'binary'

        with self.assertRaisesRegex(RuntimeError, 'healthy'):
            self.wait([NOT_YET] * 40, 'exited 0')

        self.assertGreater(self.asked.call_count, 20)
