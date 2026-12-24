# Contributing to aintmathing

Thanks for taking the time to help. Bug reports, fixes, docs and new checks are all welcome.

## Before you start

- For a bug, open an issue with the steps to reproduce, what you expected and what happened.
- For a new feature or a larger change, open an issue first so we can agree on the approach before you write code.
- Small fixes (typos, docs, obvious bugs) can go straight to a pull request.

## Development setup

```sh
git clone https://github.com/aijacob/aintmathing
cd aintmathing
npm install
npm test
npm run build   # after changes in src/ or web/, so docs/index.html stays in step
```

The commands work the same in PowerShell, Command Prompt, macOS and Linux shells.

## Changing a check

A false alarm costs more trust than a miss. Before you loosen or tighten a rule, run it over documents you did not write:

```sh
node bin/aintmathing.js <folder>        # look at every mark, are they real?
node scripts/measure.mjs <folder>       # how many planted slips does it notice?
```

## Pull requests

1. Create a branch from `main`.
2. Add or update tests for the change.
3. Run the tests locally and make sure they pass.
4. Update the README and CHANGELOG.md if the change is visible to users.
5. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages, for example `fix: handle empty config`.

Keep pull requests focused on one change. A maintainer will review it and may ask for changes.

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By taking part you agree to follow it.
