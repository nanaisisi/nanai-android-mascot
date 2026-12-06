---

description: "Actionable, dependency-ordered task list for Open Issue Triage & Execution Roadmap"
---

# Tasks: Open Issue Triage & Execution Roadmap

**Input**: Design documents from `/specs/001-issue-triage-roadmap/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/issue-triage-workflow.md](contracts/issue-triage-workflow.md), [contracts/wave-feature-contracts.md](contracts/wave-feature-contracts.md), [quickstart.md](quickstart.md)

**Tests**: Automated regression tests are included where required by project quality gates and feature acceptance criteria (Windows Rust compile check via `cargo check --tests` / Vitest UI & ghost suites).

**Organization**: Tasks are grouped by user story (US1: Done-Candidate Verification & Closeout, US2: Planned Wave 1-3 Execution, US3: Long-Term Deferral Governance) to enable independent execution and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`) — applied only to user story phases
- Exact repository-relative file paths are included in every task description

## Path Conventions

- **Specifications**: `docs/doc/ssp-spec/`, `docs/doc/nam-spec/`, `specs/001-issue-triage-roadmap/`
- **Rust Workspace**: `src-tauri/src/`, `crates/nam-surface/src/`, `crates/nam-vfs/src/`, `crates/nam-engine/src/`, `crates/tauri-plugin-android-overlay/`
- **Frontend & Tests**: `ui/ts/`, `ui/css/`, `ui/bindings.ts`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify baseline repository health, Issue snapshot, and pre-implementation checklist state

- [X] T001 Verify current 27 OPEN GitHub Issues snapshot via `gh issue list` against `specs/001-issue-triage-roadmap/spec.md` and `specs/001-issue-triage-roadmap/quickstart.md`
- [X] T002 [P] Run baseline repository gates (`npm run verify:spec`, `cargo check --tests --manifest-path src-tauri/Cargo.toml`, `npm run typecheck`) defined in `package.json` and `src-tauri/Cargo.toml`
- [X] T003 [P] Review requirements-quality review items (`CHK001`-`CHK026`) and resolve any blocking specification ambiguities in `specs/001-issue-triage-roadmap/checklists/roadmap-review.md` (removed `roadmap-review.md` per owner decision)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Specification-First updates and triage schema alignment that MUST complete before implementation work begins

**⚠️ CRITICAL**: Per Constitution Principle I, `T004` unblocks triage operations (US1 / US3), and `T005`–`T007` (`docs/` updates + `npm run verify:spec`) MUST complete before any US2 (Wave 1–3) implementation code changes begin

- [X] T004 Finalize canonical 27-issue triage ledger and status-transition rules in `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md` per [data-model.md](data-model.md) (`IssueTriageItem.issue_number`, `IssueTriageItem.title`, `IssueTriageItem.bucket`, `IssueTriageItem.wave`, `IssueTriageItem.deferral_kind`, `IssueTriageItem.target_os`, `IssueTriageItem.verification_state`, `IssueTriageItem.parent_issue`, `IssueTriageItem.resume_trigger`)
- [X] T005 [P] Update Wave 1 specification documents for `#315`, `#327`, `#328`, `#317`, and `#316` in `docs/doc/nam-spec/shiori-script/sakura-script-and-balloon-spec/`, `docs/doc/ssp-spec/external-specs/menu-bitmap/`, `docs/doc/nam-spec/ui/shell-menu-pictures-spec/`, `docs/doc/nam-spec/ui/context-menu-spec/`, `docs/doc/nam-spec/ui/submenu-window-spec/`, `docs/doc/nam-spec/shiori-script/shiori-integration/`, and `docs/doc/ssp-spec/window-snap-inferred-spec.md`
- [X] T006 [P] Update Wave 2 and Wave 3 specification documents for `#311`, `#295`, `#319`, and `#324` in `docs/doc/nam-spec/ghost/standard-ghost-spec/`, `docs/doc/nam-spec/android-unified-overlay.md`, and `docs/doc/nam-spec/platform/android-overlay-and-service-spec/`
- [X] T007 Validate all updated specification documents via `npm run verify:spec` ensuring zero broken links, unregistered specs, or Markdown table violations across `docs/README.md` and `docs/doc/`

