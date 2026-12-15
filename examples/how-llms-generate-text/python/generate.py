"""The generation loop: predict, pick, append, repeat, until something says stop."""
from typing import Iterator
from next_token import greedy, sample, softmax
from toy_model import END, model, mulberry32


def generate(prompt: list[str], max_tokens: int, temperature: float = 1.0,
             stop: list[str] = (), seed: int = 0) -> Iterator[str]:
    """Yield new tokens one at a time (streaming). The return value is the stop reason."""
    tokens, text, rand = list(prompt), "", mulberry32(seed)
    for _ in range(max_tokens):
        logits = model(tokens)             # one forward pass
        tok = greedy(logits) if temperature == 0 else sample(softmax(logits, temperature), rand())
        if tok == END:
            return "end_turn"              # the model chose to finish
        tokens.append(tok)                 # the new token becomes part of the input
        text += tok
        for s in stop:
            if s in text:                  # the stop text itself is not sent
                piece = tok[: len(tok) - (len(text) - text.index(s))]
                if piece:
                    yield piece
                return "stop_sequence"
        yield tok
    return "max_tokens"                    # our limit, not the model's choice


def run(label: str, **kwargs) -> None:
    prompt = ["The", " capital", " of", " France", " is"]
    stream = generate(prompt, **kwargs)
    out = []
    try:
        while True:
            out.append(next(stream))       # an app would send each piece to the user here
    except StopIteration as done:
        reason = done.value
    print(f"{label}: {len(out)} token{'' if len(out) == 1 else 's'}, stop: {reason}\n  {''.join(prompt + out)!r}")


run("greedy", max_tokens=12, temperature=0)
run("sampled, seed 1", max_tokens=12, temperature=1.0, seed=1)
run("sampled, seed 4", max_tokens=12, temperature=1.0, seed=4)
run("seed 4, stop at '.'", max_tokens=12, temperature=1.0, seed=4, stop=["."])

# Work done to write 500 tokens after a 1,000-token prompt, counted in token positions.
prompt_len, answer_len = 1000, 500
naive = sum(prompt_len + i for i in range(answer_len))  # rerun the whole text every step
cached = prompt_len + answer_len                         # each token processed once (KV cache)
print(f"naive: {naive:,} positions, with a KV cache: {cached:,}, ratio {naive // cached}x (rounded down)")
