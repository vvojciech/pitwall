import time
import unittest
from unittest import mock

from pitwall import ports
from pitwall.ports import listeners, parse_cwds

LSOF = """p501
cnode
f22
n*:3000
f23
n[::1]:3000
p777
cControlCe
f9
n*:7000
p900
cpython3.12
f4
n127.0.0.1:8000
"""
CWDS = """p501
fcwd
n/Users/w/code/shop
p777
fcwd
n/
p900
fcwd
n/Users/w/code/api
"""


class PortTests(unittest.TestCase):
    def test_listeners_keep_project_servers_only(self):
        found = listeners(LSOF, parse_cwds(CWDS), home="/Users/w")
        self.assertEqual([(p["port"], p["pid"], p["command"], p["project"]) for p in found],
                         [(3000, 501, "node", "shop"), (8000, 900, "python3.12", "api")])



class HungLsofTests(unittest.TestCase):
    def test_a_hung_lsof_gives_no_ports_and_no_second_lsof(self):
        # A stalled network mount hangs lsof for good; each scan used to start another and hold a thread.
        hang = ["sh", "-c", "exec sleep 30", "sh"]  # the lsof arguments land in $1.. and are ignored
        stuck = mock.patch.object(ports.subprocess.Popen, "kill")  # a process stuck in the kernel ignores a kill
        with mock.patch.object(ports, "LSOF", hang), mock.patch.object(ports, "LSOF_SECONDS", 0.2), \
                mock.patch.object(ports, "_hung", None), stuck:
            start = time.monotonic()
            self.assertEqual(ports.scan("/home"), [])
            hung = ports._hung
            self.addCleanup(lambda: (hung.terminate(), hung.wait(), hung.stdout.close()))
            with mock.patch.object(ports.subprocess, "Popen") as popen:
                self.assertEqual(ports.scan("/home"), [])
                self.assertIsNone(ports.holder_of(3000))
            popen.assert_not_called()
            self.assertLess(time.monotonic() - start, 2)


if __name__ == "__main__":
    unittest.main()
