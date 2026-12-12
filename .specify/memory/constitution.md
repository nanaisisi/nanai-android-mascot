<!--
Sync Impact Report (temporary scratch material — remove before commit)
- Version change: (unratified template) → 1.0.0
- Modified principles:
  - [PRINCIPLE_1_NAME] → I. Specification-First & Compatibility Integrity
  - [PRINCIPLE_2_NAME] → II. Windows-First Validation & Progressive Android Parity
  - [PRINCIPLE_3_NAME] → III. WebView-Led Hybrid Architecture & Memory Discipline
  - [PRINCIPLE_4_NAME] → IV. Workspace-Basis Windowing & HiDPI Invariants
  - [PRINCIPLE_5_NAME] → V. Modular Crate Boundaries & Structural Quality Gates
  - (added) → VI. Rights, Licensing & Attribution Transparency
- Added sections:
  - Technical & Architectural Constraints
  - Development Workflow & Quality Gates
- Removed sections: None
- Follow-up TODOs: None (all placeholders populated from AGENTS.md, README.md, Cargo.toml, package.json, and docs/doc/developer/process/development-approach.md)
-->

# Nanai Android Mascot Constitution

## Core Principles

### I. Specification-First & Compatibility Integrity

ウィンドウ位置制御・スナップ・ショートカット・SSP 互換動作・Android オーバーレイ仕様など、外部挙動や互換仕様に関わる変更は、実装前に `docs/doc/ssp-spec/` または `docs/doc/nam-spec/` 配下の該当仕様書を確認・更新しなければならない（MUST）。
独自仕様（`docs/doc/nam-spec/`）と SSP 等の互換・推測仕様（`docs/doc/ssp-spec/`）は明確に分離し、暗黙の挙動を検証なしに推測で実装してはならない（MUST NOT）。既存の伺か（UKAGAKA）規格（`descript.txt`、`surfaces.txt`、さくらスクリプト、SHIORI/3.0）を最大限尊重する。
`docs/` を更新した際は必ず `npm run verify:spec` を実行し、リンク切れ・未登録仕様・テーブル破損がないことを確認しなければならない（MUST）。また、リポジトリ内の公開 Markdown では相対パスのみを使用し、テーブル内 `<br>` および装飾目的のインライン HTML タグを使用してはならない（MUST NOT）。

**根拠**: 仕様書を唯一の信頼源（Single Source of Truth）とすることで、SSP 互換性の破壊や独自拡張との混同を防ぎ、長期的な保守性と透明性を担保するため。

### II. Windows-First Validation & Progressive Android Parity

新機能および互換レイヤーは、原則として Windows デスクトップ環境で先行実証（Windows First）した上で、検証済みの資産を Android 環境へ段階展開しなければならない（MUST）。
Rust 側コマンドやネイティブ連携インターフェースを追加した際に、Android 側（`MainActivity.kt` 等の Kotlin/Java ハンドラ）が未実装またはスタブ状態である場合は、実装済み機能と明確に区別し、未実装箇所および実機未検証である旨をドキュメント・タスク・報告に明示しなければならない（MUST）。
Android 10+ の W^X ポリシーおよび Google Play の Dynamic Code Loading（DCL）規約を遵守し、配信ルート別の動的モジュール方針（標準の静的同梱、Google Play 版の Dynamic Feature Modules、GitHub・野良 APK 版の外部 `.so` サイドローディングおよび WebView V8 WASM）から逸脱してはならない（MUST NOT）。

**根拠**: プラットフォーム固有制約とコア仕様の混在による複雑化を防ぎつつ、ストア規約違反や「動作未確認の実装済み扱い」による品質事故を排除するため。

### III. WebView-Led Hybrid Architecture & Memory Discipline

UI 描画・インタラクション層は、重量級 UI フレームワークを排した TypeScript + Vite + HTML5 Canvas 2D / CSS3 および WebView (Chromium V8) 上の WASM（`wasm-pack` による `nam-wasm`）が担い、SHIORI 実行制御・仮想ファイルシステム（VFS）・OS 透過・ウィンドウ管理は軽量な Rust / Native バックエンドが担う責務分離を維持しなければならない（MUST）。
画像データや大規模バッファを Rust ヒープと JS (V8) ヒープで二重保持してはならず（MUST NOT）、通常ビルドにおいて Rust 側に重い WASM インタープリタ（`wasmi` 等）を常駐させる二重ランタイム構成を導入してはならない（MUST NOT）。
ドラッグ中の `#coord-popup` 更新やキャラクター移動に伴うバルーン追従（`sync_character_balloon`）には、固定周期の `setInterval` や未制御の `mousemove` ごとの IPC 送信を使用してはならない（MUST NOT）。必ず `requestAnimationFrame`（必要時は 16ms フォールバック）によるフレーム単位コアレス、前フレームとの差分スキップ、IPC インフライト制御、およびドラッグ終了・`blur`・`touchcancel` 時の確実なフレームループ解放を実装しなければならない（MUST）。

