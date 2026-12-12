# Style guide

How every page should sound, read and teach.

## Owner's standing feedback: read this first

Uday has reviewed the pages twice. In October 2026 he rejected the first IRCTC Tatkal and proxy
vs load balancer vs gateway pages for being narrative and shallow. In November 2026, after reading
every published page, he found the opposite problem: the pages go too fast. Terms such as
"in flight" and "utilisation" (latency vs throughput), or secrets tables, QR scanners and bytes
(Google Authenticator), arrive before the reader understands the basic idea. Neither a fresher nor
Uday could follow them. The plain sentence "when you scan the QR code, the app saves a secret, and
every 30 seconds it turns that secret and the time into six digits" appeared nowhere on the
Google Authenticator page.

These points combine both rounds. Where an October point conflicted with November, November wins
and the old point has been rewritten here. Every new or rewritten page must meet all of them.

1. **Write for the fresher first.** The reader we must never lose is a final-year student or new
   graduate who knows basic programming, HTTP requests and simple SQL. If they can follow every
   paragraph, the experienced engineer can too, and will skim what they know. Never write a
   paragraph that only an experienced engineer can follow. Still do not explain how products work
   from the user's side (booking a ticket, logging in, scanning a QR code with a phone).
2. **Every page has two parts.** **Part 1, "Understand it"**, explains the whole idea from zero,
   in plain words, with one running example and the simplest picture. A reader who stops there can
   explain the topic to a friend. **Part 2, "How it really works"**, is the depth: mechanisms,
   data structures, numbers, failure modes, production design. Part 2 builds on Part 1 and never
   uses an idea Part 1 or Part 2 has not explained yet.
3. **Technical core, not narrative.** Stories about teams, deadlines, users and screens are
   narrative; cut them. A slow, plain, step-by-step explanation of the mechanism is not narrative;
   it is the core, and it is never cut. The IRCTC page failed in October because it said nothing
   about how the database is locked; the November pages failed because they said it too fast.
4. **Fact checks are not content.** Listing public facts and rules is not an explanation. Cite facts
   inline where they shape the design; never spend a section on them.
5. **Two openings.** The page opens with a question a fresher can understand and wants answered,
   and answers it in plain words within the first screen. The sharp "I never asked myself that"
   question for experienced readers opens Part 2, not the page.
6. **Say each thing once.** Do not re-explain a term or mechanism in a later section; build on it.
   A plain-words version in Part 1 and its precise version in Part 2 are not repetition, as long
   as Part 2 adds the precision and does not restate the plain version.
7. **Length follows understanding.** There is no reading-time target. A page takes as long as it
   needs to explain its topic to a fresher without padding: usually 40–60 minutes, 75 at most.
   Past that, split it into a basics page and a deep-dive page. Never cut an explanation to save
   minutes; cut stories, extra examples and extra gotchas first (see "Length").
8. **Simulations must be worth looking at.** A sim that walks through the steps of a flow (the
   booking steps, a request passing boxes) is not worth building. Sims show mechanisms the reader
   cannot see in a diagram: contention, races, allocation, imbalance, queues, retries multiplying.
   The reader changes an input and sees the outcome change.
9. **No information older than 2020** (see "Accuracy").
10. **Comparison pages follow the same rules.** Compare what each concept can see and decide, and
   how they behave differently under load, not feature lists. Part 1 still explains each concept
   in plain words first.
11. **Every new concept gets four steps, in this order** (see "Introducing a new concept"): what it
   is in one plain sentence, why it exists, a worked example with real numbers, and only then the
   technical version. One new idea per paragraph. No sentence uses two terms that have not been
   explained yet.
12. **A fresher read before publishing.** Read the finished page as a final-year student who knows
   only what "Who we write for" lists. Mark every sentence where that reader would stop and
   ask "what does that mean?" or "why?", and fix every one (see "The fresher read").

