# Research: Embeddings, meaning as numbers

Researched 2026-12-15. Page: `src/content/docs/ai-engineering/embeddings.mdx`.

Scope boundaries with neighbouring pages (all outlines as of today):
- `embedding-models`: choosing a model, MTEB leaderboard, Matryoshka in depth, re-embedding. This
  page only names them and links.
- `vector-databases`: nearest-neighbour search at scale, HNSW, IVF, filters. This page only shows
  that brute force is one dot product per stored vector, and links.
- `hybrid-search`: BM25 and fusion. This page only shows where embeddings miss exact terms.
- `semantic-caching`: thresholds on similarity for caching answers.
- `transformers-and-attention`: what happens inside the model between token embeddings and output.

## Key facts (with sources)

- OpenAI `text-embedding-3-small` returns 1,536 numbers by default, `text-embedding-3-large` 3,072.
  A `dimensions` parameter shortens them. Outputs are normalised to length 1, so cosine
  similarity equals the dot product and cosine and Euclidean distance give the same ranking.
  If you shorten vectors yourself, normalise them again. (OpenAI embeddings guide and FAQ, read
  Dec 2026: https://developers.openai.com/api/docs/guides/embeddings,
  https://help.openai.com/en/articles/6824809-embeddings-faq)
- Price: text-embedding-3-small about $0.02 per million input tokens, 3-large $0.13; input limit
  8,191 tokens. (OpenAI model page, read Dec 2026:
  https://developers.openai.com/api/docs/models/text-embedding-3-small)
- January 2024 launch: MTEB average ada-002 61.0, 3-small 62.3, 3-large 64.6. 3-large shortened to
  256 numbers scores 62.0, still above ada-002 at 1,536. Shortening works because of Matryoshka
  representation learning. (OpenAI, "New embedding models and API updates", Jan 2024:
  https://openai.com/blog/new-embedding-models-and-api-updates)
- Neelakantan et al. 2022 (OpenAI), "Text and code embeddings by contrastive pre-training": pairs
  of related texts; for a batch of M pairs, the other M − 1 texts are negatives; the M × M score
  grid has positives on the diagonal; cross-entropy over rows and columns; batch size 12,288 for
  the smallest model; large batches matter. (https://arxiv.org/abs/2201.10005)
- SimCSE (Gao, Yao, Chen, EMNLP 2021): contrastive learning for sentence embeddings; unsupervised
  version uses the same sentence twice with different dropout as the positive pair; in-batch
  negatives; removing dropout collapses the representation; raw pretrained embeddings are
  anisotropic (crowded into a narrow cone) and contrastive training spreads them out (uniformity).
  (https://arxiv.org/abs/2104.08821)
- Sentence Transformers `all-MiniLM-L6-v2`: 384 numbers, about 22 million weights, inputs longer
  than 256 word pieces are truncated, fine-tuned with a contrastive objective on about 1 billion
  sentence pairs, batch 1,024. (Model card, read Dec 2026:
  https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
- Sentence Transformers docs: mean pooling of token vectors into one sentence vector;
  MultipleNegativesRankingLoss = in-batch negatives. (https://sbert.net, read Dec 2026)
- E5 (Wang et al. 2022, "Text embeddings by weakly-supervised contrastive pre-training"):
  inputs must start with "query: " or "passage: "; trained on about 270 million text pairs (CCPairs).
  (https://arxiv.org/abs/2212.03533)
- Matryoshka representation learning (Kusupati et al., NeurIPS 2022): train so the first k
  numbers are themselves a usable embedding. (https://arxiv.org/abs/2205.13147)
- CLIP (Radford et al., 2021): images and text embedded in one shared space by contrastive
  learning on 400 million image-caption pairs. (https://arxiv.org/abs/2103.00020)
- MTEB (Muennighoff et al., EACL 2023): benchmark of 8 task types (retrieval, clustering,
  classification, ...) over 58 datasets; no single model wins every task.
  (https://arxiv.org/abs/2210.07316)
- Hugging Face, "Binary and scalar embedding quantization" (March 2024): int8 = 4× smaller;
  binary = 32× smaller (1 bit per number); binary keeps about 92.5% of retrieval quality without
  rescoring, about 96% with rescoring; 25–45× faster search.
  (https://huggingface.co/blog/embedding-quantization)
- NevIR (Weller, Lawrie, Van Durme, EACL 2024): 2,556 pairs of documents that differ only by a
  negation; bi-encoders (embedding models) do worst, cross-encoders best; most models near random
  on the paired task. (https://arxiv.org/abs/2305.07614)
- Steck, Ekanadham, Kallus (Netflix, 2024), "Is cosine-similarity of embeddings really about
  similarity?": for some models trained with dot products, cosine scores can be arbitrary, because
  rescaling dimensions leaves training unchanged; use the similarity the model was trained with.
  (https://arxiv.org/abs/2403.05440)
- Nissim, van Noord, van der Goot (Computational Linguistics, 2020): the famous word-analogy
  results ("man is to doctor as woman is to nurse") were partly an artefact of code that forbids
  returning the input word; analogies are a poor measuring tool.
  (https://aclanthology.org/2020.cl-2.7)
- Llama 3 8B: vocabulary 128,256 tokens, model width 4,096 → token embedding table of
  128,256 × 4,096 = 525,336,576 numbers, about 1.05 GB at 2 bytes. (Meta, Llama 3 paper, 2024:
  https://arxiv.org/abs/2407.21783)

## Real numbers used on the page

- Toy 3-number vectors for five support messages (illustrative, hand-picked, labelled as such).
- 1,000,000 chunks × 1,536 numbers × 4 bytes = 6,144,000,000 bytes ≈ 6.1 GB (float32);
  int8: 1.5 GB; binary: 1,536 ÷ 8 = 192 bytes each → 192 MB.
- Brute force: 1,000,000 × 1,536 = 1.536 billion multiply-adds per query.
- Llama 3 8B token table: 525 million numbers, about 1 GB.

## Misconceptions

- "Each dimension means something (dimension 3 = money)." Only in our toy example; real
  dimensions have no names and meaning is spread over all of them.
- "Similarity 0.8 means 80% the same." Scores are only comparable within one model; each model
  has its own typical range.
- "Similar = relevant/true." Embeddings measure topic closeness; a question and its negation sit
  close; a question can be closer to another question than to its answer.
- "You can mix vectors from two models." No; every model has its own space; switching models means
  re-embedding everything.
- "king − man + woman = queen proves embeddings understand." Pre-2020 word2vec history; the clean
  results relied on excluding the input words (Nissim et al. 2020).
- "Token embeddings in an LLM are the same as embedding-API vectors." Related idea, different
  object: per-token lookup vs one vector per text trained for similarity.

## How explainers structure it, and what they leave out

- Most explainers (vendor blogs, intro videos) start with king − man + woman = queen on word2vec,
  then jump to "use an API and a vector DB". They skip how the model learned closeness
  (contrastive learning with negatives), why negatives are needed (collapse), and how a vector
  for a whole text is made from token vectors.
- Vendor docs explain cosine but not why cosine = dot product for normalised vectors, nor when
  they differ.
- Few say where embeddings fail (negation, exact IDs, truncation) with sources.
Our angle: one running example (five support messages), the contrastive training mechanism with a
sim that shows collapse without negatives, and the failure cases.

## Fresher read (list must be empty before publishing)

Done by the publishing session on 2026-12-15 (whole page, top to bottom). Fixed: an unsourced 0.95
negation score, a code claim about the quantization example that was not on the page (now a table),
the temperature explanation (now worked with numbers), an undefined "precision/recall" and "SKU", the
interview storage estimate (working added), and the log refresher before InfoNCE. Remaining: none.

## Sources for Further reading

Listed in the page's Further reading, with years.