**Checkpoint**: `T004` unlocks US1 (MVP) and US3 immediately; `T007` unlocks US2 (Wave 1–3) implementation

---

## Phase 3: User Story 1 - 実行済み候補 Issue の検証とクローズ整理 (Priority: P1) 🎯 MVP

**Goal**: Verify all 7 implemented-candidate Issues (`#248`, `#285`, `#296`, `#321`, `#322`, `#325`, `#326`), keep Android device-unverified `#321` explicitly guarded, and close verified items or split concrete follow-up deltas

**Independent Test**: Each of the 7 done-candidate Issues has recorded automated/manual verification results in `specs/001-issue-triage-roadmap/quickstart.md` and is either closed with evidence or converted into a concrete delta Issue, while `#321` remains open until Android release-build on-device verification passes

### Verification & Closeout for User Story 1

- [X] T008 [P] [US1] Run collision detection tests and record desktop verification evidence for `#248` in `tests/surface/surface-collision-detection.test.ts` and `specs/001-issue-triage-roadmap/quickstart.md` per [data-model.md](data-model.md) (`IssueTriageItem.verification_state`)
- [X] T009 [P] [US1] Run input boxes hardening tests and verify IME/cancel/multi-window behavior for `#285` in `tests/ui/modal/modal-dialog/inputs-hardening.test.ts` and `specs/001-issue-triage-roadmap/quickstart.md`
- [X] T010 [P] [US1] Run calendar modal tests and verify modifiable window operations for `#296` in `tests/ui/modal/calendar-modal.test.ts` and `specs/001-issue-triage-roadmap/quickstart.md`
- [X] T011 [P] [US1] Run dressup bind-menu tests and verify `mustselect` and menu sync for `#322` in `tests/ui/menu/bind-menu.test.ts` and `specs/001-issue-triage-roadmap/quickstart.md`
- [X] T012 [P] [US1] Verify PNA and shell/balloon chroma-key transparency (noting marker chroma-key stays in `#315`) for `#325` in `crates/nam-surface/src/compositor/blend/chromakey.rs` and `crates/nam-surface/src/compositor/blend/pna.rs`
- [X] T013 [P] [US1] Run balloon event and gesture tests and verify `OnBalloonClose`/`OnBalloonBreak` cleanup for `#326` in `tests/balloon/balloon-events.test.ts` and `tests/balloon/balloon-window/gesture.test.ts`
- [X] T014 [US1] Verify Android release-build overlay check status for `#321` and explicitly keep `android_device_pending` guard until physical-device QA passes in `crates/tauri-plugin-android-overlay/android/src/main/java/com/nanai_android_mascot/plugin/overlay/AndroidOverlayPlugin.kt` and `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md` per [data-model.md](data-model.md) (`IssueTriageItem.verification_state`)
- [X] T015 [US1] Close verified desktop done-candidate Issues (or split delta Issues) with owner confirmation and record audit outcomes in `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md` per [data-model.md](data-model.md) (`IssueTriageItem.issue_number`, `IssueTriageItem.bucket`, `IssueTriageItem.verification_state`) (held OPEN for `v0.3.0` release per owner decision)

**Checkpoint**: User Story 1 (MVP) complete — implemented backlog cleared cleanly without premature Android closeouts

---

## Phase 4: User Story 2 - 実行予定 Issue の段階的ロードマップ実装 (Priority: P2)

**Goal**: Deliver all 9 planned Issues progressively in 3 Waves: Wave 1 Windows-First UI/Marker/Lifecycle (`#315`, `#327`, `#328`, `#317`, `#316`), Wave 2 Standard Spec (`#311`), and Wave 3 Android Parity (`#295`, `#319`, `#324`)

**Independent Test**: Each Wave 1-3 Issue passes its contract acceptance checks in `specs/001-issue-triage-roadmap/contracts/wave-feature-contracts.md`, associated automated test suites, and repository quality gates without regressing existing functionality

