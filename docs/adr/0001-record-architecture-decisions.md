# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The brief asks us to "document any assumptions" and to work "as if already part of the team at
Bupa". Reviewers need to see _why_ the code looks the way it does, not only _what_ it does.
Decisions reconstructed at the end of a project lose the alternatives and trade-offs that were
weighed at the time.

## Decision

We will record each significant decision as an Architecture Decision Record (ADR), using the
format in [template.md](template.md) (based on Michael Nygard's ADRs):

- one decision per file, numbered sequentially: `NNNN-short-title.md`
- written **in the same commit** as the change that implements the decision
- never rewritten after acceptance. To change a decision, add a new ADR and mark the old one
  `Superseded by NNNN`.

A decision is "significant" if it is hard to reverse, affects the API contract, or a reviewer
would reasonably ask "why not X?".

Assumptions about ambiguous requirements are recorded separately in `docs/ASSUMPTIONS.md`.

## Consequences

- The reasoning behind the design is reviewable alongside the code, commit by commit.
- A small amount of extra writing per decision. Each ADR stays short, about one screen.