**根拠**: デスクトップ常駐および Android モバイル環境におけるメモリ膨張（Windows 800MB 問題・Android LMK 強制終了）を防ぎ、60fps クラスの追従応答性を維持するため。

### IV. Workspace-Basis Windowing & HiDPI Invariants

初期配置・リセット位置・ボーダー判定・モニタースナップの基準領域には、モニター全体ではなく OS タスクバー・Dock を除いたワークスペース（`monitor.work_area()`）を使用し、論理座標と物理座標の換算には `scale_factor()` / `scaleFactor` を一貫して適用しなければならない（MUST）。
**バルーンウィンドウ**は、縦方向（`Y`）を `[work_y, work_y + work_h - height]` へ厳格クランプ（高さが `work_h` 以上の場合は `work_y` 固定）し、初期表示・リサイズ・追従同期・ドラッグ後オフセット保存の全経路に適用しなければならない（MUST）。横方向（`X`）は制限しない。`#coord-popup` は `Offset: <x>,<y>` と `Reset: Ctrl+Shift+F10` の 2 行を表示し、`Ctrl+Shift+F10` でバルーン位置を初期化できなければならない（MUST）。
**シェル（キャラクター）ウィンドウ**は、移動・配置の境界クランプを行わず画面外・タスクバー領域を含む自由配置を許可する（初期未設定・リセット時のみ `work_area()` 基準）。スナップ（`Initial` / `Monitor` / `Character`）は X/Y 軸独立で判定し、`Ctrl` 押下中は一時無効化する。`#coord-popup` は `<x>,<y>`（スナップ中の軸のみ併記し `None` は省略）と `Press Ctrl to disable` の 2 行を表示し、`Ctrl+Shift+F12` でシェル位置を初期化できなければならない（MUST）。

**根拠**: マルチモニター・HiDPI・タスクバー配置差に起因するウィンドウ迷子や操作不整合を防ぎ、デスクトップマスコットとして一貫した操作体験を保証するため。

### V. Modular Crate Boundaries & Structural Quality Gates

Rust ワークスペースはドメイン責務ごとのクレート分割（`src-tauri`、`nam-engine`、`nam-wasm`、`nam-surface`、`nam-shiori-vm`、`nam-vfs`、`tauri-plugin-android-overlay`）を維持し、クレート間およびモジュール間の循環依存を発生させてはならない（MUST NOT）。
Rust のモジュール構成やクレート間依存を変更した場合は `npm run lint:rust`（`deslop-please` および `cargo-coupling`）を実行し、`.coupling.toml` の品質ゲート（Grade B+ 以上、Critical 0 / High 0 / 循環 0）を通過しなければならない（MUST）。正当な理由なく `.deslop-please.allow` に新規例外を追加してはならない（MUST NOT）。
定番 SHIORI（里々 / YAYA / 華和梨）は `build.rs` + `cc` による静的同梱（Static Linking）を標準方針とし、Windows 向け既存 DLL 互換機能は `libloading` および 32bit ブリッジホスト（`shiori-host32`）として境界を分離維持しなければならない（MUST）。

**根拠**: 密結合化や構造負債の蓄積を機械的ゲートで継続的に抑止し、クロスプラットフォーム展開と安全なリファクタリングを両立するため。

### VI. Rights, Licensing & Attribution Transparency

本プロジェクトのオリジナルコードに適用するデュアルライセンス（`MIT OR Apache-2.0`）、および同梱・参照する外部資産（UKADOC / SSP 仕様、YAYA、里々、華和梨、サードパーティ依存パッケージ）の著作権表示・許諾条件を厳格に維持・遵守しなければならない（MUST）。
標準同梱アセット（`assets/ghost/mock_nanai` 等）は自作または利用許諾が明確なオープンライセンス素材のみを使用し、同梱ディレクトリ内の `readme.txt` / `LICENSE` および `THIRD-PARTY-NOTICES.md`、`docs/credits-and-license.md` における出典・ライセンス表記の整合性を保たなければならない（MUST）。

**根拠**: 伺かコミュニティおよびオープンソースエコシステムへの敬意と法的コンプライアンスを確実に担保し、安全な配布・コントリビューションを継続するため。

## Technical & Architectural Constraints

