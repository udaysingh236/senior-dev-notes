# Research: REST API responses

Slug: `networking/rest-api-design-responses` · single topic, sub-page of `rest-api-design`
(standing feedback 19) · split out 2026-12-01.

The facts on this page come from the parent's research (`research/rest-api-design.md`, sources
2020 or later or standards in force). Sources used here:

- RFC 9110 (2022, standard): status codes (§15), 202 Accepted, Retry-After as seconds or an
  HTTP date (§10.2.3). https://www.rfc-editor.org/rfc/rfc9110
- RFC 6585 (2012, standard in force): 429 Too Many Requests, may include Retry-After.
  https://www.rfc-editor.org/rfc/rfc6585
- RFC 9457 (2023): Problem Details, members type/title/status/detail/instance plus extension
  members; replaces RFC 7807. https://www.rfc-editor.org/rfc/rfc9457
- RFC 9745 (March 2025): Deprecation header. https://www.rfc-editor.org/rfc/rfc9745
- RFC 3339 (standard in force): timestamps with offsets. https://www.rfc-editor.org/rfc/rfc3339
- Microsoft API guidelines (living): adding a value to a fixed enum is breaking for output;
  extensible enums; long-running operations for work that cannot finish in about 1 s.
  https://github.com/microsoft/api-guidelines
- Zalando guidelines (living): clients prepared for unknown enum values.
  https://opensource.zalando.com/restful-api-guidelines/
- GitHub API versions and breaking changes (living, checked October 2026); 2022 blog post.
- Stripe API versions (living, checked October 2026).
- Google AIP-151 (living): Operation with name, metadata, done, error or response.
  https://google.aip.dev/151
- MDN Number.MAX_SAFE_INTEGER (living).

Illustrative, labelled as such on the page: the 30-second gateway timeout and the 40-second export
in the long-running section. The pagination scenarios and the status-code comparison are produced
by `examples/rest-api-design-responses/` (run 2026-12-01, Python 3.13 and Node 22.23).

Diagrams: new `MentalModel.astro` (four responses, four next steps); `StatusActions.astro` and
`LongRunning.astro` moved from the parent's folder. No sim: the mechanisms here (a client's
decision, a decoder, a page boundary) are shown fully by the scenario tables and the runnable demo
(standing feedback 16).

## Fresher read (2026-12-01)

Read top to bottom as a final-year student. Fixed: "gateway" was used in Part 1 before it was
explained (now defined with "hop" in the operation building block, and Part 2 refers back);
paise written as 119,900 rather than in lakh notation; the money gotcha says why the parent's
examples use whole rupees.

Open items: none.

## Reviewer fixes (2026-12-01)

- A table of every status code the page uses, with a one-line plain meaning, before the figure;
  "404 not 403" explained with an enumeration example.
- The 504-on-POST row says how to check (`GET /payments?order=9001`) and the limit of that check.
- The two-column index `(customer_id, id)` explained with a phone-book picture and the 9005 example.
- The Python and JavaScript snippets now show the `Status` enum and `STATUSES` list (example file
  re-run; output unchanged).
- Repetition cut: "504 on POST without a key" kept in the table, the 502/504 bullet and Check
  yourself; the Microsoft/Zalando enum rule and AIP-151 each kept once.

Open items: none.
