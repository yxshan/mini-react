# Repository Guidelines

## Project Structure & Module Organization

This is a pnpm monorepo that implements React's internals. Packages live under
`packages/`:

- `react`: public React API, JSX creation, hooks entry points.
- `react-dom`: DOM HostConfig implementation, root, event handling, and test utilities.
- `react-reconciler`: fiber reconciliation, work loop, commit phase, and hooks. It depends on the `HostConfig` interface, not on `react-dom`.
- `shared`: shared types, symbols, and utilities.
- `react-test-renderer`: an in-memory `HostConfig` for tests that do not need DOM.

Source lives in each package's `src/` directory. Tests live in
`packages/<pkg>/src/__tests__/`. The demo app is under `demo/test-fc/`, and
Rollup, Vite, and Jest configuration lives under `scripts/`.

`react-dom/src` is split by responsibility: `host/` implements `HostConfig`,
`dom/` handles DOM property operations, `events/` contains synthetic events,
and `render/` contains the root API.

`react-reconciler/src/hostConfig.ts` is an injected adapter. `react-dom` calls
`setHostConfig(domHostConfig)` from `createRoot`; other hosts should do the
same before rendering.

## Build, Test, and Development Commands

Install dependencies with `pnpm install`.

- `pnpm lint` - runs ESLint with Prettier and auto-fixes issues in `packages/`.
- `pnpm lint:check` - checks ESLint without modifying files.
- `pnpm typecheck` - runs `tsc --noEmit`.
- `pnpm test` - runs Jest against TypeScript source; no build step is required.
- `pnpm test:coverage` - runs Jest with the 70% coverage gate.
- `pnpm test:watch` - runs Jest in watch mode.
- `pnpm build:dev` - builds UMD bundles into `dist/node_modules` via Rollup.
- `pnpm demo` - serves `demo/test-fc` locally with Vite.
- `pnpm format:check` / `pnpm format:write` - checks or applies Prettier.
- `pnpm verify` - runs lint, typecheck, build, tests, and format check.

## Coding Style & Naming Conventions

Prettier and ESLint enforce two-space indentation, 100-column width, single
quotes, semicolons, trailing commas, and no trailing whitespace. Run `pnpm lint`
before committing; the Husky pre-commit hook also runs it automatically.

TypeScript is strict, with unused locals and parameters treated as errors. Use
camelCase for functions, variables, and most source files (`beginWork.ts`).
Use PascalCase for components and shared type modules (`ReactTypes.ts`), and
`useXxx` for hooks. Avoid `any` unless a precise type is impractical.

## Testing Guidelines

Jest resolves workspace source through `moduleNameMapper`. Tests live in
`packages/<pkg>/src/__tests__/` and are named `<Thing>-test.js`, for example
`ReactElement-test.js`. Use `describe('<Thing>')` and `it('describes the
behavior')`. Add focused tests for changed behavior and run the full suite with
`pnpm test` or `pnpm test:coverage`. The global coverage gate is 70% for
statements, branches, functions, and lines.

## Commit & Pull Request Guidelines

Commit messages follow Conventional Commits, enforced by commitlint through the
Husky `commit-msg` hook:

```text
<type>(<scope>): <subject>
```

Example: `fix(react-reconciler): preserve hook order on re-render`

Use types such as `feat`, `fix`, `refactor`, `test`, `docs`, and `chore`, with
an imperative subject. Pull requests should summarize the behavior change, link
related issues, list verification commands, and include screenshots or
reproduction steps for UI and demo changes. Keep each PR scoped to the package
or demo being changed.

## Agent-Specific Instructions

When changing internals, update both the implementation and the relevant package
entry point. If the `HostConfig` contract changes, update the interface in
`react-reconciler/src/host/HostConfig.ts` and every host implementation. Prefer
small, reviewable changes with tests included in the same PR.
