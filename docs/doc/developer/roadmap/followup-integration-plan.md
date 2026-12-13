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
  - [ ] **1.1 パッシブモード・再生状態との連動整理**
    - `\![enter,passivemode]` 中に `OnMouseDragStart` / `OnMouseDragEnd` を抑止する（ukadoc 準拠）。
    - `isTimeCriticalPlaying` 中の連打やジェスチャ途中状態のクリーンアップ整合性を確認・補正する。
    - `OnMouseUp` / `OnMouseClick` の排他とダブルクリック・右クリック時のメニュー抑止優先度を調整する。
  - [ ] **1.2 `surfaces.txt` メタデータと視覚フィードバック連携**
    - [surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts) の `getCursorForCollision` 結果をホバー時の `pointer` 固定表示へ接続し、`.cur` / `.ani` アセットによるカスタムカーソル切り替えに対応する。
    - `\s[...]` や SERIKO アニメーション（`collisions` 付き）直後に `currentCollisions` / `nocontextmenuParts` / `nodragParts` が遅延なく同期されることを検証する。
  - [ ] **1.3 実ゴースト辞書との撫で・ジェスチャ感度チューニング**
    - `OnMouseMove` の `STROKE_THRESHOLD = 40`（40px）およびリセット条件を実ゴースト（里々・YAYA 等）で検証し、必要に応じて設定値化する。
    - `OnMouseGesture` の回転ジェスチャ（`circle.cw` / `circle.ccw`）およびドラッグ途中通知の対応要否を決定・実装する。
  - [ ] **1.4 内蔵モック SHIORI の反応拡充**
    - [mock.rs](../../../../crates/nam-engine/src/shiori/engine/mock.rs) に `Reference4`（`head` / `bust` 等）に応じた `OnMouseMove`（連続撫で）・`OnMouseDoubleClick`・`OnMouseGesture` 応答を追加し、外部ゴーストなしでも操作感を検証可能にする。
- **対象ファイル・仕様**:
  - [ui/ts/core/events/mouse.ts](../../../../ui/ts/core/events/mouse.ts), [ui/ts/surface/character.ts](../../../../ui/ts/surface/character.ts), [ui/ts/surface/surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts), [crates/nam-engine/src/shiori/engine/mock.rs](../../../../crates/nam-engine/src/shiori/engine/mock.rs)
  - 仕様: [docs/ukadoc-spec/list/shiori-event/mouse/index.md](../../../ukadoc-spec/list/shiori-event/mouse/index.md)

---

## Track 2: TypeScript → WASM (Rust) 移行（Phase 4〜5）

- **目的**: Phase 1〜3（型生成・パーサー完全移行・さくらスクリプト再生エンジン移行）に続き、残存する SERIKO / 画像合成 / SSTP・FMO ロジックを Rust 側へ集約し、TS 側を UI・DOM ブリッジへ純化する。
- **前提方針**: 責務境界・データ契約への影響が大きいため、Phase ごとにテストを維持したまま段階的に進める。
- **主な作業**:
  - [ ] **2.1 Phase 4 完了: SERIKO アニメーション & 画像合成エンジンの整理**
    - `ui/ts/surface/animation/`（タイマー・フレーム進行管理）の残存ロジックを精査し、Rust / WASM 側へ移行・TS 側を薄い駆動ブリッジへ縮退する。
    - `ui/ts/surface/compositor/`（レイヤー合成計算）の計算ロジックを精査し、Rust 側の計算結果のみを描画に使う構成へ整理する。
  - [ ] **2.2 Phase 5 完了: SSTP / FMO ドメインの WASM 移行**
    - `ui/ts/core/actions/sstp-fmo-actions.ts` に残る SSTP プロトコル構築・解析および FMO データパースを Rust の `sstp_fmo.rs` へ完全移行する。
- **完了条件**:
  - 各ステップごとに `npm test`・`npm run typecheck`・`npx @biomejs/biome check` が通過すること。
  - `cargo check --tests --manifest-path src-tauri/Cargo.toml` および `cargo fmt --check --manifest-path src-tauri/Cargo.toml` が通過すること。

---

## Track 3: SSP `.ssg` セーブデータ共有互換

- **目的**: SSP の [セーブデータ共有](../../../ukadoc-ssp/config/saveshare.md)（`ゴーストのID.ssg`）と相互運用し、ベースウェア設定（設定スロット ZIP）とは独立してゴースト側の SHIORI セーブデータを SSP / NAM 間・端末間で共有できるようにする。
- **主な作業**:
  - [ ] **3.1 `.ssg` フォーマット・対象ファイル仕様の確定**
    - `ゴーストのID.ssg` のアーカイブ形式および同梱対象（`yaya_variable.cfg`、`satori_savedata.txt` 等、`ghost/<name>/ghost/master/` 配下の標準セーブファイル）の仕様を整理し、仕様書へ記録する。
    - ベースウェア設定スロット（`profiles/<slot>/`）とは責務・保存先を混在させない境界を明文化する。
  - [ ] **3.2 `.ssg` エクスポート／インポートの Rust 実装**
    - 指定ゴーストのセーブデータ群を `.ssg` として書き出し・取り込みするコマンドを実装する。
    - 取り込み前には既存セーブデータのバックアップ（`*.bak`）を必ず作成し、失敗時にロールバックできるようにする。
  - [ ] **3.3 起動時・終了時の同期ルールと競合保護**
    - SSP 準拠の「5 秒差ルール」に相当するタイムスタンプ比較・上書き確認ロジックを設計・実装する（ゴースト起動前・終了後など SHIORI 非ロック時の安全なタイミングに限定）。
  - [ ] **3.4 共有フォルダ・SAF 連携 UI**
    - Windows の同期フォルダ（OneDrive / Dropbox 等）指定および Android の SAF 経由による `.ssg` 入出力導線を設定画面へ追加する。