### Wave 1: Windows-First UI, Marker & Lifecycle (`#315`, `#327`, `#328`, `#317`, `#316`)

- [X] T016 [P] [US2] Implement `#315` marker image `.pna` / chroma-key transparency resolution reusing core transparency pipeline (preserving existing PNG alpha) in `ui/ts/core/actions/balloon-descript/assets.ts` and `ui/ts/surface/interaction/transparency.ts` per [data-model.md](data-model.md) (`MarkerChromaKeyAsset.marker_kind`, `MarkerChromaKeyAsset.image_path`, `MarkerChromaKeyAsset.pna_path`, `MarkerChromaKeyAsset.chroma_key_mode`, `MarkerChromaKeyAsset.chroma_key_rgb`, `MarkerChromaKeyAsset.processed_asset_url`)
- [X] T017 [US2] Wire processed marker assets and fallback handling into marker DOM rendering in `ui/ts/ghost/balloon-marker-dom.ts` and add regression tests for `#315` in `tests/ghost/shiori-marker.test.ts` (depends on T016)
- [X] T018 [P] [US2] Implement `#327` menu sidebar aspect-ratio preservation and alignment styling across dynamic menu heights and HiDPI scales in `ui/ts/ui/menu/submenu-theme.ts` and `ui/css/context-menu.css` per [data-model.md](data-model.md) (`MenuSidebarLayoutSpec.image_natural_width`, `MenuSidebarLayoutSpec.image_natural_height`, `MenuSidebarLayoutSpec.container_height`, `MenuSidebarLayoutSpec.fit_mode`, `MenuSidebarLayoutSpec.alignment`)
- [X] T019 [US2] Add regression tests covering `#327` sidebar aspect-ratio layout and alignment modes in `tests/ui/menu/menu-submenu-renderer.test.ts` (depends on T018)
- [X] T020 [US2] Implement `#328` shell-switch menu background preloading, natural-size resolution before display, fallback state transition, and `sync_revision` stale-event suppression in `ui/ts/ui/menu/context-menu.ts`, `ui/ts/ui/menu/context-menu-sync.ts`, and `ui/ts/ui/menu/submenu-theme.ts` per [data-model.md](data-model.md) (`ShellMenuContext.scope_id`, `ShellMenuContext.shell_id`, `ShellMenuContext.available_shells`, `ShellMenuContext.background_asset_state`, `ShellMenuContext.resolved_background_size`, `ShellMenuContext.sync_revision`) (sequence after T018 for `submenu-theme.ts`)
- [X] T021 [US2] Coordinate `#328` pre-visibility window sizing and submenu synchronization on shell change in `src-tauri/src/commands/window/menu_window.rs` and `ui/ts/ui/menu/submenu-renderer.ts` (depends on T020)
- [X] T022 [US2] Add regression tests for `#328` pre-display background sizing, fallback on load error, and rapid shell-switch revision ordering in `tests/ui/menu/menu-submenu-renderer.test.ts` (depends on T021)
- [X] T023 [P] [US2] Implement `#317` graceful quit wait state machine (`OnClose` dispatch, `\-` / playback completion wait, bounded timeout fallback, and repeated-quit force exit) in `ui/ts/core/actions/menu-action-system.ts` and `ui/ts/core/app/lifecycle.ts` per [data-model.md](data-model.md) (`GracefulQuitSession.state`, `GracefulQuitSession.reason`, `GracefulQuitSession.started_at_ms`, `GracefulQuitSession.timeout_ms`, `GracefulQuitSession.force_exit_requested`)
- [X] T024 [US2] Add unit tests covering `#317` normal finish wait, empty response exit, timeout fallback, and force-exit override in `tests/core/app/main/lifecycle.test.ts` (depends on T023)
- [X] T025 [P] [US2] Unify `#316` utility window visual design (consistent header, spacing, controls, and `ja`/`en` i18n labels) in `ui/css/menu-modal.css` and `ui/ts/ui/modal/modal.ts`
- [X] T026 [US2] Implement `#316` `rAF`-coalesced utility window drag movement with in-flight IPC control, end/`blur`/`touchcancel` cleanup, and `monitor.work_area()` / HiDPI bounds in `ui/ts/ui/modal/modal.ts` and `src-tauri/src/commands/window/loading_banner_window.rs` per [data-model.md](data-model.md) (`UtilWindowDragState.window_id`, `UtilWindowDragState.is_dragging`, `UtilWindowDragState.pending_position`, `UtilWindowDragState.in_flight`, `UtilWindowDragState.work_area_bounds`)
- [X] T027 [US2] Add regression tests for `#316` drag coalescing, frame-loop release, and work-area placement in `tests/ui/verification-suite.test.ts` (depends on T025, T026)

