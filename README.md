<<<<<<< HEAD
# ui-tester
=======
# UI-testing Studio

A lightweight, Figma-inspired **visual web test automation studio** built with **Electron (`WebContentsView`) + Chrome DevTools Protocol (CDP) + TypeScript + React**.

## Key Features

- **3-Panel Figma-Style Workspace**:
  - **Left Panel**: Test Groups & Flows (`tests/`), Reusable Components (`components/`), Variables & OS-encrypted Secrets (`safeStorage`), Lightweight JSON/CSV Datasets (`data/`), and Upload Fixtures (`fixtures/`).
  - **Center Viewport**: Real Chromium `WebContentsView` with multi-tab popup interception (`window.open` / `target="_blank"` opens as tabs inside the studio) and persistent cookie/localStorage Auth Profiles (`session.fromPartition`).
  - **Right Panel**: Deterministic (**zero-AI**) Element Inspector showing all attributes, Shadow DOM / iframe paths, ranked selectors (`testId`, `id`, `role`, `label`, `placeholder`, `text`, `css`, `xpath`) with live match counts, manual selector overrides, and step property editor.
- **Complex Website Support**:
  - Recursive Shadow DOM & iframe hit-testing.
  - CDP `Page.setInterceptFileChooserDialog` + `DOM.setFileInputFiles` for hidden/custom file upload buttons.
  - Auto-wait actionability polling + trusted CDP mouse/keyboard events.
- **1:1 Playwright TypeScript Project Export**:
  - Exports a standalone Playwright repository (`package.json`, `playwright.config.ts`, `helpers/`, `tests/<group>/<flow>.spec.ts`, `fixtures/`, `data/`, and optional `.auth/storageState.json`).

## Architecture Overview

```text
electron/
  main/
    index.ts              # Electron BrowserWindow & typed IPC handlers
    browserManager.ts     # Multi-tab WebContentsView, CDP debugger, popups, fileChooser
    runnerEngine.ts       # Deterministic auto-wait CDP test execution engine
    workspaceManager.ts   # File-first workspace storage, safeStorage secrets, Playwright export
  preload/
    studioPreload.ts      # Secure contextBridge API for React UI
  injected/
    inspector.ts          # Self-contained DOM picker, recorder, highlighter & runner bridge
src/
  shared/
    types.ts              # Unified TestFlow / Component / ElementTarget schema
    selectorEngine.ts     # Deterministic selector generator & dynamic ID/class heuristics
    playwrightExporter.ts # TypeScript Playwright project compiler
    variables.ts          # {{var}}, {{secret.*}}, {{data.*}}, {{input.*}} template engine
    csv.ts                # Lightweight CSV/JSON dataset parser & serializer
  renderer/
    App.tsx & components/ # Figma-style 3-panel React UI
```

## Scripts

```bash
npm run dev        # Run Vite + TypeScript watcher + Electron in dev mode
npm run build      # Build Electron main/preload/inspector + React renderer
npm start          # Build and launch Electron
npm test           # Run unit tests (Vitest)
npm run typecheck  # Typecheck both renderer and Electron TypeScript configs
```
>>>>>>> f4ff6ad (Add All files)
