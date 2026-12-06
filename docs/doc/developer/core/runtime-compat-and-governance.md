# マルチランタイム互換戦略と仕様ガバナンス (`runtime-compat-and-governance`)

本ドキュメントは、Nanai Android Mascot (`nam`) における Windows / Android 間の SHIORI 実行互換戦略、VFS 透過処理、一次仕様サブモジュール統合、および自動検証ガバナンスの実態を整理した開発者向け技術資料です。

> 目次: [docs/doc/developer/core/index.md](./index.md) / 関連: [project-characteristics.md](./project-characteristics.md)

---

## 1. SHIORI 実行の二段互換アーキテクチャ

Windows 既存の 32-bit DLL 資産と、ネイティブ DLL がロードできない Android 等の環境を両立するため、実行経路を二段構成にしています。

* **Windows 32-bit DLL 隔離実行（`crates/shiori-host32`）**:
  * 64-bit の `src-tauri` 本体プロセスから 32-bit 既存 SHIORI DLL（`satori.dll`, `yaya.dll`, `kawari` 等）を直接ロードできない制約を、独立した 32-bit ホストプロセスへのブリッジで解決しています。
* **組み込み・代替ランタイム（`crates/nam-shiori-vm`）**:
  * [lib.rs](../../../../crates/nam-shiori-vm/src/lib.rs) に動的ローダー（`dynamic_loader`）とインメモリ仮想 FS ベースの `ShioriGuestState` を備え、サブモジュール化された C++ 実装（`cpp/kawari` `v9.3.4`, `cpp/satoriya-shiori`, `cpp/yaya-shiori`）および組み込みフォールバックによって非 DLL 環境での動作を継続します。

---

## 2. VFS・文字コード透過とプラットフォーム境界

* **Shift_JIS / UTF-8 透過読み込み（`crates/nam-vfs`）**: 既存ゴースト資産の多くが Shift_JIS（CP932）で記述されているため、`encoding_rs` を用いた自動判別・透過デコードを VFS 層で吸収しています。
* **型安全な Rust ↔ TS 境界**: `src-tauri` 側のコマンド公開には `tauri-specta` を使用し、[bindings.ts](../../../../ui/bindings.ts) を自動生成することで、バックエンド変更時のフロントエンド呼び出し不整合を防いでいます。
* **Android オーバーレイ境界**: `crates/tauri-plugin-android-overlay`（Kotlin 26 ファイル、JNI / `ndk-context`）が `ForegroundService` とオーバーレイウィンドウを担い、OS 固有処理を本体コアから分離しています。

---

## 3. 一次仕様統合と自動検証ガバナンス

### 3.1 サブモジュールによる一次ソース統合

* **仕様一次ソース**: `docs/ukadoc-spec`、`docs/ukadoc-ssp`
* **SHIORI 一次実装**: `cpp/kawari`、`cpp/satoriya-shiori`、`cpp/yaya-shiori`

### 3.2 多層品質ゲート（[package.json](../../../../package.json)）

* **フロントエンド静的検査**: `tsc --noEmit`、`@biomejs/biome`、`markuplint`
* **Rust 構造・負債検査**: `cargo-coupling`（`lint:coupling`）、`deslop-please`（`lint:deslop`）
* **テスト・準拠実行**: `vitest`（`test`, `verify:ui`, `verify:conformance`）、`test:rust`、`coverage:rust`
* **仕様トレーサビリティ監査**: [verify_spec_compliance.py](../../../../scripts/verify_spec_compliance.py)（`npm run verify:spec`）により、一次仕様と実装レイヤー（`core` / `backend` / `ui_logic` / `ui_view` / `tests`）の到達率（2,515 項目中 1,116 項目・44.37% 実装済み）および保証レベル（L0〜L4）を継続的に計測しています。

---

## 4. ドキュメント・拡張機能の整理課題

* **ドキュメント系統の並存**: `docs/doc/` へ再分類された現行文書群に対し、旧系統の `docs/spec/` が一部残存しています。
* **独自拡張の整理**: [custom-features-summary.md](../../nam-spec/custom-features-summary.md) で「整理・廃止検討中」とされている JavaScript プラグイン拡張の最終方針が未確定です。
* **ロードマップ連携**: `specs/001-issue-triage-roadmap/` にて OPEN 中の GitHub Issue 全 27 件のトリアージが行われており、今後の実装・検証の基準点となっています。