13. **Never make the reader do maths** (November 2026, after the "where the other 839 go" tagline).
   The page does every calculation for the reader, in words, step by step (see "Numbers without
   maths for the reader").
14. **The author reads the whole page as a normal reader before publishing**, top to bottom, every
   word, on the built page, and fixes what a reader would trip on. Agent reports, checklists and
   a passing build are not a substitute (see "The publishing read").
15. **Refresh school maths before using it** (November 2026, for the AI pages). Never assume the
   reader remembers what a vector, a probability or a logarithm is. They met it in school, years
   ago; give a short refresher with tiny numbers before the page leans on it (see "Maths
   refreshers").

16. **Fit the page to the topic, not to the template** (November 2026). A simulation, many
   diagrams and a long Part 2 deep dive are not required on every page. If a topic is small
   enough that a fresher understands it fully without them, skip the sim, keep only the diagrams
   that teach something, and keep Part 2 short or drop sections that would only be padding. Say
   in the final report what was skipped and why. Part 1, the four steps for every new concept and
   the fresher read are still required on every page.

17. **Teach a mechanism the way a good tutor does** (December 2026, learned from an explanation
   of the leaky bucket that Uday found easy to follow). For every mechanism, algorithm or
   setting:
   - **Picture first, then map it.** Open with one everyday picture and build the explanation on
     it, not as a side note at the end. Then give a small table that maps each part of the picture
     to the real thing (water poured in = incoming requests, the hole = requests handled at a
     fixed rate, overflow = rejected with 429).
   - **One small setup, scenarios that get harder.** Fix tiny numbers once (a bucket of 5 that
     drains 2 a second). Then run scenarios that change one thing each: the normal case where
     nothing happens, the edge case, then going over the edge. Show the state after every step
     in a table.
   - **Why it matters before how it works.** Show the system without the mechanism and with it.
     Only then show what the code stores and the steps it runs on each request.
   - **Name the confusion out loud.** Say "this does not mean X; it means Y", or give a "one
     thing beginners often confuse" paragraph. Correct the wrong idea directly.
   - **Neighbours come last.** Never explain a concept through one the reader has not learned yet
     ("the token bucket upside down"). When several algorithms or variants exist, list them all
     in one map first, teach them from the one the reader already knows to the cleverest, and
     compare neighbours only once both are understood. End the comparison with a one-line way to
     remember each.
   - **Start from what the reader already uses.** If a real tool or config is common (an nginx
     setting, a Python call), decode it line by line in a table.
   - **Same input, two settings.** To show what a setting changes, run the same input through
     both settings and put the results side by side.
   - **Answer the question the reader would ask next.** Each section follows from the doubt the
     previous one leaves ("so why is it still limiting?", "what happens when the client stops?").
   - **End with one sentence to remember.**
18. **Anything Uday shares is for learning, not copying** (December 2026). A link, an explanation
   or an example he sends shows a way of explaining he wants on every page. Learn the pattern and
   apply it everywhere; do not paste its content into the page it happened to be about. If the
   lesson is new, add it to this list so later sessions keep it.
19. **Split a long page into a main page and a sub-page** (December 2026). When a page passes 75
   minutes, or one part (such as "the algorithms, one by one") stands on its own, move that part
   to a sub-page. A sub-page is an ordinary topic page in the same track folder, slug
   `<parent-slug>-<part>` (for example `rate-limiting-algorithms`), with its own row in
   `CURRICULUM.md` straight after the parent and a `sidebar.order` straight after the parent's.
   Its first prerequisite is the parent. The parent keeps a short plain-words summary of the part
   (the map, not the detail) and links to the sub-page at that point; the sub-page does not
   repeat the parent's Part 1. Never split into thin pages: each sub-page must be a full lesson.
20. **"Design X" case studies follow one four-step flow** (December 2026, after studying a public
   set of system design interview notes; see `research/system-design-notes-inspiration.md`). Every
   "Design a ..." page walks the same four steps, in this order, so a reader who finishes one knows
   how to start the next:
   1. **Understand the problem and fix the scope.** What the system must do (features), what it
      must keep true (speed, availability, consistency) and what it must not try to do. Then the
      numbers: users, requests a second, storage, with the working shown (link to the
      back-of-the-envelope page, do not re-teach it).
   2. **A first, simple design.** The few boxes, the API, the data it stores, and the main flow
      traced end to end with one concrete request. Start from the version a fresher would draw.
   3. **Deep dive on the hard parts.** One section per hard part, each a full tutor-style
      mechanism (feedback 17). The building-block ideas (consistent hashing, quorums, fan-out ...)
      live on their own topic pages: link to them, say in two lines what they give this design,
      and do not re-teach them here.
   4. **When it breaks and what we would change.** Failures, bottlenecks, scaling the numbers up
      ten times, and the trade-offs we chose.
   Each building-block page ends with a "Used in" line naming the case studies that use it, and
   each case study opens its deep dive with the list of building blocks it needs, so the site reads
   as parts first, then the designs that combine them.
21. **Outside notes and books are for ideas, not wording** (December 2026). When a repo, book or
   course is shared (for example condensed notes of an interview book), take only its topic list
   and its order of ideas. Never copy sentences, diagrams or numbers from it; rebuild every
   explanation from primary sources in our own words, and credit those sources (rule 5 in
   `CLAUDE.md`). Record what was learned, and which topics it added, in `research/`.

No published page meets the November standard yet. Every page published before November 2026 will
be rewritten with `/add-topic --update`, one page per session, starting with Google Authenticator
(the pilot) and then latency vs throughput. The first page Uday approves under these rules becomes
the reference.

## Who we write for

- Write for a final-year CS student or a new graduate. Engineers with 6–8 years of experience read
  the site too; they skim Part 1 and read Part 2. Both must find every paragraph worth it.
- Many read on phones. Many speak English as a second language.
- Assume they know: Python or JavaScript, HTTP requests and status codes, SQL tables and basic
  queries, what a server and a database are, and how everyday products work from the user's side.
  Never explain those.
- Everything else gets explained before it is used, even if "every engineer knows it": queues,
  threads, hashing, encryption keys, bits and bytes, percentiles, locks, transactions, time zones
  and Unix time, caches, protocols. If unsure, explain it; a reader who knows it loses ten seconds,
  a reader who doesn't loses the page.
- School maths is not on the "assume they know" list. Vectors, probabilities, percentages of
  percentages, powers, logarithms and averages get a short refresher the first time a page uses
  them (see "Maths refreshers").

## The voice: a senior engineer mentoring a junior

Picture an engineer with 25+ years behind them. They built systems through the early web, the move
to cloud, mobile scale and now AI. They have been paged at 3 AM, caused outages and fixed them.
They are patient, they enjoy teaching, and they never make you feel stupid.

- Talk to "you". Use "we" when walking through a design together.
- Explain why before how. Every mechanism exists because something hurt.
- Explain at the pace of someone sitting next to the reader: one step, check it landed, next step.
  If a step needs two new ideas, it is two steps.
- Share judgment, not only facts: "In practice I'd start with X, because…",
  "This is the part people get wrong."
- Be honest about trade-offs and uncertainty. There are no silver bullets.
- Warm, with an occasional dry line of humour. Never a joke at the reader's expense.
  No memes, no emoji in body text.
- Experience-flavoured wisdom is written as general truth ("Teams usually discover…",
  "A classic outage pattern is…"). Never invent first-person anecdotes or fake incidents at real
  companies. Illustrative examples are clearly illustrative ("Imagine…"). Real incidents only when
  sourced, with a link to the public postmortem.

## The opening

The first screen decides whether the reader stays. It does two things:

1. **A question the fresher understands and wants answered** (2–4 sentences). It may be
   surprising, but it uses only words the reader already knows.
   - Good: "Your phone is in airplane mode, yet the six digits in Google Authenticator are exactly
     what the bank's server expects. The phone and the server have not talked since you scanned
     a QR code months ago. How do they agree?"
   - Good: "A server that is 90% busy is not 10% away from trouble. It is already making most
     requests wait several times longer than they need. Why?"
   - Bad: a question that needs the page to understand it ("Why does a ±1 step window with drift
     tracking double the valid codes?"). That question belongs at the start of Part 2.
   - Bad: a paragraph about a team, a deadline or what a user sees on the screen.
2. **The answer in plain words**, right after: the first paragraphs of "The idea in plain words"
   (Part 1). The reader should know the gist before the first scroll.

## The title line, tagline and description

The tagline under the title and the `description` (shown in search results and link previews) are
the first words anyone reads, before the opening. They follow the fresher rule more strictly than
anything else on the page:

- One plain sentence saying what the page explains, in words a fresher already knows.
- No riddles, no wordplay, no hidden reference to a number explained later in the page.
- No arithmetic the reader has to do. "Your connection could download the page in a thousandth of
  a second" works; "a 1 Gbit/s line does not download 100 KB in a millisecond" makes the reader
  convert units before they understand the claim.
- Bad: "Here is where the other 839 go." Good: "What happens between pressing Enter and seeing the
  page, and why distance, not your internet speed, decides how long it takes."

The same goes for the opening question: give the reader the conclusion in plain words ("almost a
full second"), and show the exact numbers and the arithmetic afterwards, in Part 1.

## Part 1: "Understand it"

Part 1 is a short page of its own. It contains:

- **The question** (above).
- **The idea in plain words.** The whole story from start to finish, told with one running example
  (one user, one request, one code, one berth) and real numbers. No jargon: if a term is needed,
  it is introduced with the four steps below. The mental-model diagram goes here: the simplest
  picture of the idea, a handful of boxes, no internals (`visuals.md`).
- **The building blocks**, if the plain story needs them: each concept the rest of the page relies
  on, introduced with the four steps. For Google Authenticator: a shared secret, a one-way
  function, Unix time. For latency vs throughput: latency, throughput, a queue, "in flight",
  utilisation.
- **If you stop here**: a `:::tip[If you stop here]` aside with 3–5 bullets a fresher could repeat
  to a friend. It closes Part 1.

Part 1 usually takes 8–15 minutes. It does not cover edge cases, numbers from production,
variants or failure modes; those are Part 2.

## Part 2: "How it really works"

Part 2 opens with a heading such as "Going deeper" and the sharp question for experienced readers
(2–4 sentences): the hard problem the rest of the page answers. Then the template's deep sections
in order. Part 2 can use every term Part 1 explained, and introduces every new one with the four
steps.

## Introducing a new concept

Every algorithm, data structure, protocol detail or term that is not on the "assume they know"
list gets four steps, in this order, before it is used:

1. **What it is**, in one plain sentence, without other new terms.
2. **Why it exists**: the problem it solves, in one or two sentences.
3. **A worked example with real numbers**, small enough to follow in your head.
4. **The technical version**: the precise definition, the formula, the code, the byte layout.

Example, for HMAC on the Google Authenticator page:
1. "An HMAC is a fingerprint of a message that only someone holding a secret key can produce."
2. "The server needs to check that six digits came from your phone's secret, without the secret
   ever travelling. A plain fingerprint would not do: anyone can fingerprint the number 42."
3. "With key K, the HMAC of the time-slot number 59,798,724 is 20 bytes that look random. Change
   the slot to 59,798,725 and all 20 bytes change. Without K you cannot produce either."
4. Then the RFC detail: SHA-1, 8-byte counter, dynamic truncation, with a diagram.

Further rules:

- One new idea per paragraph. If a paragraph introduces two, split it.
- No sentence uses two terms that have not been explained yet.
- Expand every abbreviation on first use and explain it (HMAC, KMS, NTP, P99).
- Bits, bytes, hex and binary are building blocks too. Before any byte-level diagram, say what a
  byte is, what hex notation is and why we are looking at bytes at all. Byte-level detail comes
  only after the plain version, and only when it teaches something.
- When a section uses a number (80% utilisation, 3 valid codes, 90 seconds), show where the number
  comes from before using it.

## Numbers without maths for the reader

A reader should never have to stop and calculate to follow a sentence.

- **State the result in plain words first, then show how it was worked out.** "The line could carry
  the whole page in under a thousandth of a second. Here is why: 1 Gbit/s is 125 MB every second, so
  100 KB takes 100 ÷ 125,000 of a second, which is 0.0008 s, or 0.8 ms."
- **Never leave a conversion to the reader.** Bits to bytes, Gbit/s to MB/s, milliseconds to
  seconds, percentages to fractions: write each step out the first time it appears on the page.
- **Every number the page derives shows its working,** one operation per step, with units on every
  number. "5 × 150 = 750 ms", not "five round trips, so 750 ms".
- **No hidden numbers.** A sentence must not depend on a number the reader would have to remember
  from elsewhere or work out ("the other 839", "a fifth of a request").
- **Formulas come after a worked example, never before.** Name every symbol in words next to the
  formula ("S, the time one request needs"). After the formula, plug in the running example's
  numbers and show the result.
- **Prefer comparisons a reader can feel** ("a thousand times smaller", "almost a full second") to
  raw figures when the point is the size, and give the exact figure after.
- **Tables of numbers get one sentence saying what to notice.** The reader should not have to compare
  rows to find the point.

## Maths refreshers

AI pages lean on maths most readers last saw in school. Assume they have forgotten it. Before a
page uses any of the ideas below, it gives a short refresher: two to five sentences in plain words
with one tiny worked example, as a building block in Part 1 or a short paragraph right before the
first use in Part 2. A reader who remembers loses ten seconds; one who doesn't can now follow.

Refresh these the first time a page uses them:

- **Vector:** a list of numbers, such as [2, 5]. Show it as an arrow or a point on a grid first.
- **Dot product:** multiply matching numbers and add: [1, 2] · [3, 4] = 1 × 3 + 2 × 4 = 3 + 8 = 11.
- **Length of a vector and cosine similarity:** how far the arrow reaches, and how close two arrows
  point in the same direction, worked with 2- or 3-number vectors.
- **Matrix:** a grid of numbers; multiplying one by a vector, worked on a 2 × 2 example.
- **Probability:** a number from 0 to 1 for how likely something is; the chances of all outcomes
  add up to 1. Show it with counts first (3 out of 10 = 0.3 = 30%).
- **Average (mean) and weighted average.**
- **Powers and exponentials** (2³ = 2 × 2 × 2 = 8, and what e is, roughly 2.718), before softmax.
- **Logarithms:** "how many times do I multiply 10 to get this number?" (log₁₀ 1,000 = 3), before
  BM25, perplexity or cross-entropy.
- **Gradient or slope:** which way and how steeply a value changes, before training or gradient
  descent.
- **Bits and precision:** what 16 bits or 4 bits can store, before quantization.

How to write them:

- **Tiny first, real size after.** Work every idea on toy numbers (a 3-number vector, a 3-word
  sentence, a 2 × 2 matrix). Only then say what the real size is (embeddings have 768 or 1,536
  numbers; a model has 8 billion weights) and what changes at that size.
- **Never a formula first.** Softmax, cosine similarity, attention, BM25 and LoRA's matrix sizes are
  each worked by hand on the running example's numbers before the formula appears, and every
  symbol is named in words next to it ("Numbers without maths for the reader" applies in full).
- **A picture when the idea is spatial.** Vectors, angles and nearest neighbours get a small
  diagram with two or three arrows on a grid.
- **Refresh once per page, then use it.** Later sections build on the refresher instead of
  repeating it. Another page may link back, but each page must stand alone, so it refreshes the
  maths it needs again in a sentence or two.

## Say each thing once, without padding

- Say each thing once, in the section that owns it. Later sections build on it or link back.
- No sections whose only job is to restate: recap is bullets, not prose.
- Do not explain how products work from the user's side or what is on the "assume they know" list.
  Everything else is not obvious: explain it.
- Never pad: no filler sentences, no stories that carry no mechanism, no third example that teaches
  nothing new. Slow is not padding; vague is.

## The shape of every explanation: left, right, then centre

Before landing on the answer, walk around it:

- **Left — the world before.** What problem exists, who feels it, what it costs.
- **Right — the neighbours.** What people try first and why it breaks. Which nearby concepts it gets
  confused with, and how they differ.
- **Centre — the core.** The key idea in plain words, then real depth.
- **Forward — what's next.** What this unlocks and which topic to read after it.

Part 1 walks this shape quickly, in plain words; Part 2 walks it again in depth for each mechanism:
intuition → how it works step by step → worked example with real numbers → where it breaks → when to pick it.

## Clarity rules

- Short paragraphs of 2–4 sentences. A heading, visual or code block at least every ~400 words.
- Plain words over clever ones. Avoid idioms and slang that don't translate ("ballpark",
  "out of the park", "low-hanging fruit").
- Define every term the first time it appears: **bold** the term, then the four steps above. Link
  to its own page if one exists, but still explain it enough for this page.
- Use concrete numbers: "a bucket of 10 tokens refilling at 5 per second", not "some tokens".
- An everyday analogy whenever it makes a new idea easier to picture, and then say where it stops
  working. Examples should be familiar worldwide. Indian everyday examples (UPI payments, Tatkal
  ticket rush, festival sale traffic, toll plazas, dabbawalas) are welcome where they fit naturally.
- Never write "simply", "just", "obviously", "trivially" or "easy". They make a struggling reader
  feel bad.
- Prose for reasoning. Lists for steps, options and checklists. Tables for comparing 3+ options.
- Every visual gets a sentence before it (what to look at) and after it (what you just saw).
- Page titles in Title Case. Headings in sentence case. Code identifiers in backticks.
  Units: ms, s, MB, req/s.

## Asides (Starlight syntax)

- `:::tip[Title]` practical advice
- `:::caution[Title]` common mistakes
- `:::danger[Title]` things that cause outages, data loss or security holes
- `:::note[From the trenches]` experience-flavoured judgment

About one aside per 500 words. More than that and they stop being noticed.

## Code

- Python 3.11+ and modern JavaScript (Node 20+, ES modules). Standard library first. If a
  dependency is needed, name it and say why.
- Progression: naive → correct → production-shaped. Show the naive version actually failing
  (a test, a printed result, a race reproduced).
- Real contexts, not foo/bar: a FastAPI or Flask endpoint, an Express middleware, a worker loop,
  a Redis Lua script, an nginx config.
- Readable over clever: descriptive names, comments that explain why, type hints in Python,
  JSDoc where it helps.
- On the page, keep each snippet under ~60 lines. The full version lives in `examples/<slug>/` and
  is linked from the page.
- Every snippet was run. Show expected output in a comment or an output block.
- Python and JavaScript always appear side by side in synced tabs:
  `<Tabs syncKey="lang">` with `<TabItem label="Python">` and `<TabItem label="JavaScript">`.
  Config files (nginx, YAML, SQL) can appear on their own.
- Never include real secrets, keys, tokens or internal URLs.

## Accuracy

- **No information older than 2020.** Every source, fact, number, incident, benchmark and
  default on a page must come from material published in 2020 or later. If the only source for a
  claim is older, find a 2020+ source that confirms it is still true, or leave the claim out. The
  one exception is a standard that is still the current normative version (for example RFC 768,
  UDP, 1980): cite it, but only for what the standard says, never for numbers or behaviour in the
  wild. Write the year next to every source in Further reading so the rule can be checked.
- **Famous history may stay, labelled as history** (owner's decision, November 2026). A defining
  incident, paper or post from before 2020 that the field still refers to by name (the 2016 Dyn
  outage, DigiNotar, BREACH, Jacobson's 1988 congestion paper, the 2018 GitHub memcached attack)
  may be cited as history: give its year in the sentence ("In 2016…"), mark it "(YEAR, kept as
  history)" or with its year in Further reading, and never use it for a current number, default
  or behaviour. Lesser-known pre-2020 sources still follow the 2020 rule.
- Anything that can change (spec versions, product limits, defaults, prices) carries
  "as of <Month YYYY>" and a source link.
- Prefer primary sources: RFCs, specs, official docs, original papers.
- If sources disagree, say so and explain why.
- No invented statistics. If a number is only illustrative, say so.
- Case studies of real systems: most companies publish little about their internals. Source every
  claim about the real system, and label everything else as a design for a system like it
  ("one way to build this is…"). Never present a guess as the company's actual design.

## Originality

- Research widely, then write in your own words and your own structure.
- No copied sentences, diagrams or code. Quote only when exact wording matters: under 15 words,
  attributed.
- Every source used appears in Further reading, with one line on what it's good for.

## Length

The "min read" in the page header counts about 220 words a minute plus about 20 lines of code a
minute. Length follows what a fresher needs to understand the topic, not a target:

| Page shape | Part 1 | Whole page, usual | Hard maximum | Code shown on the page |
|---|---|---|---|---|
| Single topic (`template.mdx`) | 8–15 min | 40–60 min | 75 min | at most ~150 lines |
| Comparison (`template-compare.mdx`) | 8–15 min | 35–50 min | 60 min | at most ~100 lines |
| Case study (`template-case-study.mdx`) | 8–15 min | 45–65 min | 75 min | at most ~150 lines |
| Build project (`template-build.mdx`) | 8–12 min | 35–55 min | 70 min | at most ~250 lines |

- Past the hard maximum, split: a basics page (Part 1 plus the first mechanisms) and a deep-dive
  page, linked to each other. Never squeeze explanations to stay under it.
- Under the usual range is fine for a small topic, as long as the fresher read passes.
- Section word counts in the templates are guides, not ceilings for explanation.
- Everything on the page counts, including `<details>` answers and asides.
- When a page runs long, cut in this order: narrative, a fourth or fifth real-world example, extra
  gotchas, interview material that repeats the page, code that the `examples/` folder already
  holds. Never cut: Part 1, the four steps for a concept, worked examples with numbers, the core
  mechanisms, the failure cases.

## The publishing read

The last step before a page goes to `develop` or `main`, done by the author who publishes it (the
main session, not a helper agent that wrote the page):

1. Build the site and open the built page, or read the `.mdx` from the first line of frontmatter to
   the last line of Further reading. Read the title, the tagline and the description first, as a
   person landing from a search result would.
2. Read every word in order, as a normal reader with the background in "Who we write for". Do not
   skim sections because they looked fine before.
3. Stop at every sentence where that reader would have to calculate, convert, guess a term, look
   back for a number, or decode a figure. Fix it, then continue.
4. Only then publish. If the page was written by a helper agent, its report is a summary of what it
   did, never evidence that the page reads well.

## The fresher read

Before publishing, read the finished page as a final-year student who knows only what "Who we
write for" lists, top to bottom, without skipping. If you can, give this job to a fresh agent with
none of the research in its context. List in `research/<slug>.md`:

- every sentence where that reader would ask "what does this word mean?";
- every place a number or claim appears without where it comes from;
- every diagram they would not understand from its caption and the sentence before it;
- every jump where a step is missing ("so the server accepts it" — why?).
- every maths idea (vector, probability, logarithm, matrix…) used without a refresher first.

Fix every item, then read again until the list is empty. Also check: can the reader, after Part 1
alone, explain the idea in three sentences to a friend? If not, Part 1 is not done.
