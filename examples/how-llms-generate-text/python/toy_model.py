"""A tiny stand-in for a language model, shared by the examples.

A real model looks at every token so far and gives a score (a logit) to every one of its
~200,000 vocabulary entries. This toy looks only at the last token and scores a handful of
words, with hand-picked numbers. The loop around it is the same as for a real model.
"""

END = "<end>"  # the special end-of-text token

# last token -> {candidate next token: logit}
NEXT_LOGITS: dict[str, dict[str, float]] = {
    " is": {" Paris": 5, " Lyon": 3, " a": 2, " known": 1},
    " Paris": {".": 3, " in": 1},
    " Lyon": {".": 2.5, " in": 1.5},
    " a": {" city": 2, " big": 1.5},
    " big": {" city": 3},
    " city": {".": 2, " in": 2.2},
    " in": {" France": 2, " Europe": 1.6},
    " France": {".": 3, " is": 1},
    " Europe": {".": 3},
    " known": {" for": 3},
    " for": {" art": 2, " food": 1.8},
    " art": {".": 2.5, " and": 1.2},
    " food": {".": 2.5, " and": 1.2},
    " and": {" food": 1.5, " art": 1.5},
    ".": {" It": 2, END: 1.6},
    " It": {" is": 3, " has": 1},
    " has": {" art": 1.5, " food": 1.5},
}


def model(tokens: list[str]) -> dict[str, float]:
    """One forward pass: the scores for the next token."""
    return NEXT_LOGITS[tokens[-1]]


def mulberry32(seed: int):
    """A small seeded random generator, identical in the JavaScript version."""
    state = seed & 0xFFFFFFFF

    def next_float() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return next_float
