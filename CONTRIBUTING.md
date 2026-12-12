# Contributing to GisBuilder

Thank you for helping. This guide explains how changes reach the project.

## Reporting problems

Open an issue with one of the templates. The most useful reports include the `app.json` or the URL of the service or Web AppBuilder app, when it is public. Security problems go through [private advisories](SECURITY.md), never public issues.

## Proposing changes

1. Fork the repository, or create a branch if you have write access, from an up-to-date `main`.
2. Make a focused change: one feature or fix per pull request.
3. Add tests for new behavior.
4. Run `pnpm verify`. It builds every package and runs type checking, linting, the formatting check and the tests: the same checks a maintainer runs before merging.
5. Open a pull request with the template filled in.

For larger changes, open an issue first so the approach can be agreed before the work starts.

## Conventions

- **Language.** Code, comments, documentation and commit messages are in English. The interface is translated (see [Internationalization](packages/viewer/docs/i18n.md)).
- **Changelog.** Changes users notice get a line under _Unreleased_ in the [changelog](CHANGELOG.md), in the same pull request.
- **The configuration contract.** Changes to `app.json` should be additive and optional. Breaking changes need a schema version and a migration (see [Versioning and migrations](docs/versioning.md)).
- **Widgets.** Each widget lives in its own folder under `packages/viewer/src/widgets`, with its settings schema and translations. Existing widgets are the reference.
- **Dependencies.** Prefer the platform and the libraries already in use. A new dependency needs a reason in the pull request (see [Dependencies](docs/dependencies.md)).

## Branches

`main` is always releasable. It is protected: changes reach it only through a pull request, and it cannot be force-pushed or deleted. Its history is linear, one commit per pull request.

Work happens on short-lived branches named `<type>/<short-description>`, in lowercase with hyphens. The type is the one the change will have in its Conventional Commit title:

| Type        | For                             | Example                      |
| ----------- | ------------------------------- | ---------------------------- |
| `feat/`     | New behavior                    | `feat/indicator-widget`      |
| `fix/`      | Bug fixes                       | `fix/search-keyboard`        |
| `perf/`     | Speed or size, same behavior    | `perf/faster-first-render`   |
| `refactor/` | Code structure, same behavior   | `refactor/shared-map-extent` |
| `docs/`     | Documentation only              | `docs/branch-and-pr-policy`  |
| `test/`     | Tests only                      | `test/label-points`          |
| `chore/`    | Tooling, dependencies, releases | `chore/release-0.2.0`        |

- Keep a branch alive for days, not weeks. Open a draft pull request early if the work takes longer, so it stays visible.
- To bring in new work from `main`, rebase onto it (`git fetch && git rebase origin/main`) instead of merging `main` into the branch.
- Branches are deleted on GitHub when their pull request is merged. Clean up local copies with `git fetch --prune` and `git branch -D <branch>`.

There are no long-lived `develop` or `release` branches. If an older release ever needs fixes while `main` moves on, a `release/<major>.<minor>` branch is cut from its tag at that point.

## Pull requests

- **One concern per pull request.** A refactor that prepares a feature goes in its own commit, or its own pull request, before the feature. Aim for a diff a reviewer can read in one sitting, about 400 changed lines without lock files and generated code.
- **The title is the commit message.** Use a [Conventional Commit](https://www.conventionalcommits.org/): `type(scope): summary`, in the imperative, lowercase after the colon, no final period, at most 72 characters. The scope is the package: `viewer`, `builder`, `config` or `server`. Mark breaking changes with `!` (`feat(config)!: ...`) and explain the migration in the description.
- **The description says why.** Fill in the template: what changes, why, and how it was tested. Link the issue it closes (`Closes #123`). Add screenshots for visual changes.
- **Draft until ready.** Review your own diff before marking it ready for review.
- **Changes across repositories.** When a change needs both this repository and [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder), open the pull request that changes the configuration contract here first. The other one says `Depends on ignaciofagian/gisbuilder#<number>` and is merged after it.
- **Commits inside a pull request** can be work in progress; they are squashed on merge. Prefer organized commits anyway: they make review easier.

## Review and merging

Pull requests are reviewed and merged by the maintainer. There is no automated CI yet, so before merging the maintainer:

1. Checks that the branch is up to date with `main` and has no conflicts.
2. Checks out the pull request and runs `pnpm verify`.
3. Checks that every review conversation is resolved. GitHub requires this.
4. Merges with **Squash and merge**, the only method allowed, keeping the pull request title and summarizing the description as the commit body.

## Releases

Versions follow [Semantic Versioning](https://semver.org/). While GisBuilder is 0.x, a minor version may include breaking changes, listed in the changelog.

Every package shares one version, and a release covers all of them: the builder, the server, the configuration package and [GisBuilder Lite](packages/viewer/docs/lite.md) on npm. Its only tag is `vX.Y.Z`.

1. Open a `chore(release): vX.Y.Z` pull request that moves the [changelog](CHANGELOG.md) entries from _Unreleased_ to the new version and updates the package versions.
2. After it is merged, build Lite from that commit on `main`, check it and publish it to npm, signed in with `npm login`:

   ```sh
   git switch main && git pull --ff-only
   pnpm install --frozen-lockfile
   pnpm --filter @ignaciofagian/gisbuilder-config build
   pnpm --filter @ignaciofagian/gisbuilder-viewer build:lite
   npm publish ./packages/viewer/dist-lite --access public --dry-run
   npm publish ./packages/viewer/dist-lite --access public
   ```

   The dry run lists the name, version and files. A published version cannot be replaced, so publish before tagging: if publishing fails, nothing is left to undo. jsDelivr and unpkg serve the version a few minutes later.

3. Tag the same commit and publish the GitHub release with the changelog section as its notes:

   ```sh
   git tag -a vX.Y.Z -m "GisBuilder X.Y.Z"
   git push origin vX.Y.Z
   gh release create vX.Y.Z --title "GisBuilder X.Y.Z" --notes-file <changelog-section>
   ```

Release tags (`v*`) are protected: they cannot be moved or deleted. A mistake in a release is fixed with a new patch release.

By contributing, you agree that your contributions are licensed under the [GNU Affero General Public License v3.0](LICENSE).
