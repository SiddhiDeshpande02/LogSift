# How LogSift Mines Log Templates

> This document is to be written **in the author's own words** (rubric: independent
> understanding). The headings below are the outline; fill them in after Phase 2, tracing
> the pure functions in `server/src/core/` by hand.

## 1. The problem in one paragraph

## 2. Tokenizing

## 3. Token-preserving masking

- Why the token count must never change
- Order of masks and why it matters
- The Luhn check for card numbers

## 4. The parse tree

- Token-count level, prefix-token levels, leaves
- Wildcard routing (masked/digit tokens, maxChildren overflow)

## 5. Similarity and choosing a cluster

- Worked example with two lines

## 6. Updating a template

## 7. Extracting parameters on read

## 8. Spike detection with EWMA

- Worked example with numbers

## 9. Complexity and limits
