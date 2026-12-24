---
name: aintmathing
description: Check that the numbers in a document agree with each other. Use after writing or editing any report, quote, invoice, proposal, budget, slide deck or README that has totals, percentages, growth figures or dates, before handing it over; and when the user asks to proofread numbers, check the maths, verify totals, or find out why something does not add up. Reads PDF, Word, Excel, PowerPoint, CSV, Markdown and text.
---

# aintmathing

Arithmetic, not judgement: it recomputes totals, line amounts, shares, growth and weekdays from the document's own numbers.

## Run it

```bash
npx --yes aintmathing <file or folder> --json
```

For text that is not in a file, pipe it: `... | npx --yes aintmathing - --json`.

Each result has a `status`:

- `wrong`: the document's own numbers prove a mistake.
- `check`: two things disagree, and there may be a reason.
- `adds-up`: nothing found in what could be compared. `stats.proven` of `stats.numbers` were compared, so say that, not "all numbers are correct".
- `blocked`: the file could not be read. Say so. Never describe it as checked.

Each finding has `title`, `math` (the working), `hint` (the likely cause) and `where`.

## Then

- **In a document you wrote:** fix it and run the check again. Go back to the source data to decide which number is wrong. Do not change a total only to make the check pass.
- **In the user's document:** list what was found with the working. Do not correct it unless they ask, because the tool knows that two numbers disagree, not which one is right.
- Fix line items before totals. A finding's hint says when a total is only wrong because of a line above it.
- If a finding is mistaken (a table that was never meant to add up), say so in one line and move on.

## Limits

It does not know whether a figure is true. It cannot read scans, charts, pictures, locked PDFs or old .doc, .xls and .ppt files. Sentences are only understood in English.
