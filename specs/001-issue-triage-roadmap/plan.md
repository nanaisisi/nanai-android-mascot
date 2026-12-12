# Implementation Plan: Open Issue Triage & Execution Roadmap

**Branch**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-issue-triage-roadmap/spec.md`

## Summary

2026-12-06 時点で OPEN の全 27 件の GitHub Issue を「実行済み（検証・クローズ候補）7 件」「実行予定 9 件（Wave 1〜3）」「長期待機 11 件」へ整理し、検証・クローズ作業および Wave 1〜3 の段階的実装・品質ゲート運用を迷いなく実行するための設計・検証計画を策定する。
技術方針としては、プロジェクト憲法に従い **仕様先行（`docs/doc/ssp-spec/`, `docs/doc/nam-spec/`）→ Windows 先行検証（Wave 1〜2）→ Android 段階展開（Wave 3）** の順序を厳守し、既存のフレームワークレス TypeScript + Vite / Rust Tauri v2 / `nam-surface`・`nam-engine` クレート境界を崩さず差分実装・検証する。

## Technical Context

**Language/Version**: Rust 2024 (workspace), TypeScript ~7.0 / Vite 8, CSS3, Kotlin (Android overlay plugin)
**Primary Dependencies**: Tauri v2 (`2.13`), `tauri-specta`, `wasm-bindgen` / `wasm-pack`, Vitest 5, Biome 2, `deslop-please`, `cargo-coupling`, GitHub CLI (`gh`)
**Storage**: ローカルファイルシステム（設定スロット `profiles/<slot>/profile.toml`、ゴースト/バルーン `descript.txt`・`surfaces.txt`・`metainfo`、仕様ドキュメント `docs/`・`specs/`）
**Testing**: Vitest (`npm test`, `npm run verify:conformance`, `npm run verify:ui`), Rust コンパイル検証 (`cargo check --tests --manifest-path src-tauri/Cargo.toml`), 仕様整合チェック (`npm run verify:spec`), 構造品質ゲート (`npm run lint:rust`), Biome (`npx @biomejs/biome check`)
**Target Platform**: Windows 11 デスクトップ（先行検証）および Android 10+ / API 29+（段階展開・実機検証分離）
**Project Type**: Tauri v2 クロスプラットフォーム・デスクトップ／モバイルアプリ + ドメイン分割 Rust ワークスペース + GitHub Issue トリアージ運用
**Performance Goals**: ドラッグ追従・バルーン同期・ユーティリティウィンドウ移動で 60fps 相当の `requestAnimationFrame` コアレスを維持し、マーカー透過処理による初期描画遅延やメモリ二重保持を発生させない
**Constraints**: Windows 環境では `cargo test` バイナリ実行が `0xc0000139` 制約を受けるため `cargo check --tests` / `cargo fmt --check` を使用。Android 実機未検証項目は必ず明示区別。公開 Markdown では相対パスのみ・テーブル内 `<br>` およびインライン HTML 禁止
**Scale/Scope**: OPEN Issue 27 件（実行済み検証 7 件、Wave 1 実行 5 件、Wave 2 規格対応 1 件、Wave 3 Android 対応 3 件、長期待機管理 11 件）

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 憲法原則 | Phase 0 開始前チェック | Phase 1 設計後再チェック | 根拠・適用策 |
| :------- | :--------------------- | :----------------------- | :----------- |
| I. Specification-First & Compatibility Integrity | PASS | PASS | Wave 1〜3 の各 Issue 着手前に `docs/doc/ssp-spec/`・`docs/doc/nam-spec/` の対象仕様書を更新し、`npm run verify:spec` を必須ゲートとする |
| II. Windows-First Validation & Progressive Android Parity | PASS | PASS | Wave 1（`#315`, `#327`, `#328`, `#317`, `#316`）および Wave 2（`#311`）を Windows 先行で完了し、Wave 3（`#295`, `#319`, `#324`）と `#321` は Android 側実装有無・実機未検証状態を明示管理する |
| III. WebView-Led Hybrid Architecture & Memory Discipline | PASS | PASS | マーカークロマキー（`#315`）は既存の透過処理パイプライン（`nam-surface` または Canvas/CSS 処理）を統一利用し二重保持を避ける。ユーティリティウィンドウ移動（`#316`）は `rAF` コアレス・インフライト制御を厳守する |
| IV. Workspace-Basis Windowing & HiDPI Invariants | PASS | PASS | `#316`・`#328` のウィンドウ配置・移動・サイドバー比率（`#327`）は `monitor.work_area()` と HiDPI `scaleFactor` を一貫適用し、バルーン Y 軸クランプ・シェル自由配置を破壊しない |
| V. Modular Crate Boundaries & Structural Quality Gates | PASS | PASS | 新規クレート追加は行わず既存クレート境界（`nam-surface`, `nam-engine`, `nam-vfs`, `src-tauri`, `tauri-plugin-android-overlay`）内で設計し、`npm run lint:rust`（Grade B+ / Critical 0 / High 0 / 循環 0）を必須ゲートとする |
| VI. Rights, Licensing & Attribution Transparency | PASS | PASS | `#311`（`metainfo-standard`）対応時も UKADOC 準拠クレジットを維持し、外部アセット・ライセンス表記の整合を崩さない |

