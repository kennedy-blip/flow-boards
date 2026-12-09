# FLOW-BOARDS

**Project management, all-in-one.** An offline-first Trello/Asana-style workspace with a real Critical Path Method engine, workload leveling, natural-language task entry, automations, Do-Mode focus sessions, CRDT collaboration, and an Android download path.

Built with **Vue 3.5 + pure ES2024 JavaScript**. There are no TypeScript source files, no `tsconfig.json`, and no `@types/*` dependencies.

## Run locally

Requires **Node.js 22 or newer** (the fixed `tar` release used by the Capacitor 6 toolchain requires it).

```bash
npm ci
npm run dev
```

`npm ci` runs a narrow, idempotent Capacitor 6 compatibility patch for the current CommonJS `tar` API. Dependency overrides keep the build toolchain on audited, fixed versions without upgrading the app away from Capacitor 6.

Open the printed URL. The app starts on a working **My Project** board after a skippable 1.5-second intro.

```bash
npm test              # engine, CRDT, views, focus, share, export, and budget tests
npm run guard:no-ts   # fail on .ts/.tsx/tsconfig.json or lang="ts"
npm run build         # production SPA in dist/
npm run preview       # preview the production build
```

## What works

- **Board-first Kanban** with pointer/touch drag, spring settle, reorder, multi-select actions, cross-board copy/move, card templates, covers, checklists, attachments, comments, labels, members, due dates, and activity.
- **Four synchronized views**: Board, List, Calendar (month/week), and Timeline/Gantt with dependency arrows, drag rescheduling, resize, relinking, baselines, today line, zoom, and critical-path highlighting.
- **Critical Path Method** with FS/SS/FF/SF dependencies, lags, forward/backward passes, total float, cycle detection, and live what-if estimates.
- **Workload heatmap and rebalance optimizer** with skill constraints, variance reduction, critical-task date protection, and an accept/reject diff.
- **Automation studio** with triggers, conditions, actions, live card testing, armed/paused state, run logs, due-soon evaluation, and guided suggestions.
- **Natural-language quick add** with live preview chips for assignees, relative dates, estimates, labels, priority, and recurrence.
- **Do-Mode** with customizable Pomodoro cycles, long breaks, procedural rain/brown-noise/lo-fi audio, breathing dimming, and automatic card time logs.
- **Offline-first vault** in IndexedDB with the five required object stores, autosave, visibility flushing, a visible retry queue, and CRDT operation logs.
- **CRDT collaboration** across tabs through BroadcastChannel, with presence and live cursors. The optional Go API accepts sync batches and exposes a WebRTC signaling endpoint.
- **Exports and sharing**: JSON backup, CSV, ICS, print report, checksummed `FLOW-BOARD://v1:` share codes, real byte-mode EC-M QR codes, invite links, and board-level guest permissions.
- **Four themes**, low-GPU Eco-Glass, pointer lighting, film grain, custom Hooke-law spring physics, a gooey module dock, RBAC preview, sensor gatekeeper, and an Admin runtime inspector.

## Offline and collaboration model

The browser vault is authoritative. Every edit is committed to an operation-based CRDT and saved locally. Concurrent edits from two replicas merge deterministically; same-field conflicts use a stable actor/operation tie-break, while independent fields are retained.

Same-browser tabs collaborate live through `BroadcastChannel`. Remote server collaboration is **optional**: the Go API accepts CRDT batches with retry/backoff and provides WebSocket signaling for WebRTC. The UI labels this honestly; offline-first functionality does not depend on the server.

To enable live remote parity and signaling, build with explicit endpoints:

```bash
VITE_GO_API_URL=https://your-go-host.example \
VITE_COLLAB_URL=wss://your-go-host.example/api/collab \
npm run build
```

Without those variables the app never attempts a remote connection. The Go API still compiles and runs independently with `go run ./server`.

For optional Rust WASM parity, place a `wasm-pack build` output at `public/rust-flowboards/pkg/`. The Runtime Inspector detects it at build time; otherwise it reports Rust as contract-only rather than issuing a failing import.

## Android

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleRelease
```

The Android project uses:

- application ID `com.flowboards.app`
- version `1.0.0-build.52`
- minimum SDK 24 (Android 7)
- target SDK 34
- Java 17
- `FlowFocusPlugin` for significant-motion/stillness and Pomodoro notifications
- `FlowHapticsPlugin` for snap, phase-change, and sync feedback

Without keystore secrets, CI produces a **debug-signed release APK**. With `ANDROID_KEYSTORE_*` secrets, it uses the release key. The workflow publishes the APK and SHA-256 sidecar to `public/downloads/`.

The Download Hub first serves the CI artifact. If it is unavailable, the app uses an **honestly labeled bootstrap ZIP shortcut**, never pretending that the fallback is an installable APK. A client-side Blob fallback keeps the download action functional offline.

## Polyglot parity

- JavaScript mirrors are the always-available runtime path.
- Rust compiles to WASM only when `wasm-pack` is available; the browser and Vercel builds do not require Cargo.
- Go is server-only; the browser uses the synchronized JavaScript automation mirror.
- Golden vectors live in `tests/fixtures/golden-vectors.json` and are exercised by both the test suite and the Admin Runtime Inspector.
- Native Java latency is measured live on-device. Browsers show the actual restricted or simulator state.

## Verification

`npm run test:all` runs the zero-TypeScript guard, all tests, and the production build. The test suite covers:

- hand-computed CPM values, generalized dependency types, and cycle detection;
- NL parsing and recurrence/date arithmetic;
- workload variance reduction and skill constraints;
- automation execution and logs;
- concurrent CRDT convergence and ordered moves;
- List/Calendar/Gantt engine behavior;
- focus timing and long-break cadence;
- share-code checksum round trips and QR generation;
- CSV/ICS validity, the five-store schema, and bootstrap ZIP structure;
- CPM on 1,000 tasks under 100 ms and NL parsing under 10 ms.
