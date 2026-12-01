"""Small answers travel over UDP; an answer too big for UDP comes back cut short (TC=1) and the
client asks again over TCP.

Reuses the DNS message code and the toy authoritative server from examples/dns/python, so run it
from this folder: python big_answers.py   (about 1 second, works offline)
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "dns" / "python"))

import dnswire as w  # noqa: E402
from toy_server import ToyServer, Zone  # noqa: E402

SERVER = ("127.0.0.1", 8053)


def ask(name: str, rtype: str) -> tuple[w.Message, str]:
    """UDP first; if the answer comes back truncated, the same question again over TCP."""
    _, query = w.build_query(name, rtype, edns=1232)  # "I accept UDP answers up to 1,232 bytes"
    reply = w.parse_message(w.ask_udp(*SERVER, query))
    if not reply.tc:
        return reply, "UDP"
    print(f"  UDP reply: {reply.size} bytes, TC=1, {len(reply.answer)} records (header and question only)")
    return w.parse_message(w.ask_tcp(*SERVER, query)), "TCP"


def main() -> None:
    server = ToyServer(Zone(), port=SERVER[1])
    for name, rtype in [("api.shop.example.test.", "A"), ("big.shop.example.test.", "TXT")]:
        print(f"{rtype} {name}")
        reply, transport = ask(name, rtype)
        print(f"  {transport} answer: {reply.size} bytes, {len(reply.answer)} records")
    server.close()


if __name__ == "__main__":
    main()
