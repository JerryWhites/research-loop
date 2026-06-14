# Eval report

Generated: 2026-06-14

Full-run cost is roughly **$1–3** on the default budget models (the judge and faithfulness checker calls dominate; a `--quick` run is a few cents). Use `npm run evals -- --quick` for cheap iteration. This file is overwritten on every run.

> Numbers below are from a `--quick` run (3 personas, 10 retrieval questions, 6 Ask questions). A full run covers all 12 personas, ~28 retrieval pairs, and ~20 Ask questions.

## Moderator quality (LLM-as-judge)

How to read this: each persona stresses one moderator skill; scores are 1–5 (5 best), averaged over seeds. `mech. cov.` is the moderator's own covered priority-1 topics ÷ priority-1 topics — divergence from the judge's coverage score is itself informative.

Model: `anthropic/claude-3.5-haiku`. Personas: 3.

| Persona | Coverage | Probing | Neutrality | Flow | Mech. cov. | Turns |
|---|---|---|---|---|---|---|
| terse | 4.00 | 4.00 | 5.00 | 4.00 | 100% | 22 |
| rambler | 4.00 | 3.00 | 5.00 | 4.00 | 100% | 16 |
| off-topic | 5.00 | 4.00 | 5.00 | 5.00 | 100% | 12 |
| **mean** | **4.33** | **3.67** | **5.00** | **4.33** | | |

## Retrieval quality (recall@k, MRR)

How to read this: over 10 hand-labeled questions, the fraction whose gold participant turn appears in the top 5 / top 10 results, and mean reciprocal rank of the first hit. The two rows compare embedding-only retrieval to embedding + a Haiku rerank.

Embedding model: `openai/text-embedding-3-small`. Questions: 10.

| Pipeline | recall@5 | recall@10 | MRR |
|---|---|---|---|
| embedding-only | 90% | 100% | 0.814 |
| + rerank | 100% | 100% | 0.950 |

## Citation faithfulness

How to read this: a checker model decomposes each Ask answer into atomic claims and verifies each against ONLY its cited quote. Mechanical checks (marker resolution, verbatim quote) are token-free and exact.

Checker model: `anthropic/claude-3.5-haiku`. Questions: 6.

| Metric | Value |
|---|---|
| claims cited | 100% |
| citations faithful (supported=yes) | 100% |
| partial support | 0% |
| answers w/ all markers resolved | 100% |
| answers w/ all quotes verbatim | 100% |
