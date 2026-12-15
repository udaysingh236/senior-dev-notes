// A tiny stand-in for a language model, shared by the examples.
// A real model looks at every token so far and gives a score (a logit) to every one of its
// ~200,000 vocabulary entries. This toy looks only at the last token and scores a handful of
// words, with hand-picked numbers. The loop around it is the same as for a real model.

export const END = '<end>'; // the special end-of-text token

// last token -> {candidate next token: logit}
export const NEXT_LOGITS = {
  ' is': { ' Paris': 5, ' Lyon': 3, ' a': 2, ' known': 1 },
  ' Paris': { '.': 3, ' in': 1 },
  ' Lyon': { '.': 2.5, ' in': 1.5 },
  ' a': { ' city': 2, ' big': 1.5 },
  ' big': { ' city': 3 },
  ' city': { '.': 2, ' in': 2.2 },
  ' in': { ' France': 2, ' Europe': 1.6 },
  ' France': { '.': 3, ' is': 1 },
  ' Europe': { '.': 3 },
  ' known': { ' for': 3 },
  ' for': { ' art': 2, ' food': 1.8 },
  ' art': { '.': 2.5, ' and': 1.2 },
  ' food': { '.': 2.5, ' and': 1.2 },
  ' and': { ' food': 1.5, ' art': 1.5 },
  '.': { ' It': 2, [END]: 1.6 },
  ' It': { ' is': 3, ' has': 1 },
  ' has': { ' art': 1.5, ' food': 1.5 },
};

/** One forward pass: the scores for the next token. */
export const model = (tokens) => NEXT_LOGITS[tokens.at(-1)];

/** A small seeded random generator, identical in the Python version. */
export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
