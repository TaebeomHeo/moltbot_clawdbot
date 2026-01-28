# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
# Install dependencies
pnpm install

# Build (TypeScript compilation + A2UI bundle)
pnpm build

# Run CLI in development (TypeScript via tsx)
pnpm moltbot <command>

# Run specific CLI command in dev
pnpm dev          # alias for pnpm moltbot

# Watch mode for gateway development
pnpm gateway:watch
```

## Testing Commands

```bash
# Run unit tests (vitest, parallel)
pnpm test

# Watch mode
pnpm test:watch

# Run single test file
pnpm test src/path/to/file.test.ts

# Coverage report (70% threshold)
pnpm test:coverage

# E2E tests
pnpm test:e2e

# Live tests (requires API keys)
CLAWDBOT_LIVE_TEST=1 pnpm test:live

# Docker-based E2E tests
pnpm test:docker:all
```

## Linting & Formatting

```bash
# Lint (oxlint with type-aware checking)
pnpm lint

# Format check (oxfmt)
pnpm format

# Auto-fix
pnpm lint:fix
pnpm format:fix

# Swift (macOS/iOS)
pnpm lint:swift
pnpm format:swift
```

## Architecture Overview

### Core Subsystems

**Gateway** (`src/gateway/`): Central WebSocket control plane that manages:
- Sessions, channels, tools, and events
- HTTP/WS server (`server*.ts`)
- Protocol definitions (`protocol/`)
- Client connections and broadcasting

**CLI** (`src/cli/`, `src/commands/`): Commander-based CLI with:
- Entry point: `src/entry.ts` → `src/cli/run-main.ts`
- Commands organized in `src/commands/` (agent, channels, config, doctor, gateway, health, onboard, etc.)
- CLI utilities: progress (`progress.ts`), prompts, argv parsing

**Agents** (`src/agents/`): Pi agent runtime including:
- Tool implementations (bash, browser, channel, memory, etc.)
- Auth profiles and model failover (`auth-profiles/`)
- Session management and workspace scoping

**Channels**: Multi-channel messaging support:
- Core: `src/telegram/`, `src/discord/`, `src/slack/`, `src/signal/`, `src/imessage/`, `src/web/` (WhatsApp)
- Extensions: `extensions/` (msteams, matrix, zalo, bluebubbles, googlechat, etc.)
- Routing: `src/routing/`, `src/channels/`

**Native Apps** (`apps/`):
- macOS menu bar app: `apps/macos/`
- iOS: `apps/ios/`
- Android: `apps/android/`
- Shared MoltbotKit: `apps/shared/`

### Plugin Architecture

Extensions live in `extensions/*` as workspace packages:
- Plugin deps go in extension's `package.json`, not root
- Runtime deps in `dependencies` (npm install runs `--omit=dev`)
- Put `moltbot` in `devDependencies` or `peerDependencies` (avoid `workspace:*` in deps)
- Plugin SDK exported as `clawdbot/plugin-sdk`

### Key Infrastructure

- **Config**: `src/config/` - YAML-based configuration with schema validation
- **Media pipeline**: `src/media/`, `src/media-understanding/` - images/audio/video processing
- **Browser control**: `src/browser/` - Chromium/CDP automation
- **Canvas host**: `src/canvas-host/` - A2UI visual workspace
- **Terminal UI**: `src/terminal/` - table formatting, palette (`palette.ts`)
- **Infra utilities**: `src/infra/` - env, paths, file ops, HTTP, crypto

## Coding Guidelines

- **Language**: TypeScript (ESM), strict typing, avoid `any`
- **Runtime**: Node 22+ (keep Node + Bun paths working)
- **Tests**: Colocated `*.test.ts`, Vitest framework, 70% coverage threshold
- **Naming**: `Moltbot` for product/docs, `moltbot` for CLI/package/paths

### Code Style

- Files under ~500-700 LOC; split when it helps clarity
- Use existing patterns for CLI options and dependency injection via `createDefaultDeps`
- CLI progress: use `src/cli/progress.ts` (not hand-rolled spinners)
- Tables/status: use `src/terminal/table.ts` for ANSI-safe output
- Colors: use shared palette in `src/terminal/palette.ts`

### Tool Schema Rules

- Avoid `Type.Union` in tool input schemas; no `anyOf`/`oneOf`/`allOf`
- Use `stringEnum`/`optionalStringEnum` for string lists
- Use `Type.Optional(...)` instead of `... | null`
- Keep top-level tool schema as `type: "object"` with `properties`

## Commit & PR Guidelines

- Create commits with `scripts/committer "<msg>" <file...>` for scoped staging
- Concise, action-oriented messages (e.g., `CLI: add verbose flag to send`)
- Changelog: keep latest released version at top (no `Unreleased` section)
- When working on a PR: add changelog entry with PR # and thank contributor
- Run full gate before merging: `pnpm lint && pnpm build && pnpm test`

### PR Workflow

- **Review mode** (PR link only): read via `gh pr view/diff`, do NOT switch branches
- **Landing mode**: create integration branch from `main`, prefer rebase for linear history, add changelog, run gate, merge back to `main`

## Release Channels

- **stable**: tagged releases (`vYYYY.M.D`), npm dist-tag `latest`
- **beta**: prerelease tags (`vYYYY.M.D-beta.N`), npm dist-tag `beta`
- **dev**: moving head on `main`

## Important Notes

- When adding channels/extensions: update all UI surfaces, docs, and `.github/labeler.yml`
- Patched dependencies (`pnpm.patchedDependencies`) must use exact versions (no `^`/`~`)
- Docs hosted on Mintlify (docs.molt.bot): use root-relative links without `.md` extension
- Never commit real phone numbers, API keys, or live config values

## Version Locations

- CLI: `package.json`
- Android: `apps/android/app/build.gradle.kts`
- iOS: `apps/ios/Sources/Info.plist`
- macOS: `apps/macos/Sources/Moltbot/Resources/Info.plist`
