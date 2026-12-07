import asyncio
import sys
import types
import unittest
from unittest import mock

_iterm2 = sys.modules.setdefault("iterm2", types.ModuleType("iterm2"))  # the scan loop needs no iterm2 calls
for _name in ("Color", "LocalWriteOnlyProfile"):
    if not hasattr(_iterm2, _name):
        setattr(_iterm2, _name, lambda *args, **kwargs: args)
from pitwall import daemon as daemon_module  # noqa: E402
from pitwall.daemon import Daemon  # noqa: E402


class ConnectionClosed(Exception):
    """Named like websockets' own, which the iterm2 library raises once iTerm2 has gone."""


class ConnectionClosedError(ConnectionClosed):
    pass


class LostItermTests(unittest.TestCase):
    def run_scans(self, error, scans=2):
        d = object.__new__(Daemon)
        calls = []

        async def scan():
            calls.append(1)
            if len(calls) >= scans:
                raise asyncio.CancelledError
            raise error

        d.scan = scan
        with mock.patch.object(daemon_module, "SCAN_SECONDS", 0), \
                mock.patch.object(daemon_module, "exit_for_restart", side_effect=SystemExit(1)) as restart:
            with self.assertRaises((SystemExit, asyncio.CancelledError)):
                asyncio.run(d.scan_forever())
        return restart, calls

    def test_a_closed_iterm2_connection_exits_so_launchd_restarts_the_daemon(self):
        restart, calls = self.run_scans(ConnectionClosedError("no close frame received or sent"))
        restart.assert_called_once()
        self.assertEqual(len(calls), 1)

    def test_any_other_scan_failure_keeps_the_daemon_running(self):
        restart, calls = self.run_scans(RuntimeError("a tab went away mid-scan"))
        restart.assert_not_called()
        self.assertEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main()
