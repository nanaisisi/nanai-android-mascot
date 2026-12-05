# Nanai Android Mascot (NAM) 独自機能まとめ

本ドキュメントは、伝統的な「伺か（UKAGAKA / SSP）」の互換仕様をベースとしつつ、**Nanai Android Mascot (`nam`)** が独自に備えている機能・拡張要素を分野別にまとめた一覧です。

> 本家 SSP との仕様差異に絞った一覧は [ssp-differences-and-custom-specs.md](./ssp-differences-and-custom-specs.md) を参照してください。

---

## 1. プラットフォーム拡張・Android 常駐機能

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **Android システムオーバーレイ & 常駐生存** | `ForegroundService` による省電力キラー対策・常駐生存、ウィンドウ透過＆タッチスルー制御、権限誘導フロー、長押しメニューなどのモバイル専用ジェスチャーを提供します。 | [android-overlay-and-service-spec](./platform/android-overlay-and-service-spec/index.md) |
| **Android 全キャラ単一ウインドウ統合表示 (opt-in)** | `androidOverlayUnified` 設定を有効にすることで、メイン（`\0`）とサブキャラ（`\1`）を 1 つのオーバーレイウィンドウに横並び・下端揃え（間隔 8px）で統合表示するモードです（ネイティブ側 `resize_overlay_window` 連携は計画段階）。 | [android-unified-overlay.md](./android-unified-overlay.md) |

---

## 2. 実行エンジン・互換性補完・拡張基盤

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **WASM 化 & JavaScript プラグイン拡張** | さくらスクリプト解析やサーフェス合成計算などのコア処理を Rust/WASM（`crates/nam-wasm`）へ分離しつつ、JavaScript ベースのプラグイン拡張（メニュー項目の動的注入など）をサポートします。 | [wasm-and-plugin-extensibility](./platform/wasm-and-plugin-extensibility/index.md) |
| **SHIORI / SAORI / プラグイン多層フォールバック読込み** | Windows ネイティブ DLL と WASM / JS 拡張を共存させ、Android 等の非 Windows 環境や DLL ロード不可時にも代替ロード（Fallback）によって動作を継続する多層読込み戦略を採用しています。 | [plugin-and-shiori-fallback-spec](./shiori-script/plugin-and-shiori-fallback-spec/index.md) |
| **仮想ファイルシステム (VFS) & 文字コード変換** | 伝統的な `Shift_JIS` 環境のゴースト資産を扱うための `Shift_JIS` ↔ UTF-8 変換と、VFS によるパス解決・`.nar` アーカイブ取り込み・アセット分離を行います。 | [encoding-and-vfs-spec](./platform/encoding-and-vfs-spec/index.md) / [ghost-import-and-asset-separation-spec](./ghost/ghost-import-and-asset-separation-spec/index.md) |

---

## 3. UI・操作性の独自機能

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **コマンドパレット** | ネイティブ `<dialog>` と IME セーフなキーボード操作を備えたクイックランチャーです。ゴースト切替・設定・開発用コマンド等を素早く検索・実行できます。 | [command-palette.ts](../../../ui/ts/ui/command-palette.ts) |

---

## 4. 設定管理・相互運用・CLI

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **TOML 設定 & 設定スロット（プロファイル）管理** | `config.initial.toml` / `config.local.toml` および `profiles/<slot>/profile.toml` による構造化設定を採用し、設定スロットの切り替え・複製・`.bak` 復元・削除に対応しています。 | [toml-configuration.md](../developer/release-and-ops/toml-configuration.md) / [user-guide.md](../user/user-guide.md) |
| **SSP 設定相互変換 & ZIP バックアップ** | SSP 本体の `general.txt` / `ghost.txt` / `ssp.txt` からの新規スロット取り込みおよび SSP 形式への書き出し、さらに `profile.toml`・`setting/*.txt`・`schedules.json` をまとめた ZIP エクスポート / インポートに対応しています。 | [user-guide.md](../user/user-guide.md) / [ssp_port.rs](../../../src-tauri/src/common/config_profiles/ssp_port.rs) |
| **CLI ヘルプ表示の独自挙動** | 引数なしの `--help` / `-h` / `/?` 指定時に Web ブラウザを開かず、`nam` 自身の CLI オプション一覧を標準出力へ表示して即終了します（`--help <対象>` で個別トピックや URL を開きます）。 | [ssp-differences-and-custom-specs.md](./ssp-differences-and-custom-specs.md) |
