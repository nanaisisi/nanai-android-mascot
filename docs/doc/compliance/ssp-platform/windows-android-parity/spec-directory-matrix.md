# 仕様ディレクトリ別 Windows / Android 実装差異マトリクス (`spec-directory-matrix`)

[目次へ戻る](./index.md)

[docs/spec/DIRECTORY_SUMMARY.md](../../../../spec/DIRECTORY_SUMMARY.md) の仕様ディレクトリ粒度に対応させ、UKADOC (`ukadoc-spec`) および SSP ヘルプ (`ukadoc-ssp`) の各仕様ディレクトリが Windows と Android でどのように適合・分岐するかを整理します。

---

## 1. `ukadoc-spec` 仕様ディレクトリ別プラットフォーム差異

| 仕様ディレクトリ (`docs/spec/...`) | 共通コア度 | Windows 適合方針 | Android 適合方針・差異 | 差異区分 |
| :--- | :--- | :--- | :--- | :--- |
| `ukadoc-spec/descript/balloon/*` | 高 | Rust/WASM パーサー + 独立バルーンウィンドウ描画 | 同一パーサー + インアプリ/オーバーレイ内バルーン描画 | 共通実装 |
| `ukadoc-spec/descript/ghost/*` | 高 | 全 `descript.txt` キー解析・適用 | 同一パーサーで解析。`makoto` / Win32 専用パス依存項目は制約あり | 共通実装 / 部分対応 |
| `ukadoc-spec/descript/shell/*` | 高 | シェル設定・着せ替え・オーナードローメニュー反映 | 同一パーサーで解析。マウスカーソル指定 (`cursor`) はタッチ環境で非該当 | 共通実装 / 部分対応 |
| `ukadoc-spec/descript/shell-surfaces/*` | 高 | `nam-surface` による合成・SERIKO アニメ・当たり判定 | 同一 `nam-surface` コアで描画・タッチ当たり判定（`cursor` / `tooltip` はホバー非前提のため差異あり） | 共通実装 |
| `ukadoc-spec/descript/shell-surfacetable/*` | 高 | サーフェステスト・一覧表示に対応 | 同一パーサーで共通対応 | 共通実装 |
| `ukadoc-spec/descript/install/*` | 中〜高 | `.nar` / `.zip` / `.cab` 展開、`install.txt`・`delete.txt` 等に対応 | `.nar` / `.zip` は共通。`.cab` 展開と Windows 固有ディレクトリ連携は非対応 | 部分対応 |
| `ukadoc-spec/descript/headline/*` / `plugin/*` | 中 | ヘッドライン・プラグイン記述子解析に対応 | 記述子解析は共通。ネイティブ DLL プラグイン実行は Android 非対応 | 部分対応 |
| `ukadoc-spec/list/sakura-script/balloon-text`, `choice`, `choice-marker`, `font`, `scope`, `surface`, `wait`, `sound` | 高 | `nam-wasm` さくらスクリプトエンジンで統一解釈・再生 | 同一 WASM エンジンで統一解釈・再生（マルチウィンドウ移動系のみオーバーレイ基準へ代替） | 共通実装 |
| `ukadoc-spec/list/sakura-script/environment-variable`, `misc`, `open`, `event` | 中 | デスクトップ操作・ごみ箱・外部実行・エクスプローラー等を含め広く対応 | OS 制約コマンド（ごみ箱・Win32 外部実行・一部 `open,*`）は代替または非対応 | 部分対応 |
| `ukadoc-spec/list/sakura-script/gamepad` / `list/shiori-event/gamepad` | 中 | デスクトップゲームパッド入力の取得対象 | Android ではモバイルコントローラ接続時限定・優先度低 | 部分対応 |
| `ukadoc-spec/list/propertysystem/property-system/*` | 中 | Win32 API / レジストリによる OS・CPU・メモリ・モニター詳細評価 | `getprop` / `/proc` による部分取得＋既定値フォールバック（マルチモニター・DND 等に差異） | 部分対応 |
| `ukadoc-spec/list/shiori-event/mouse`, `boot-close-change`, `choice`, `dialogbox`, `inputbox`, `time`, `surface`, `balloon`, `sntp`, `biff`, `headline-rss`, `network-update`, `notify` | 高 | マウス操作・ウィンドウイベント・通信イベントを発火 | タップ/ロングプレス/撫で判定から同等 SHIORI イベントを発火（ホイール・ホバー・OS 終了連携等に差異） | 共通実装 / 代替実装 |
| `ukadoc-spec/list/shiori-event/file-drop`, `url-drop`, `os-state`, `tray-balloon`, `overlap` | 低〜中 | OS ドラッグ＆ドロップ、タスクバー通知バルーン、ウィンドウ重なり判定を発火 | Android は Intent 共有・常駐通知へ代替。`file-drop` の直接 D&D や複数アプリ間 `overlap` は OS 制約あり | 代替実装 / 部分対応 |
| `ukadoc-spec/list/shiori-event-ex/*` | 対象外中心 | 汎用 SSTP / SHIORI 配送で透過対応（個別イベント実装は対象外） | 同左（157 件を `➖ 対象外` に分別済） | 共通実装（対象外） |
| `ukadoc-spec/list/shiori-resource/*` | 高 | SHIORI リソース取得・オーナードローメニュー項目・ツールチップ反映 | 基本リソースは共通。ホバーツールチップはモバイルで非主軸 | 共通実装 / 部分対応 |
| `ukadoc-spec/spec/shiori3`, `headline`, `update-file`, `web` | 高 | Rust コアでプロトコル処理 | 同一 Rust コアで共通処理 | 共通実装 |
| `ukadoc-spec/spec/dll` / `manual/translator` (`makoto.dll`) | 低 | Win32 DLL（SHIORI / SAORI / MAKOTO / PLUGIN）を直接または分離ホストで実行 | Win32 DLL / `makoto.dll` は非対応（組み込み VM・組み込み SAORI のみ動作） | Windows 専用 / 部分対応 |
| `ukadoc-spec/spec/fmo-mutex` / `spec/sstp` | 低〜中 | Win32 共有メモリ `Sakura` FMO / Named Mutex + ローカル SSTP | 共有メモリ FMO・OS Mutex は非対応（アプリ内フォールバック・アプリ内 SSTP 経路のみ） | Windows 専用 / 部分対応 |
| `ukadoc-spec/spec/saori-ex/*` | 高（要拡充） | 組み込み SAORI (`crates/nam-engine/src/saori/`) + DLL フォールバック | 組み込み SAORI のみ動作するため、`internal_*` 拡充が Android 互換性の鍵 | 部分対応 |