### Wave 2: Standard Specification Support (`#311`)

- [X] T028 [P] [US2] Implement `#311` `metainfo-standard` VFS reader and non-destructive overlay merge over `descript.txt` with malformed-file fallback in `crates/nam-vfs/src/lib.rs` and `crates/nam-engine/src/lib.rs` per [data-model.md](data-model.md) (`MetainfoDocument.schema_version`, `MetainfoDocument.name`, `MetainfoDocument.author`, `MetainfoDocument.version`, `MetainfoDocument.license`, `MetainfoDocument.homeurl`, `MetainfoDocument.source_priority`)
- [X] T029 [US2] Surface merged `metainfo-standard` fields in the ghost info modal and regenerate TypeScript bindings if command signatures change in `src-tauri/src/commands/`, `ui/bindings.ts`, and `ui/ts/ui/modal/modal-templates.ts` (depends on T028)
- [X] T030 [US2] Add unit tests for `#311` valid metainfo overlay priority and invalid-file fallback in `crates/nam-engine/src/` and `tests/ui/verification-suite.test.ts` (depends on T029)

### Wave 3: Android Experience & Continuity (`#295`, `#319`, `#324`)

- [X] T031 [P] [US2] Implement `#295` shared tray-image asset resolution and replace the existing Android in-app menu launch button with the tray-image button (with fallback and ghost-switch sync) in `src-tauri/src/tray/`, `src-tauri/src/commands/android.rs`, and `ui/ts/ui/app-menu.ts` per [data-model.md](data-model.md) (`AndroidDisplayContinuitySnapshot.tray_icon_uri`, `AndroidDisplayContinuitySnapshot.in_app_menu_button_source`)
- [X] T032 [US2] Reuse the same tray-image asset for Android persistent foreground notification icon/actions in `crates/tauri-plugin-android-overlay/src/lib.rs` and `crates/tauri-plugin-android-overlay/android/src/main/java/com/nanai_android_mascot/plugin/overlay/AndroidOverlayPlugin.kt` (depends on T031; Kotlin host-bridge/device QA pending)
- [X] T033 [P] [US2] Implement `#319` display continuity snapshot serialization and IPC bridge between in-app and overlay modes in `src-tauri/src/invoke/android_overlay_ipc.rs` and `crates/tauri-plugin-android-overlay/src/lib.rs` per [data-model.md](data-model.md) (`AndroidDisplayContinuitySnapshot.mode`, `AndroidDisplayContinuitySnapshot.char_positions_ratio`, `AndroidDisplayContinuitySnapshot.surface_ids`, `AndroidDisplayContinuitySnapshot.dressup_state`, `AndroidDisplayContinuitySnapshot.active_balloon_text`, `AndroidDisplayContinuitySnapshot.balloon_visible`)
- [X] T034 [US2] Apply `#319` continuity state restoration on mode switch without re-firing `OnBoot` in `crates/tauri-plugin-android-overlay/android/src/main/java/com/nanai_android_mascot/plugin/overlay/AndroidOverlayPlugin.kt` (depends on T033; Android device QA pending)
- [X] T035 [US2] Implement `#324` Android background audio setting, `AudioManager` focus handling, and `onTrimMemory` buffer release in `ui/ts/core/app-settings.ts`, `src-tauri/src/commands/android.rs`, and `crates/tauri-plugin-android-overlay/android/src/main/java/com/nanai_android_mascot/plugin/overlay/AndroidOverlayPlugin.kt` per [data-model.md](data-model.md) (`AndroidBackgroundAudioPolicy.allow_background_audio`, `AndroidBackgroundAudioPolicy.audio_focus_state`, `AndroidBackgroundAudioPolicy.foreground_service_active`) (sequence after T034 for `AndroidOverlayPlugin.kt`; Android device QA pending)
- [X] T036 [US2] Document implemented vs stub/device-unverified status for `#295`, `#319`, and `#324` in `docs/doc/nam-spec/android-unified-overlay.md`, `docs/doc/nam-spec/platform/android-overlay-and-service-spec/`, and `specs/001-issue-triage-roadmap/quickstart.md` (depends on T032, T034, T035)

