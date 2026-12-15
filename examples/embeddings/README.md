# Embeddings: runnable examples

The code behind the snippets on the
[Embeddings: meaning as numbers](https://seniordevnotes.in/ai-engineering/embeddings/) page.
Python 3.11+ and Node 20+, standard library only, nothing to install, no API key.

| File | What it shows |
|---|---|
| `python/similarity.py` / `js/similarity.mjs` | Five support messages with hand-picked 3-number vectors. Shared words cannot tell them apart; cosine similarity can. After normalizing, the dot product equals cosine and distance gives the same order |
| `python/contrastive.py` / `js/contrastive.mjs` | A tiny embedding model (2-number word vectors, mean pooling) trained with contrastive learning on 4 pairs of sentences, once with in-batch negatives and once without. Without negatives, everything crowds together |
| `python/compress.py` / `js/compress.mjs` | Storage for 1 million 1,536-number vectors as float32, int8 and binary, and what int8 and binary do to similarity scores |

## Run

```bash
cd python && python similarity.py && python contrastive.py && python compress.py
cd ../js && node similarity.mjs && node contrastive.mjs && node compress.mjs
```

Each Python/JavaScript pair prints identical output.

Tested on 2026-12-15 with Python 3.13 and Node 22.23.5 on Linux.
