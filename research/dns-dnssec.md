# Research notes: DNSSEC and big DNS answers

Track: `networking` · Slug: `dns-dnssec` · Sub-page of `dns` · Created: 2026-12-01

Split from the DNS page under standing feedback 19. Most facts and sources were researched for the
DNS page; see `research/dns.md` ("Transport", "DNSSEC", the 2026-10-22 update and the incidents).
Notes for understanding, not for pasting.

## Facts used, with sources

- 512-byte UDP limit: RFC 1035 (1987, in force). EDNS(0) and OPT: RFC 6891 (2013). 1,232 bytes from
  1,280 − 40 − 8: DNS Flag Day 2020, https://www.dnsflagday.net/2020/. TCP mandatory: RFC 9210 (2022).
- DNSSEC records and chain: RFC 4033/4034 (2005, in force). RRSIG fields: RFC 4034 section 3. DS
  digest = digest(owner name in canonical wire form | DNSKEY RDATA): RFC 4034 section 5.1.4; key
  tag algorithm: RFC 4034 appendix B. Digest type 2 = SHA-256.
- Root KSK-2024: key tag 38696, algorithm 8, flags 257, DS digest
  683D2D0ACB8C9B712A1948B27F741219298D0A450D612C483AF444A4C0FB2B16, public key in
  https://data.iana.org/root-anchors/root-anchors.xml (read 2026-12-01). Our `check_ds` reproduces
  the digest and the key tag exactly. Signing the root key set since 11 Oct 2026 (ICANN).
- Aggressive NSEC caching: RFC 8198 (2017, in force).
- DoH RFC 8484 (2018) and DoT RFC 7858 (2016), standards in force, cited only for what they
  specify: encryption between stub and resolver.
- Key-set sizes (APNIC, Huston 2021), adoption (CircleID 2026 citing APNIC), DENIC 5 May 2026,
  KeyTrap: as in `research/dns.md`.

## Measured by us (examples/dns-dnssec, 2026-12-01, Linux, Python 3.13.18, Node 22.23.5)

- Toy server: A answer 76 bytes over UDP; big TXT: 39-byte UDP reply with TC=1, then 2,835 bytes
  over TCP.
- Root key: 260 bytes; computed DS equals IANA's; one flipped bit gives
  0CABE29BE1A8E8BE1FB57E88A82A7246C3CF5E012C502B1D5746B4D774D2DDC8.

## Page plan

Part 1: picture (a sealed letter, the seal sample in a booklet vouched for by an office), mapping
table, six-step story of a poisoning attempt, the SignedAnswer diagram, three situations through a
plain vs a validating resolver, building blocks (matching a reply, cache poisoning, key pair and
signature, hash). Part 2: the obvious fixes (encrypt, longer ID), size limits (letterbox picture,
512 vs 1,232 side by side, toy-server scenarios, SizeBudget), the three records (RRSIG decoded
field by field), the chain (DnssecChain, the root DS check run), rollovers, NSEC (range table), costs
(.de answers the Part 2 question). Neighbours last: DNSSEC vs encrypted DNS vs TLS. No sim: the
topic is a chain of checks and a size line, both shown better by diagrams and two runnable
programs (standing feedback 16).

## Fresher read (2026-12-01)

Stumbles fixed: "base64" in the RRSIG table (glossed); "just" removed. Checked that SERVFAIL,
resolver, zone and TTL come from the prerequisite DNS page, which the page says it builds on.
Remaining list: empty.

## Review fixes (2026-12-01, newbie reviewer)

- Cache poisoning made believable: attacker-triggered races with made-up names, 65,536 × 60,000 =
  3,932,160,000, 10,000 guesses per race → about 1 in 393,216 per race, about 2.5 wins per million
  races; extra records about the zone are what make a win useful. Source: RFC 5452 (2009, in
  force), which describes forced queries and the odds; the 10,000-per-race figure is illustrative.
- KSK/ZSK and DNSKEY flags 257/256 (RFC 4034 section 2.1) introduced in "The records DNSSEC adds",
  before the code; key tag explained (RFC 4034 appendix B).
- Rollover: fixed setup and step table, waits per RFC 6781 section 4.1.1.1 (one DNSKEY TTL before
  signing with the new key; one maximum zone TTL before removing the old key).
- Chain-break scenario table; multi-signer explained (RFC 8901: each provider's ZSK in every copy
  of the DNSKEY set); "zone transfers" removed from the interview; prerequisites now [dns] only;
  TCP-53 and "automate, ECDSA, DS as migration" advice each said once; KeyTrap trimmed.
Fresher re-read of the changed sections: list empty.