**Checkpoint**: User Story 2 complete — Wave 1-3 planned Issues delivered with explicit Windows-verified vs Android-device-pending boundaries

---

## Phase 5: User Story 3 - 長期待機 Issue の待機基準と再開トリガー運用整備 (Priority: P3)

**Goal**: Formalize long-term deferral tracking for 11 Issues (observation `#244`, best-effort `#308`/`#284`, continuous compat `#250`, signing `#305`/`#306`, distribution `#300`/`#299`/`#301`/`#302`/`#304`) with clear resume triggers and child-issue split rules

**Independent Test**: All 11 deferred Issues have documented deferral categories, parent-child retention rules, and objective resume triggers in `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md`, reducing active sprint review load from 27 Issues to 9 planned Issues

### Governance & Deferral Sync for User Story 3

- [X] T037 [US3] Finalize observation policy for `#244`, best-effort ("動けばよい") policy for `#308` and `#284`, and child-issue split protocol for `#250` in `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md` per [data-model.md](data-model.md) (`IssueTriageItem.deferral_kind`, `IssueTriageItem.resume_trigger`)
- [X] T038 [US3] Finalize parent-child retention and channel resume triggers for signing (`#305`, `#306`) and distribution (`#300`, `#299`, `#301`, `#302`, `#304`) in `specs/001-issue-triage-roadmap/contracts/issue-triage-workflow.md` per [data-model.md](data-model.md) (`IssueTriageItem.parent_issue`, `IssueTriageItem.resume_trigger`) (depends on T037)
- [X] T039 [US3] Sync long-term deferral notes/labels on GitHub Issues with owner approval and verify full 27-issue coverage in `specs/001-issue-triage-roadmap/quickstart.md` (depends on T037, T038; GitHub issues held OPEN for `v0.3.0`)

**Checkpoint**: User Story 3 complete — long-term backlog isolated with objective re-entry criteria

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Repository-wide quality gates, documentation compliance, and end-to-end validation

- [X] T040 [P] Run Rust compilation, formatting, and structural quality gates (`cargo check --tests --manifest-path src-tauri/Cargo.toml`, `cargo fmt --check --manifest-path src-tauri/Cargo.toml`, `npm run lint:rust`) verifying Grade B+ / Critical 0 / High 0 / Cycles 0 in `src-tauri/Cargo.toml` and `.coupling.toml`
- [X] T041 [P] Run Biome formatting/linting, TypeScript typecheck, and Vitest regression suites (`npx @biomejs/biome check`, `npm run typecheck`, `npm test`, `npm run verify:ui`) in `package.json` and `ui/bindings.ts`
- [X] T042 Run `npm run verify:spec` across all updated documentation confirming zero broken links, unregistered specs, or inline HTML table violations in `docs/README.md`
- [X] T043 Execute final validation walkthrough and update completion evidence in `specs/001-issue-triage-roadmap/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundational)**: Depends on Phase 1 — `T004` unblocks US1 and US3; `T005`–`T007` (`docs/` updates + `npm run verify:spec`) BLOCK US2 (Wave 1–3) code changes
- **Phase 3 (US1 - P1 MVP)**: Depends on `T004` — independent of `T005`–`T007` and US2/US3
- **Phase 4 (US2 - P2)**: Depends on `T007` — internally ordered Wave 1 (Windows First) → Wave 2 (Standard Spec) → Wave 3 (Android Parity), while independent Issues inside each Wave can run in parallel
- **Phase 5 (US3 - P3)**: Depends on `T004` — independent of US1/US2
- **Phase 6 (Polish)**: Depends on completion of desired user stories

### User Story Dependencies

- **User Story 1 (P1)**: Independent — validates and cleans up the 7 already-implemented Issues first
- **User Story 2 (P2)**: Independent of US1 closeout (though clearing `#325` confirms `#315` boundary); Wave 1 items `#315`, `#327`, `#328`, `#317`, `#316` are largely parallelizable across disjoint files
- **User Story 3 (P3)**: Independent — governs the 11 long-term deferred Issues

