# Contributing to GisBuilder

Thank you for helping. This guide explains how changes reach the project.

## Reporting problems

Open an issue with one of the templates. The most useful reports include the `app.json` or the URL of the service or Web AppBuilder app, when it is public. Security problems go through [private advisories](SECURITY.md), never public issues.

## Proposing changes

1. Fork the repository and create a branch from `main`.
2. Make a focused change: one feature or fix per pull request.
3. Add tests for new behavior.
4. Run `pnpm verify`. It builds every package and runs type checking, linting, the formatting check and the tests: the same checks a maintainer runs before merging.
5. Open a pull request with the template filled in.

For larger changes, open an issue first so the approach can be agreed before the work starts.

## Conventions

- **Language.** Code, comments, documentation and commit messages are in English. The interface is translated (see [Internationalization](packages/viewer/docs/i18n.md)).
- **Commits and titles.** [Conventional Commits](https://www.conventionalcommits.org/) with the package as scope: `feat(viewer): ...`, `fix(builder): ...`, `docs: ...`. Pull requests are squash-merged, so the title becomes the commit message.
- **The configuration contract.** Changes to `app.json` should be additive and optional. Breaking changes need a schema version and a migration (see [Versioning and migrations](docs/versioning.md)).
- **Widgets.** Each widget lives in its own folder under `packages/viewer/src/widgets`, with its settings schema and translations. Existing widgets are the reference.
- **Dependencies.** Prefer the platform and the libraries already in use. A new dependency needs a reason in the pull request (see [Dependencies](docs/dependencies.md)).

## Review and merging

Pull requests are reviewed and merged by the maintainer. There is no automated CI yet: the maintainer checks out each pull request and runs `pnpm verify` before merging.

By contributing, you agree that your contributions are licensed under the [GNU Affero General Public License v3.0](LICENSE).
