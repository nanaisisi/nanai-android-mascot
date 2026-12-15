# SSP 向け WASM ローダープラグイン構想・互換プランまとめ (`doc/proposals/studies/wasm-plan/`)

- **区分**: 通常検討（未決定）
- **関連文書**:
  - [dll-to-wasm-packaging-research.md](../../research/dll-to-wasm-packaging-research.md)
  - [javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md](../../../nam-spec/platform/wasm-and-plugin-extensibility/javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md)
  - [saori（外部呼出しモジュール）の代替戦略.md](../../../nam-spec/shiori-script/plugin-and-shiori-fallback-spec/saori（外部呼出しモジュール）の代替戦略.md)

## 1. 本ディレクトリの目的（メインテーマ）

本検討群のメインテーマは、**「独自機能を実装するのではなく、既存ベースウェア（SSP）に WASM ローダープラグイン（`plugin_wasm.dll`）を組み込んだとき、WASM ランタイムという形で伺か拡張をどこまで『半標準化』できるか」** の見極めと設計整理です。

nam 独自の拡張機能を増やすのではなく、**既存の伺かプロトコル（`PLUGIN/2.0` / `SAORI/1.0` / `SHIORI/3.0`）をそのまま WASM ランタイム境界へ写像する共通契約**（Firefox Mobile / WebExtension の権限制御思想を踏襲した Sakana Code / WIT 式）を定義することで、SSP（互換ローダー DLL）と nam（Android / Desktop）の双方で動く半標準基盤が成立するか・どこからが限界かをまとめています。

---

## 2. 検討ファイル一覧

| ファイル | テーマ | 主な内容 |
| :--- | :--- | :--- |
| [ssp-wasm-capabilities.md](./ssp-wasm-capabilities.md) | **SSP で具体的に何ができるか** | `PLUGIN/2.0` ＋ホスト権限で実現できる具体例と構造的限界 |
| [plugin-shiori-loading-impossibility.md](./plugin-shiori-loading-impossibility.md) | **プラグインで SHIORI をロードできない理由** | `PLUGIN/2.0` 経由で SHIORI をロードできない 5 つの構造的理由 |
| [shiori-wasm-1set-operation.md](./shiori-wasm-1set-operation.md) | **SHIORI 1 セット運用案（32-bit）** | `shiori_wasm.dll` + `shiori.wasm` の 32-bit `wasmi` 運用構成 |
| [wow64-outproc-proxy-note.md](./wow64-outproc-proxy-note.md) | **32-bit→64-bit 越境プロキシ案** | 32-bit DLL から 64-bit EXE を呼ぶ無法案と不採用理由 |
| [shiori-wasm-scope.md](./shiori-wasm-scope.md) | **SHIORI WASM** | ゴースト本体頭脳の WASM 化でどこまでできるか・VFS/文字コード課題 |
| [saori-wasm-scope.md](./saori-wasm-scope.md) | **SAORI WASM** | `FUNCTIONEX` 外部呼び出しの WASM 化と内蔵シム（`SaoriRouter`）との比較 |
| [plugin-wasm-scope.md](./plugin-wasm-scope.md) | **PLUGIN WASM** | WebView WASM ローダー基準＋ `plugin_wasm.dll` 互換代替計画（`PLUGIN/2.0`） |
| [reference-specs-comparison.md](./reference-specs-comparison.md) | **参考規格比較（まとめ）** | VSCode / Firefox Mobile WebExtension / Sakana Code 式の設計比較 |
| [vscode-extension-scope.md](./vscode-extension-scope.md) | **VSCode Extension 規格** | 遅延ロード・宣言的登録などどこまで参考にできるか・限界 |
| [firefox-webextension-scope.md](./firefox-webextension-scope.md) | **Firefox Mobile / WebExtension 規格** | 権限モデル・Worker 隔離などどこまで参考にできるか・限界 |
| [sakana-code-wit-scope.md](./sakana-code-wit-scope.md) | **Sakana Code / WIT 式（今回原案）** | Rust コア＋ WIT 契約＋ WASM ミドルウェア設計をどこまで参考にできるか・限界 |
| [other-plugin-specs.md](./other-plugin-specs.md) | **その他参考規格** | Helix（Steel/WASM 教訓）・Extism・WIT・Zellij・Obsidian/Raycast の整理 |

---

## 3. WASM 種別ごとの「どこまでできるか」サマリー

| 対象 | 主な実行主体 | できること（強み） | 難しいこと・限界 | 詳細 |
| :--- | :--- | :--- | :--- | :--- |
| **SHIORI WASM** | ベースウェア（WebView Worker / Rust ホスト） | ゴースト辞書（YAYA/里々/華和梨等）のサンドボックス実行とマルチプラットフォーム移植 | VFS への辞書展開、Shift_JIS 互換、ソース非公開 DLL の変換 | [shiori-wasm-scope.md](./shiori-wasm-scope.md) |
| **SAORI WASM** | SHIORI（`FUNCTIONEX` 経由） | 計算・暗号化・文字列処理など純粋ロジックの同期実行 | Win32 API 依存（ウィンドウ操作・音声デバイス等）やネットワーク直叩き | [saori-wasm-scope.md](./saori-wasm-scope.md) |
| **PLUGIN WASM** | ベースウェア全体（`\![raiseplugin]`） | 全ゴースト共通ロジック、VFS 状態保存、さくらスクリプトによる対話 UI | 独自 HTML/CSS 画面構築、SHIORI への同期戻り値返却、常駐通信 | [plugin-wasm-scope.md](./plugin-wasm-scope.md) |

---

## 4. 参考規格 3 モデルの比較サマリー

| 比較軸 | VSCode Extension 式 | Firefox Mobile / WebExtension 式 | Sakana Code 式（Rust + WASM） |
| :--- | :--- | :--- | :--- |
| **主な原案領域** | 拡張ホスト分離・Contribution Points | モバイル権限モデル・Manifest・サンドボックス | フロントエンド非依存 Rust コア・WASM ミドルウェア |
| **UI 拡張力** | 高い（独自パネル・コマンド登録） | 中〜高（ポップアップ・設定画面・コンテンツ注入） | 低い（UI 非依存コアのためアダプタ経由で表現） |
| **Android 親和性** | 構造は参考になるが重い | 非常に高い（WebView/Worker と相性良） | 高い（純 Rust + WASM サンドボックスで軽量） |
| **SSP 互換性** | なし（nam 独自） | なし（nam 独自） | アダプタ層（`PLUGIN/2.0`）経由で互換構成可能 |
| **nam での役割** | 遅延ロード・ライフサイクル設計の参考 | JS/TS 拡張（`plugin.json`）の基準モデル | WASM ミドルウェア・Rust/WebView 共通 ABI 設計の参考 |

詳細は [reference-specs-comparison.md](./reference-specs-comparison.md) を参照してください。
