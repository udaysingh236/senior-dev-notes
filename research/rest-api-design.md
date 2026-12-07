# Research: REST API design

Slug: `networking/rest-api-design` · single topic · researched 2026-10-23.
Fetching pages directly was unavailable; facts were checked through search results that quote the
sources. Every source is 2020 or later, or a standard still in force (marked "standard").

## Angle

Explainers spend their time on URL naming, nouns vs verbs, and a status-code list. They rarely cover
what actually breaks in production: what a client may do after a timeout (method semantics),
lost updates between two editors (conditional requests), partial updates (PATCH formats),
errors a program can act on, and evolving a response without breaking old clients. That is our
page. Pagination, versioning and idempotency keys have their own pages; here they get a section
each that links forward.

## Key facts

- Safe and idempotent methods. GET, HEAD, OPTIONS, TRACE are safe; PUT and DELETE are idempotent
  but not safe; POST and PATCH are neither by default. Idempotent = the intended effect of N
  identical requests equals the effect of one; that is why they can be retried automatically
  after a connection failure. RFC 9110 §9.2.1–9.2.2 (2022, standard).
  https://www.rfc-editor.org/rfc/rfc9110#section-9.2
- A client should not retry a non-idempotent request automatically unless it knows the semantics
  allow it or can detect the original was never applied. RFC 9110 §9.2.2.
- Conditional requests: ETag, If-Match, If-None-Match, 412 Precondition Failed. RFC 9110 §8.8.3,
  §13 (2022, standard). 428 Precondition Required, defined to make clients send conditions and
  avoid lost updates: RFC 6585 §3 (2012, standard in force).
  https://www.rfc-editor.org/rfc/rfc9110#section-13 · https://www.rfc-editor.org/rfc/rfc6585
- Google AIP-154 (living, checked 2026): `etag` field; mismatch fails with ABORTED (HTTP 409);
  missing etag normally allowed. https://google.aip.dev/154
- Kubernetes: `resourceVersion` is an opaque optimistic-concurrency token; a stale update gets
  409 Conflict; server-side apply tracks field ownership per manager.
  https://kubernetes.io/docs/reference/using-api/api-concepts/ ·
  https://kubernetes.io/docs/reference/using-api/server-side-apply/
- JSON Merge Patch, RFC 7396 (2014, standard in force): null means "remove"; you cannot set a
  member to null; arrays are replaced whole. JSON Patch, RFC 6902 (2013, standard in force): ops
  add, remove, replace, move, copy, test. https://www.rfc-editor.org/rfc/rfc7396 ·
  https://www.rfc-editor.org/rfc/rfc6902
- Problem Details, RFC 9457 (July 2023) obsoletes RFC 7807; `application/problem+json`; members
  type, title, status, detail, instance, plus extensions. https://www.rfc-editor.org/rfc/rfc9457
- Idempotency-Key header: IETF draft draft-ietf-httpapi-idempotency-key-header, version -07
  dated 15 Oct 2025 (still a draft as far as found, Oct 2026).
  https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
- Stripe idempotent requests (docs, checked Oct 2026): first result (status + body) saved per key
  and replayed, including 500s; parameters compared and mismatch errors; keys may be pruned after
  at least 24 hours; not saved if validation fails or a concurrent request with the same key is
  running. https://docs.stripe.com/api/idempotent_requests
- AWS Builders' Library, "Making retries safe with idempotent APIs" (Jan 2021): caller-provided
  client request identifier (EC2 ClientToken).
  https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-apis/
- GitHub REST: calendar versions via `X-GitHub-Api-Version`, default 2022-11-28, previous version
  supported at least 24 months; additive changes (new optional params, new response fields) go
  to all versions; removing/renaming fields or adding required params are breaking.
  https://docs.github.com/en/rest/about-the-rest-api/api-versions ·
  https://docs.github.com/en/rest/about-the-rest-api/breaking-changes ·
  https://github.blog/developer-skills/github/to-infinity-and-beyond-enabling-the-future-of-githubs-rest-api-with-api-versioning/ (Nov 2022)
- GitHub: a conditional request answered 304 does not count against the primary rate limit when
  properly authorized. https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api
- Stripe versioning: monthly backward-compatible releases, two major releases a year with breaking
  changes; compatible = new resources, new optional params, new response properties, reordering,
  ID format/length changes. https://docs.stripe.com/api-versions · https://docs.stripe.com/upgrades