---

## 2. `ukadoc-ssp` 仕様ディレクトリ別プラットフォーム差異

| 仕様ディレクトリ (`docs/spec/...`) | Windows 適合方針 | Android 適合方針・差異 | 差異区分 |
| :--- | :--- | :--- | :--- |
| `ukadoc-ssp/about/*` | バージョン・クレジット・用語説明モーダル表示（FAQ/リンク集は対象外） | 同一インアプリモーダルで表示 | 共通実装 |
| `ukadoc-ssp/config/*` | 本体設定ダイアログ全タブ（一般・ゴースト・フォルダ・表示・トーク・接続・外部アプリ・開発等） | モバイル該当項目をインアプリ設定モーダルで提供。外部アプリ連携・Windows フォルダ設定等は制約あり | 部分対応 / 代替実装 |
| `ukadoc-ssp/dev/palette`, `dev/scriptlog`, `dev/index` | 開発用パレット・スクリプトログ等のデバッグ支援 UI | インアプリ内デバッグ画面として共通化可能（DevTools 直接起動はデスクトップ中心） | 部分対応 |
| `ukadoc-ssp/dev/faq`, `dev/links` | 非実装ドキュメント（`➖ 対象外` 分別済） | 同左 | 対象外 |
| `ukadoc-ssp/functions/calendar*`, `explorer*`, `backlog`, `option`, `shortcut`, `windowmode`, `archiveviewer`, `pictureviewer`, `speech-*`, `sspim*` | デスクトップ標準機能として順次実装・統合 | 小画面・タッチ UI 向けの再設計が必要。ウィンドウモード・デスクトップショートカット・一部 OS 音声 API はプラットフォーム差が大きい | 代替実装 / 部分対応 |
| `ukadoc-ssp/howto/*` (`boot`, `use`, `rclick`, `add`, `verup`, `plugin`, `headline`) | デスクトップ操作・右クリック・起動・更新手順に対応 | タッチ操作（ロングプレス・メニューボタン）・Android オーバーレイ常駐・Intent 追加へ読み替え | 代替実装 |

---

## 3. Android 実装強化に向けた優先着眼点

1. **組み込み実行系（DLL 非依存化）**: `crates/nam-engine/src/saori/` の `internal_*` 実装拡大と組み込み SHIORI VM の精度向上が、そのまま Android で動くゴースト数を増やします。
2. **Android オーバーレイ・権限の実機検証**: `src-tauri/src/commands/android.rs`・`crates/tauri-plugin-android-overlay/`・`MainActivity.kt`・`NanaiForegroundService.kt` はコード実装が存在しますが、OS バージョン差（Android 13+ 通知権限、Android 14/15 ForegroundService 種別制約、OEM 省電力キル）に対する実機検証の継続が重要です。
3. **OS 状態・プロパティのモバイル補完**: バッテリー・画面回転・ダークモード・ネットワーク変化など、Android 側で意味のある OS 状態イベントと `system.*` プロパティのネイティブ連携拡充が有効です。
