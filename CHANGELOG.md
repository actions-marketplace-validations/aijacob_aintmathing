# Changelog

## Unreleased

- The licence is now Apache 2.0 instead of MIT, with a NOTICE file that credits Athul Iyju Jacob. Versions already released stay under MIT.

## 1.0.1

A damaged or hostile file can no longer freeze the check.

- A 2 KB Word, Excel or PowerPoint file with tags that were opened and never closed kept the check busy without end. The same was true for some damaged PDFs and odd number formats. All of them are now read in one pass.
- Text boxes inside text boxes were read twice per level, so 20 of them took half a minute and every mistake in them was listed many times. Each one is now read once.
- Text nested more than 1,000 levels deep is refused with a clear message. Out of 6,600 real documents, the deepest had 64.

## 1.0.0

First release: web app, command line tool, GitHub Action, pre-commit hook and agent skill.