- Azure/Microsoft API guidelines (GitHub, living): adding a value to a fixed enum is breaking for
  output; extensible enums are not; LRO = operation that can't finish within about 1 s.
  https://github.com/microsoft/api-guidelines
- Zalando RESTful API guidelines (living): clients must tolerate unknown fields and be prepared
  for new values of extensible enums. https://opensource.zalando.com/restful-api-guidelines/
- Google AIP-151 long-running operations: return an Operation with name, metadata, done, then
  error or response; poll with get. https://google.aip.dev/151
- Deprecation header, RFC 9745 (March 2025). https://www.rfc-editor.org/rfc/rfc9745

## Misconceptions

- "PUT is idempotent, so retrying PUT is always safe." Only if the server implements it that way;
  a PUT that also appends an audit row or sends an email is not.
- "200 with an error body is fine." Clients, proxies and monitors act on status codes.
- "Adding a field is never breaking." Strict deserializers and closed enums break.
- "ETags are for caching." They are also the standard optimistic-concurrency token.
- "PATCH means partial update, done." The format matters: merge patch can't express null or array
  element edits.

## Sources (year)

RFC 9110 (2022), RFC 9111 (2022), RFC 6585 (2012, standard in force), RFC 7396 (2014, standard),
RFC 6902 (2013, standard), RFC 9457 (2023), RFC 9745 (2025), IETF Idempotency-Key draft -07
(2025), Google AIP-154/151 (living, 2026), Kubernetes API concepts and server-side apply docs
(living, 2026), Stripe idempotency and versioning docs (living, 2026), AWS Builders' Library
(2021), GitHub API versions / breaking changes / best practices docs (living, 2026), GitHub blog
(2022), Microsoft API guidelines (living), Zalando guidelines (living).

## Fresher read (2026-11-07, rewrite under the November standard)

Rewritten with a Part 1 ("Understand it") that follows one shop API through a month: a payment
whose response is lost (idempotency key), two editors on one kettle (ETag + If-Match), and a new
order status in an old app (compatibility). New Part 1 diagram: `MentalModel.astro`. Part 1
building blocks, each in four steps: resource and representation (with REST and the five methods),
safe and idempotent methods (with what an RFC is), timeout, idempotency key (with header and UUID),
ETag (with hash and caching), conditional write with If-Match and 412 (with optimistic concurrency
control), backward compatibility (with tolerant reader and enumeration). The old "Why this problem
exists" and "The core idea" sections were folded into Part 1 and "Going deeper"; the AfterTimeout
figure moved to the safe/idempotent section.

New source: RFC 9562 (2024) for the number of possible random UUIDs (2^122, about 5 × 10^36).

Fixed in the fresher read (terms now explained before use, or numbers given an origin):
- REST, RFC, IETF, header, UUID, hash, cache, opaque, precondition, concurrency, collection,
  lifecycle, Location header, proxy, load balancer, audit row, rate limit, database transaction,
  EC2, Internet-Draft, thread, atomic, lock, version column, blind PUT, Kubernetes, ABORTED,
  Content-Type, JSON Pointer path, field mask, retry library, Retry-After, jitter, gateway (502/504),
  URI, stack trace, closed enum and JSON decoder, deprecation, hop, polling, webhook, pagination,
  index, fingerprint, 304 Not Modified, server-side apply, floating point, BIGINT, RFC 3339 and UTC,
  streaming, RPC, gRPC, schema, GraphQL, `sku`.
- Numbers with origins: "one payment in seven" is now 0.9 × 0.15 ≈ 13.5% from the sim defaults;
  "4 payments a second" is one every 250 ms; the 300 ms think time is the sim default; v3 is
  explained as two earlier changes; 0.1 + 0.2 shows its actual result; the JavaScript integer
  limit is compared with BIGINT's maximum (about 9.2 × 10^18); 10:00 in Mumbai is 04:30 UTC
  because Mumbai is UTC+5:30; offset pagination's cost is shown as 100,000 rows read and discarded.
- Removed "64-bit" and "bytes" from places a fresher meets them unexplained.
- Removed repetition: the idempotency-record and non-idempotent-PUT gotchas (now explained once in
  their sections) and the "never 200 with an error" bullet (kept once, as the danger aside).
- Replaced a link to the unwritten locking page with "coming soon"; linked the existing timeouts,
  retries-and-backoff and database-indexing pages.