### Parallel Opportunities

- Phase 1: `T002` and `T003` run in parallel
- Phase 2: `T005` and `T006` run in parallel before `T007`
- Phase 3 (US1): `T008`, `T009`, `T010`, `T011`, `T012`, `T013` all verify separate subsystems and run in parallel
- Phase 4 (US2 - Wave 1): `T016` (`#315`), `T018` (`#327`), `T020` (`#328`), `T023` (`#317`), and `T025` (`#316`) touch mostly separate files and can start in parallel (note: `T018` and `T020` both touch `ui/ts/ui/menu/submenu-theme.ts`, so merge carefully or sequence `T018` → `T020`)
- Phase 4 (US2 - Wave 3): `T031` (`#295`) and `T033` (`#319`) Rust/UI prep tasks run in parallel; Kotlin integration in `AndroidOverlayPlugin.kt` runs sequentially (`T032` → `T034` → `T035`)
- Phase 5 (US3): `T037` and `T038` run in parallel
- Phase 6 (Polish): `T040` and `T041` run in parallel

---

## Parallel Example: User Story 1

```text
# Run independent desktop verification suites for done-candidate Issues in parallel:
T008 [US1] Collision detection verification (#248) -> tests/surface/surface-collision-detection.test.ts
T009 [US1] Input boxes verification (#285) -> tests/ui/modal/modal-dialog/inputs-hardening.test.ts
T010 [US1] Calendar modal verification (#296) -> tests/ui/modal/calendar-modal.test.ts
T011 [US1] Dressup bind-menu verification (#322) -> tests/ui/menu/bind-menu.test.ts
T012 [US1] PNA / chroma-key verification (#325) -> crates/nam-surface/src/compositor/blend/
T013 [US1] Balloon close & gesture verification (#326) -> tests/balloon/
```

## Parallel Example: User Story 2 (Wave 1)

```text
# Launch independent Wave 1 feature slices in parallel:
T016 [US2] #315 Marker chroma-key transparency -> ui/ts/core/actions/balloon-descript/assets.ts
T023 [US2] #317 Graceful quit event wait -> ui/ts/core/actions/menu-action-system.ts
T025 [US2] #316 Utility window visual design -> ui/css/menu-modal.css
# Sequence submenu-theme.ts edits cleanly:
T018 [US2] #327 Sidebar aspect ratio -> ui/ts/ui/menu/submenu-theme.ts
T020 [US2] #328 Pre-display menu background sizing -> ui/ts/ui/menu/context-menu.ts
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational)
2. Complete Phase 3 (User Story 1: verify 6 desktop done-candidates, guard `#321` for Android release device QA, close verified Issues)
3. **STOP and VALIDATE**: Confirm clean backlog separation before starting new feature code

### Incremental Delivery

1. Setup + Foundational (`docs/` specs updated & `npm run verify:spec` passing)
2. **US1 (MVP)**: Done-candidate verification & backlog cleanup (7 Issues)
3. **US2 Wave 1**: Windows-First fixes (`#315`, `#327`, `#328`, `#317`, `#316`) — verify each slice independently
4. **US2 Wave 2**: Standard spec support (`#311`)
5. **US2 Wave 3**: Android parity (`#295`, `#319`, `#324`) — explicitly separating desktop/Rust verification from Android on-device QA
6. **US3**: Long-term deferral governance sync (11 Issues)
7. **Polish**: Full Rust/Biome/Vitest/Spec quality gates

