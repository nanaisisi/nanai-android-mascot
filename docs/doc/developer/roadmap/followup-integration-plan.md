# フォローアップ実装計画（シェルマウス連携・WASM 移行・`.ssg` 互換）

本文書では、検討書・移行計画として整理されている以下の 3 トラックについて、着手時の作業単位・対象ファイル・完了条件を計画としてまとめます。全体ロードマップとの位置づけは [implementation-roadmap.md](./implementation-roadmap.md) および [deferred-implementation-plan.md](./deferred-implementation-plan.md) を参照してください。

| トラック | 元ドキュメント | 推奨優先度 | 位置づけ |
| :--- | :--- | :--- | :--- |
| **Track 1: シェルマウス×SHIORI 連携強化** | [shell-mouse-shiori-integration-study.md](../../proposals/studies/shell-mouse-shiori-integration-study.md) | 高（直近・Issue 化推奨） | 既存マウス操作の仕様準拠・体験仕上げ |
| **Track 2: TS → WASM 移行（Phase 4〜5）** | [ts-to-wasm-migration-plan.md](../../proposals/sensitive/ts-to-wasm-migration-plan.md) | 中（要慎重検討・段階実施） | コアロジックの Rust SSOT 化完了 |
| **Track 3: SSP `.ssg` セーブデータ共有互換** | [ssp-config-compatibility-and-portability-study.md](../../proposals/studies/ssp-config-compatibility-and-portability-study.md) | 低（将来拡張） | SSP とのゴーストセーブデータ相互運用 |

---

## Track 1: シェルマウス操作・SHIORI 連携強化

- **目的**: 実装済みのマウスイベント送信・誤動作抑制を土台に、ukadoc 仕様準拠と実ゴースト辞書との噛み合わせを仕上げる。
- **主な作業**:
  - [x] **1.1 パッシブモード・再生状態との連動整理**
    - `\![enter,passivemode]` 中の `OnMouseDragStart` / `OnMouseDragEnd` 抑止を `buttons.ts` へ実装済み（ukadoc 準拠）。
    - `isTimeCriticalPlaying` 中のイベント抑止を実装済み。
  - [x] **1.2 `surfaces.txt` メタデータと視覚フィードバック連携**
    - [surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts) / [hover-wheel.ts](../../../../ui/ts/surface/interaction/hover-wheel.ts) / [geometry.ts](../../../../ui/ts/surface/character/geometry.ts) に `resolveCursor` および `.cur` / `.ani` アセット URL 解決を実装済み（実ゴーストでの最終確認は実機 QA）。
  - [x] **1.3 実ゴースト辞書との撫で・ジェスチャ感度チューニング**
    - `OnMouseGesture` の回転ジェスチャ（`circle.cw` / `circle.ccw`）を [gesture-geometry.ts](../../../../ui/ts/surface/interaction/drag/gesture-geometry.ts) / [drag-handler.ts](../../../../ui/ts/surface/interaction/drag-handler.ts) へ実装済み。
    - `STROKE_THRESHOLD` の設定値化（`mouseStrokeThreshold` / `getConfiguredStrokeThreshold`）を [constants.ts](../../../../ui/ts/surface/interaction/drag/constants.ts) へ実装済み（実ゴーストでの最終感度調整は実機 QA）。
  - [x] **1.4 内蔵モック SHIORI の反応拡充**
    - [mock.rs](../../../../crates/nam-engine/src/shiori/engine/mock.rs) に `OnMouseClick` / `OnMouseDoubleClick` / `OnMouseMove` / `OnMouseGesture` 応答を実装済み。
- **対象ファイル・仕様**:
  - [ui/ts/core/events/mouse.ts](../../../../ui/ts/core/events/mouse.ts), [ui/ts/surface/character.ts](../../../../ui/ts/surface/character.ts), [ui/ts/surface/surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts), [crates/nam-engine/src/shiori/engine/mock.rs](../../../../crates/nam-engine/src/shiori/engine/mock.rs)
  - 仕様: [docs/ukadoc-spec/list/shiori-event/mouse/index.md](../../../ukadoc-spec/list/shiori-event/mouse/index.md)

---

## Track 2: TypeScript → WASM (Rust) 移行（Phase 4〜5）

- **目的**: Phase 1〜3（型生成・パーサー完全移行・さくらスクリプト再生エンジン移行）に続き、残存する SERIKO / 画像合成 / SSTP・FMO ロジックを Rust 側へ集約し、TS 側を UI・DOM ブリッジへ純化する。
- **前提方針**: 責務境界・データ契約への影響が大きいため、Phase ごとにテストを維持したまま段階的に進める。
- **主な作業**:
  - [x] **2.1 Phase 4 完了: SERIKO アニメーション & 画像合成エンジンの整理**
    - `ui/ts/surface/animation/` および `ui/ts/surface/compositor/` の旧 TS ロジックは撤去済みであり、Rust / WASM 側へ集約済み。
  - [x] **2.2 Phase 5 完了: SSTP / FMO ドメインの WASM 移行**
    - [sstp-fmo-actions.ts](../../../../ui/ts/core/actions/sstp-fmo-actions.ts) の SSTP パース処理は `wasmBridge.parseSstpRequest` へ接続済み（非 WASM 環境フォールバックおよび Tauri IPC ブリッジは意図的に維持）。
- **完了条件**:
  - 各ステップごとに `npm test`・`npm run typecheck`・`npx @biomejs/biome check` が通過すること。
  - `cargo check --tests --manifest-path src-tauri/Cargo.toml` および `cargo fmt --check --manifest-path src-tauri/Cargo.toml` が通過すること。

---

## Track 3: SSP `.ssg` セーブデータ共有互換

- **目的**: SSP の [セーブデータ共有](../../../ukadoc-ssp/config/saveshare.md)（`ゴーストのID.ssg`）と相互運用し、ベースウェア設定（設定スロット ZIP）とは独立してゴースト側の SHIORI セーブデータを SSP / NAM 間・端末間で共有できるようにする。
- **主な作業**:
  - [x] **3.1 `.ssg` フォーマット・対象ファイル仕様の確定**
    - [ssg_share.rs](../../../../src-tauri/src/common/config_profiles/ssg_share.rs) にて `yaya_variable.cfg` / `satori_savedata.txt` 等を対象とする ZIP 構造・責務境界を実装。
  - [x] **3.2 `.ssg` エクスポート／インポートの Rust 実装**
    - `export_ghost_ssg` / `import_ghost_ssg`（`*.bak` バックアップ＆ロールバック、パストラバーサル検証付き）を実装・登録済み。
  - [x] **3.3 起動時・終了時の同期ルールと競合保護**
    - `sync_ghost_ssg` にて 5 秒差ルール（`SSG_SYNC_THRESHOLD_SECS = 5`）に基づく同期判定を実装済み（起動・終了フック自動連携は将来拡張）。
  - [ ] **3.4 共有フォルダ・SAF 連携 UI**
    - [settings-templates.ts](../../../../ui/ts/ui/templates/settings-templates.ts) / [modal-settings-handlers.ts](../../../../ui/ts/ui/modal/modal-settings-handlers.ts) へ `.ssg` 書き出し／取り込み／同期 UI を接続済み（Android 実機 SAF 連携は実機 QA 対象）。