## Project Structure

### Documentation (this feature)

```text
specs/001-issue-triage-roadmap/
├── plan.md                                 # This file (/speckit-plan command output)
├── research.md                             # Phase 0 output (touchpoints, decisions, deferral rules)
├── data-model.md                           # Phase 1 output (triage & Wave 1-3 state models)
├── quickstart.md                           # Phase 1 output (runnable verification & gate guide)
├── contracts/
│   ├── issue-triage-workflow.md            # GitHub Issue triage, close, and escalation contracts
│   └── wave-feature-contracts.md           # UI / IPC / Spec contracts for Wave 1-3 issues
├── checklists/
│   └── requirements.md                     # Spec quality checklist (/speckit-specify output)
└── tasks.md                                # Phase 2 output (/speckit-tasks - NOT created here)
```

### Source Code (repository root)

```text
docs/
└── doc/
    ├── ssp-spec/
    │   ├── external-specs/menu-bitmap/                         # #327 サイドバー画像比率仕様
    │   └── window-snap-inferred-spec.md                        # #316 ウィンドウ移動・配置整合
    └── nam-spec/
        ├── android-unified-overlay.md                          # #319, #321 オーバーレイ連続性
        ├── ghost/standard-ghost-spec/                          # #311 metainfo-standard 仕様
        ├── platform/android-overlay-and-service-spec/          # #295, #324 通知・音声・トレイ再利用
        ├── shiori-script/sakura-script-and-balloon-spec/       # #315 マーカー・クロマキー仕様
        ├── shiori-script/shiori-integration/                   # #317 終了イベント待機仕様
        └── ui/
            ├── context-menu-spec/                              # #328 シェル間メニュー切替
            ├── shell-menu-pictures-spec/                       # #327 サイドバー比率・表示規定
            └── submenu-window-spec/                            # #328 サブメニュー切替整合

crates/
├── nam-surface/src/compositor/blend/
│   ├── chromakey.rs                                            # #315, #325 クロマキー透過基盤
│   └── pna.rs                                                  # #325 PNA 透過基盤
├── nam-vfs/src/                                                # #311 metainfo ファイル読込
├── nam-engine/src/                                             # #311, #317 ゴースト情報・終了状態管理
└── tauri-plugin-android-overlay/
    ├── src/                                                    # #295, #319, #324 Rust プラグイン層
    └── android/src/main/java/com/nanai_android_mascot/plugin/overlay/
        └── AndroidOverlayPlugin.kt                             # #295, #319, #321, #324 Kotlin ネイティブ層

src-tauri/src/
├── commands/
│   ├── android.rs                                              # #295, #319, #324 Android コマンド層
│   └── window/
│       ├── menu_window.rs                                      # #327, #328 メニュー可視化前サイズ確定・制御
│       └── loading_banner_window.rs                            # #316 補助ウィンドウ制御参照
├── invoke/android_overlay_ipc.rs                               # #319 オーバーレイ IPC 連携
└── tray/                                                       # #295 トレイ画像資産（Android 通知・メニューボタン再利用元）

ui/
├── css/
│   ├── context-menu.css                                        # #327 サイドバー比率スタイル
│   └── menu-modal.css                                          # #316 ユーティリティウィンドウ装飾・移動
└── ts/
    ├── core/
    │   ├── actions/
    │   │   ├── balloon-descript/assets.ts                      # #315 マーカー画像アセット読込・透過
    │   │   ├── menu-action-dispatcher.ts                       # #328 シェル間メニューアクション
    │   │   └── menu-action-system.ts                           # #317 終了イベント待機フロー
    │   └── app/lifecycle.ts                                    # #317 アプリ終了ライフサイクル
    ├── ghost/balloon-marker-dom.ts                             # #315 マーカー DOM 描画・更新
    ├── surface/interaction/transparency.ts                     # #315, #325 フロント透過処理連携
    └── ui/
        ├── menu/
        │   ├── context-menu.ts                                 # #327, #328 メニュー表示前背景・サイズ確定
        │   ├── context-menu-sync.ts                            # #328 シェル切替時の背景・メニュー状態同期
        │   ├── submenu-renderer.ts                             # #328 サブメニュー再描画
        │   └── submenu-theme.ts                                # #327 サイドバー比率・#328 背景事前プリロード
        └── modal/                                              # #311 情報表示・#316 ユーティリティウィンドウ

tests/
├── balloon/                                                    # #326 回帰検証
├── ghost/                                                      # #315 マーカー回帰検証
├── surface/                                                    # #248, #325 検証
└── ui/                                                         # #285, #296, #316, #322, #327, #328 検証
```

**Structure Decision**: 新規サブプロジェクトや独立クレートは増やさず、既存の Tauri v2 ワークスペース構造（`docs/`・`crates/`・`src-tauri/`・`ui/`・`tests/`）上で Issue ごとに仕様書→コア/UI 実装→テストを垂直スライスとして進める。これにより `cargo-coupling` の品質ゲート（Grade B+ / 循環 0）と Constitution Principle V を維持する。

## Complexity Tracking

Constitution Check に違反項目はないため、特例・複雑性の正当化記録は不要である。