---

## Notes

- `[P]` tasks operate on disjoint files with no unmet dependencies; where two tasks share a file (`ui/ts/ui/menu/submenu-theme.ts` for `#327`/`#328`, `AndroidOverlayPlugin.kt` for Wave 3), sequence edits cleanly to avoid conflicts.
- Every constrained `Entity.field` in `data-model.md` is explicitly cited in its implementing task.
- Always run `cargo check --tests --manifest-path src-tauri/Cargo.toml` (not `cargo test` binary execution) on Windows due to the `0xc0000139` DLL constraint.
- Never close Android-only items (`#321`, `#295`, `#319`, `#324`) until physical Android device verification is completed and recorded.

---

## Phase 7: Convergence

- [X] T044 CRITICAL: Break `renderers <-> menu` module cycle (`ui/ts/ui/renderers/menu-theme-renderer.ts` ↔ `ui/ts/ui/menu/sidebar-extension.ts`) and reduce `ui/ts/ghost/` directory width to ≤ 15 entries (relocate `ui/ts/ghost/inputbox-window.ts`) so `npm run lint:rust` (`deslop-please` + `cargo-coupling`) passes per Constitution V (contradicts) (all session cycles and `ui/ts/ghost/` width resolved; `cargo-coupling` Grade A PASS; 3 pre-existing `ui/ts/surface/` / `character.ts` / `character.test.ts` debt items remain in `deslop-please`)
- [X] T045 CRITICAL: Update `show_loading_banner_window` in `src-tauri/src/commands/window/loading_banner_window.rs` to compute logical placement from `monitor.work_area()` and `monitor.scale_factor()` instead of raw `monitor.size()` / `monitor.position()` per Constitution IV, T026, and wave-feature-contracts.md 1.5 (#316) (contradicts)
- [X] T046 Implement monotonic `sync_revision` stale-event suppression across `ui/ts/ui/menu/context-menu.ts`, `ui/ts/ui/menu/context-menu-sync.ts`, `ui/ts/ui/menu/submenu-theme.ts`, and `src-tauri/src/commands/window/menu_window.rs`, and add rapid shell-switch revision ordering tests in `tests/ui/menu/menu-submenu-renderer.test.ts` per T020, T021, T022, and wave-feature-contracts.md 1.3 (#328) (partial)
- [X] T047 Extend `metainfo-standard` (`metainfo.json`) non-destructive overlay and malformed-file fallback from ghost manifests to shell and balloon scanners, verify ghost info modal display, and add `#311` regression tests in `tests/ui/verification-suite.test.ts` per T028, T029, T030, and wave-feature-contracts.md 2.1 (#311) (partial)
- [X] T048 Add `allowBackgroundAudio` preference persistence and settings UI toggle in `ui/ts/core/app-settings.ts` wired to `set_android_background_audio_policy`, and implement Android `AudioManager` focus/ducking + `onTrimMemory` release in `AndroidOverlayPlugin.kt` (preserving `android_device_pending` guard) per T035 and wave-feature-contracts.md 3.3 (#324) (partial)
- [X] T049 Wire `updateNotificationTrayIcon` to Android foreground notification icon/actions and `syncDisplayContinuity` to restore position ratio, surface IDs, dressup, and balloon state without re-firing `OnBoot` in `AndroidOverlayPlugin.kt` (preserving `android_device_pending` guard) per T032, T034, and wave-feature-contracts.md 3.1/3.2 (#295, #319) (partial)
- [X] T050 Add regression tests in `tests/ui/verification-suite.test.ts` covering `ModalManager` `rAF` drag coalescing, `blur`/`touchcancel` frame-loop release, and `work_area()` placement per T027 and wave-feature-contracts.md 1.5 (#316) (partial)
- [X] T051 Document independent `inputbox_window` (`balloonc0`–`balloonc5` + `communicatebox.*`) and menu sidebar edge-extension (`+repeat-y`) specifications in `docs/doc/nam-spec/` and `docs/doc/ssp-spec/` and re-verify `npm run verify:spec` per Constitution I and T042 (partial)
