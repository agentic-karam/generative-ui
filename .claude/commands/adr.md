---
description: Create, list or supersede an architecture decision record
argument-hint: new "<title>" | list | supersede <number> "<title>"
---

Work with the decision records in `docs/adr/`: $ARGUMENTS

- `new "<title>"`: run `node tools/adr/adr.mjs new "<title>"`, then fill every section of the new file from what was actually decided. Context is facts and measurements. The decision is numbered statements someone could check the code against. Options are only the alternatives a reviewer would ask about, each with the specific reason it lost. Consequences say what must now stay true and when to revisit. Leave the status `Proposed`; the owner accepts it.
- `list`: run `node tools/adr/adr.mjs list` and show the result.
- `supersede <number> "<title>"`: create the new record as above and say in its Context which record it replaces. In the old record change only the status line, to `Superseded by NNNN`. Never edit an accepted record's decision.

Write a record when a choice is expensive to reverse or a reviewer would ask "why not the obvious way": a contract or schema shape, the stream and persistence model, the preview sandbox, a boundary, a dependency. Not for anything the code already makes obvious.

Finish with `node tools/adr/adr.mjs check` and report its output.
