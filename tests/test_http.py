import asyncio
import socket
import struct
import unittest

from pitwall.http import reply, serve


class ClientGaveUpTests(unittest.TestCase):
    def test_a_client_that_left_early_logs_nothing(self):
        # Hooks give up after 1.5 s; each one used to log a ConnectionResetError traceback.
        async def run():
            errors = []
            asyncio.get_running_loop().set_exception_handler(lambda loop, ctx: errors.append(ctx))
            left = asyncio.Event()

            async def handler(*_):
                await left.wait()
                return reply(200, {"pad": "x" * 4_000_000})

            server, port = await serve(handler)
            sock = socket.create_connection(("127.0.0.1", port))
            sock.sendall(b"GET /api/state HTTP/1.1\r\n\r\n")
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))  # close with a reset
            sock.close()
            await asyncio.sleep(0.1)
            left.set()
            await asyncio.sleep(0.3)
            server.close()
            return errors

        self.assertEqual(asyncio.run(run()), [])


if __name__ == "__main__":
    unittest.main()
