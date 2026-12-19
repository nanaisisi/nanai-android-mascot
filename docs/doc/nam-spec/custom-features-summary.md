# Nanai Android Mascot (NAM) 独自機能まとめ

本ドキュメントは、伝統的な「伺か（UKAGAKA / SSP）」の互換仕様をベースとしつつ、**Nanai Android Mascot (`nam`)** が独自に備えている機能・拡張要素を分野別にまとめた一覧です。

> 本家 SSP との仕様差異に絞った一覧は [ssp-differences-and-custom-specs.md](./ssp-differences-and-custom-specs.md) を参照してください。

---

## 1. プラットフォーム拡張・Android 常駐機能

Android 向けアプリとしての基本構成です（プラットフォーム上の前提機能であり、SSP に対する特別な独自仕様という位置づけではありません）。

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **Android アプリ画面** | モバイル画面向けの本体画面（設定・ゴースト管理・エクスプローラー等の前景 UI）を提供します。 | [android-overlay-and-service-spec](./platform/android-overlay-and-service-spec/index.md) |
| **Android システムオーバーレイ** | `ForegroundService` による常駐生存、システムオーバーレイ上でのキャラクター／バルーン表示、透過＆タッチスルー制御、長押しメニューなどのモバイル操作を提供します。 | [android-overlay-and-service-spec](./platform/android-overlay-and-service-spec/index.md) / [android-unified-overlay.md](./android-unified-overlay.md) |

---

## 2. 実行エンジン・互換性補完・拡張基盤

| 機能名 | 概要 | 関連ドキュメント / 実装 |
| :--- | :--- | :--- |
| **Rust WASM によるフロントエンドコード** | さくらスクリプト解析、サーフェス合成計算、SHIORI プロトコル補助などのコア処理を Rust/WASM（`crates/nam-wasm`）へ分離し、フロントエンドから直接実行します。 | [wasm-and-plugin-extensibility](./platform/wasm-and-plugin-extensibility/index.md) |
| **JavaScript プラグイン拡張（整理・廃止検討中）** | JavaScript ベースのプラグイン拡張（メニュー項目の動的注入等）を備えていますが、独自拡張を簡素化するため廃止・整理を検討中です。 | [wasm-and-plugin-extensibility](./platform/wasm-and-plugin-extensibility/index.md) |
| **SHIORI / SAORI / プラグインの代替** | Windows ネイティブ DLL が動作しない Android 等の環境や DLL ロード不可時にも、WASM / 組み込み代替エンジン（フォールバック）によってゴーストの動作を継続します。 | [plugin-and-shiori-fallback-spec](./shiori-script/plugin-and-shiori-fallback-spec/index.md) |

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
| **CLI ヘルプモード切替（`--help-mode`：既定 `ssp` + サブ `standard`）** | デフォルトは本家 SSP 厳密互換（`--help` でブラウザ起動）としつつ、`--help-mode standard` / `NAM_HELP_MODE=standard` で標準出力ヘルプ（よく使う → ジャンルごと → その他）へ切り替えられる設計を採用しています。 | [ssp-differences-and-custom-specs.md](./ssp-differences-and-custom-specs.md) / [CLI設計とSSPモード対応仕様.md](../ssp-spec/external-specs/startup-options/CLI設計とSSPモード対応仕様.md) |
