"""Check a DS record the way a validating resolver does: hash the child's key and compare the
result with the hash the parent published.

The key is the real root zone key KSK-2024 (key tag 38696), which has signed the root's key set
since 11 October 2026. Its public key and DS digest are copied from IANA's trust anchor file,
https://data.iana.org/root-anchors/root-anchors.xml (read 1 December 2026).
The digest rule is RFC 4034, section 5.1.4: SHA-256 over the owner name and the DNSKEY data.

Run: python check_ds.py   (standard library only, works offline)
"""

from __future__ import annotations

import base64
import hashlib

FLAGS, PROTOCOL, ALGORITHM = 257, 3, 8  # 257 = a key-signing key; protocol is always 3; 8 = RSA/SHA-256
PUBLIC_KEY = base64.b64decode(
    "AwEAAa96jeuknZlaeSrvyAJj6ZHv28hhOKkx3rLGXVaC6rXTsDc449/cidltpkyGwCJNnOAlFNKF2jBosZBU5eeHspaQ"
    "WOmOElZsjICMQMC3aeHbGiShvZsx4wMYSjH8e7Vrhbu6irwCzVBApESjbUdpWWmEnhathWu1jo+siFUiRAAxm9qyJNg/"
    "wOZqqzL/dL/q8PkcRU5oUKEpUge71M3ej2/7CPqpdVwuMoTvoB+ZOT4YeGyxMvHmbrxlFzGOHOijtzN+u1TQNatX2XBu"
    "zZNQ1K+s2CXkPIZo7s6JgZyvaBevYtxPvYLw4z9mR7K2vaF18UYH9Z9GNUUeayffKC73PYc="
)
PUBLISHED_DS = "683D2D0ACB8C9B712A1948B27F741219298D0A450D612C483AF444A4C0FB2B16"


def dnskey_data(public_key: bytes) -> bytes:
    """The DNSKEY record's data as it travels: flags (2 bytes), protocol (1), algorithm (1), key."""
    return FLAGS.to_bytes(2, "big") + bytes([PROTOCOL, ALGORITHM]) + public_key


def ds_digest(owner_wire: bytes, public_key: bytes) -> str:
    """What the parent publishes in the DS record: SHA-256 of the owner name plus the key data."""
    return hashlib.sha256(owner_wire + dnskey_data(public_key)).hexdigest().upper()


def key_tag(data: bytes) -> int:
    """The short number that names a key in RRSIG and DS records (RFC 4034, appendix B)."""
    total = sum(b if i % 2 else b << 8 for i, b in enumerate(data))
    return (total + (total >> 16)) & 0xFFFF


def main() -> None:
    root = b"\x00"  # the root's name on the wire: one empty label
    print(f"key: {len(PUBLIC_KEY)} bytes, key tag {key_tag(dnskey_data(PUBLIC_KEY))}")
    print(f"published DS : {PUBLISHED_DS}")
    ours = ds_digest(root, PUBLIC_KEY)
    print(f"computed     : {ours}  -> {'match: key trusted' if ours == PUBLISHED_DS else 'MISMATCH'}")

    forged = bytearray(PUBLIC_KEY)
    forged[100] ^= 0x01  # an attacker's key: change one bit of one byte
    theirs = ds_digest(root, bytes(forged))
    print(f"one bit off  : {theirs}  -> {'match' if theirs == PUBLISHED_DS else 'MISMATCH: key rejected'}")


if __name__ == "__main__":
    main()