- **コア技術スタック**: バックエンドは Rust 2024 + Tauri v2 (`src-tauri`) およびドメイン分割クレート群、SHIORI は C++ 静的リンク（`cpp/`）を標準とする。フロントエンドはフレームワークレスの TypeScript + Vite + HTML5 Canvas 2D / CSS3 + `wasm-pack` 生成の `nam-wasm`（`ui/ts/core/wasm/pkg`）とし、重量級 UI フレームワーク（React / Vue 等）は導入してはならない（MUST NOT）。
- **型安全な IPC 契約**: Rust-TypeScript 間のコマンド・型定義（`tauri-specta` により生成される `ui/bindings.ts` 等）を変更した場合は必ず再生成し、フロントエンド型チェック（`npm run typecheck`）とフォーマッタを通過させなければならない（MUST）。
- **メモリ・キャッシュ管理**: VFS および画像キャッシュはバックエンドでライフサイクルを制御し、Android の `onTrimMemory` シグナルに連動したキャッシュ解放パスを維持しなければならない（MUST）。
- **多言語・互換データ保護**: UI の多言語対応（`auto` / `ja` / `en`）および設定スロット（`profiles/<slot>/profile.toml`）・SSP 設定相互変換・`.nar` ファイル関連付けの後方互換性を正当な移行手順なしに破壊してはならない（MUST NOT）。

## Development Workflow & Quality Gates

- **仕様・ドキュメントゲート**: `docs/` 配下を変更した場合は `npm run verify:spec` を実行し、合格を確認しなければならない（MUST）。
- **Rust 検証ゲート（Windows 環境ガードレール）**:
  - Windows 環境では `cargo test` バイナリ実行時に `0xc0000139`（DLL エントリポイント制約）で起動失敗するため、Rust テストのコンパイル検証には `cargo check --tests --manifest-path src-tauri/Cargo.toml` および `cargo fmt --check --manifest-path src-tauri/Cargo.toml` を使用しなければならない（MUST）。
  - モジュール構成・依存変更時は `npm run lint:rust`（個別実行: `npm run lint:deslop` / `npm run lint:coupling`）を実行し、品質ゲート違反がないことを確認しなければならない（MUST）。
- **フロントエンド・WASM 検証ゲート**:
  - 変更した TypeScript / CSS / テストファイル（更新された `ui/bindings.ts` を含む）に対して `npx @biomejs/biome check` を実行し、整形・import 順エラーを残してはならない（MUST）。
  - 変更範囲に応じて `npm run typecheck`、`npm test`、`npm run verify:conformance`、`npm run verify:ui` により回帰がないことを検証しなければならない（MUST）。
- **AI 協調開発とドキュメント同期**: オーナーユーザーが要件・方針・ライセンス判断を担い、AI アシスタントは仕様準拠の調査・設計・実装・検証を支援する。設計変更や方針転換が発生した場合は、速やかに該当仕様書および本憲法へ反映し、実装とドキュメントの乖離を防がなければならない（MUST）。

## Governance

- **優先順位と適用範囲**: 本憲法（Constitution）は、本プロジェクトにおけるすべての仕様策定・アーキテクチャ設計・実装・コードレビュー実践に優先する。日常の実行時開発ガイドラインは [AGENTS.md](../../AGENTS.md) を参照し、本憲法との間に不整合が生じた場合は本憲法を正として速やかに整合させなければならない（MUST）。
- **準拠レビュー（Compliance Review）**: すべての機能仕様（`spec.md`）、実装計画（`plan.md`）、および PR / レビューは、Core Principles および Quality Gates への準拠を確認しなければならない（MUST）。やむを得ず原則の例外や追加の複雑性を導入する場合は、計画書または仕様書に具体的な理由と代替案の却下根拠を記録しなければならない（MUST）。
- **改定手順（Amendment Procedure）**: 原則の追加・変更・削除は、変更理由・影響範囲・移行手順を明文化した上でオーナーユーザーの承認を得て `.specify/memory/constitution.md` を更新し、必要に応じて関連ドキュメント（`docs/` および [AGENTS.md](../../AGENTS.md)）を同期更新する（MUST）。
- **バージョニング方針（Versioning Policy）**: 本憲法はセマンティックバージョニング（`MAJOR.MINOR.PATCH`）で管理する。
  - `MAJOR`: 後方互換性のない原則の削除、または既存原則の抜本的な再定義。
  - `MINOR`: 新しい原則・セクションの追加、または既存ガバナンス指針の実質的な拡張。
  - `PATCH`: 表現の明確化、誤記修正、意味を変更しない軽微な調整。

**Version**: 1.0.0 | **Ratified**: 2026-12-06 | **Last Amended**: 2026-12-06