- Added a "read it like this" paragraph after the two handlers.

The three-sentence explanation a student could give after Part 1 alone: "A REST API has to be
designed for the moments when the client cannot be sure what happened. If a request gets no answer,
the client sends it again with the same idempotency key, and the server recognises the repeat and
returns its first answer instead of doing the work twice. If two people edit the same thing, each
save says 'only if still version v3' so a stale save is refused with 412 instead of erasing the
other change, and to keep old apps working the server only adds to its responses while apps ignore
what they do not recognise."

## Reframe (2026-12-01, standing feedback 17-19)

Split per standing feedback 19: the reframed page would have run past 75 minutes (old page 45 min;
reframed content about 51 + 29 min), and "what the server sends back" stands on its own. Status
codes, Problem Details, changing responses (enums, deprecation), long-running work and pagination
moved to `rest-api-design-responses` (research in `research/rest-api-design-responses.md`), with
the `StatusActions` and `LongRunning` diagrams. This page keeps a map of that part and links to it.

What changed here:
- Part 1 opens with a picture (a warehouse reached through a letter slot) and a mapping table to
  client, server, resource, method, status code and representation; the restaurant slip moved to
  the idempotency-key section, where it is the picture for that mechanism.
- Safe/idempotent building block uses a lamp ("look", "set to on", "flip") before HTTP.
- Each Part 2 mechanism now follows: picture and mapping table, one fixed setup, scenarios that get
  harder with state tables, what the server stores and the steps it runs, a decoded real artefact
  (the HTTP request, the conditional UPDATE), "one thing beginners often confuse", neighbours last
  with a one-line way to remember each, and one sentence to remember.
- Idempotency keys: six scenarios (normal, request lost, answer lost, retry during the first
  attempt, crash between writes with and without a transaction, key reused with a different body),
  then the five server steps.
- Conditional requests: one editor, overlapping editors (blind PUT vs If-Match side by side), two
  saves in the same millisecond (check-then-write vs one conditional UPDATE), then the variants
  (If-Match, If-None-Match: *, 428), then the lock as the neighbour.
- PATCH: all four formats mapped first, then five changes written in merge patch and JSON Patch
  side by side; field mask as the neighbour.
- REST vs RPC vs GraphQL moved from "the obvious fix" to the end (neighbours last).
- Accuracy fix: RFC 9110 does not define PATCH; RFC 5789 does, and calls it neither safe nor
  idempotent. RFC 9110's safe list includes TRACE.

New facts and sources:
- RFC 5789 (2010, standard in force): PATCH is neither safe nor idempotent.
  https://www.rfc-editor.org/rfc/rfc5789
- RFC 9110 §13.1.1 (2022): If-Match uses the strong comparison function, so a weak ETag never
  matches. https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1
- Express 5 application settings (living docs, checked December 2026): `etag` default is `weak`.
  https://expressjs.com/en/5x/api/application
- Google AIP-134 (living, checked December 2026): only fields in the update mask are updated; an
  omitted mask means all populated fields. https://google.aip.dev/134

## Fresher read (2026-12-01)

Read top to bottom as a final-year student. Fixed: "fingerprint" now defined where first used
(scenario 6) and referred back to in the code walk-through; "10% lost, so 1,000 × 0.9" now says
"so 90% arrive" first; "turns the same 135 into double charges" made accurate ("almost all");
"stale" defined in the ETag building block; payment amounts stated as whole rupees in Part 1.

Open items: none.

## Reviewer fixes (2026-12-01)

- Editors sim: setup described in words before it (five fields with four editors: one shared stock
  field plus one per editor; the three sliders and their defaults). "More than half" now has its
  working, from the sim model run headless at the defaults for 30 s of sim time with seeds 1-5:
  blind PUT lost 99 of about 162 (61%), and 56%-64% across the five seeds; If-Match lost 0 with
  115-132 412s; merge PATCH lost 4%-8%.
- Crash while a key is "in progress": described, with a pointer to the idempotency keys page.
- 204 and 422 named where they first appear; scenario 3 now charges at 2 s, matching Part 1.
- "Finer-grained version" taught in the body after the sim.
- Field mask row: the content type is `application/json`, with the mask as an `update_mask`
  parameter (AIP-134).
- Building-block examples now build on the Part 1 walk instead of retelling it; Stripe's key
  behaviour stated once (the retry section); the Stripe bullet left "How real systems do it".

Open items: none.
