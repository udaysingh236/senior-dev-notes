# How an LLM writes: runnable examples

The code behind the snippets on the
[How an LLM writes: one token at a time](https://seniordevnotes.in/ai-engineering/how-llms-generate-text/) page.
Python 3.11+ and Node 20+, standard library only, nothing to install.

| File | What it shows |
|---|---|
| `python/toy_model.py` / `js/toy-model.mjs` | A tiny stand-in for a model: scores for the next token, keyed by the last token, plus a seeded random generator shared by both languages |
| `python/next_token.py` / `js/next-token.mjs` | Softmax at temperatures 0.5, 1 and 2 for the scores 5, 3, 2, 1; greedy choice; 1,000 weighted draws |
| `python/generate.py` / `js/generate.mjs` | The generation loop as a stream (a generator): greedy falls into a repeating loop and hits `max_tokens`; sampling ends with `end_turn`; a stop sequence ends with `stop_sequence`; work counted with and without a KV cache |

## Run

```bash
cd python && python next_token.py && python generate.py
cd ../js && node next-token.mjs && node generate.mjs
```

Each Python/JavaScript pair prints identical output.

Tested on 2026-12-15 with Python 3.13 and Node 22.23.5 on Linux.
