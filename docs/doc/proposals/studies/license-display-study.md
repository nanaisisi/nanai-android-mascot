# ライセンス表示の検討ドキュメント (License Display Study)

> **AI 関与について**: 本ドキュメントは AI アシスタントの支援により作成されました。プロジェクト内の既存コード・設定・調査資料に基づき、現行実装の課題整理と今後の表示方式・運用方針を検討しています。  
> **ステータス**: Phase 1・Phase 2・Phase 3 主要項目実装完了（構造化 JSON 駆動・検索/カテゴリフィルタ付きライセンスモーダル、MIT / Apache-2.0 双方表示、Android Gradle 依存収集、`tauri.conf.json` `bundle.resources` 同梱、CI `cargo-deny` ライセンス/禁止/ソース強制チェックすべて実装済み。CI での `third-party-licenses.json` / `THIRD-PARTY-NOTICES.md` 鮮度検証のみ `v0.3.0` 目標）

## 1. 目的と背景

**Nanai Android Mascot** は、ソースコード・ドキュメントを **MIT License / Apache License 2.0** のデュアルライセンスで公開しつつ、以下の多様なサードパーティ成果物・参照規格を含んで構成されています。

1. **組み込み SHIORI エンジン (C++ サブモジュール)**: YAYA（BSD 3-Clause）、里々（BSD 2-Clause）、華和梨（BSD 2-Clause）および内包ライブラリ
2. **Rust クレート群**: 約 365 クレート（MIT / Apache-2.0 / BSD / ISC / Zlib / Unicode-3.0 / CDLA-Permissive-2.0 / MPL-2.0 等）
3. **フロントエンド依存 (npm)**: `@tauri-apps/api`、`@tauri-apps/plugin-dialog` 等
4. **Android ネイティブ依存 (Gradle / Kotlin)**: AndroidX、Tauri Android ランタイム関連ライブラリ
5. **参照規格・公式ドキュメント・同梱アセット**: UKADOC 仕様群（CC BY 4.0）、同梱サンプルゴースト `mock_nanai`・バルーン等

Windows デスクトップ版および Android 版（APK / AAB 配布）の双方において、各ライセンスが求める著作権表示・ライセンス条文の保持義務を確実に満たしつつ、開発保守性とユーザー体験（可読性・検索性・モバイル対応）を両立する **ライセンス表示の設計・運用方針** を検討します。

### 関連ドキュメント

- [権利表記・著作権・ライセンス](../../../credits-and-license.md)
- [依存ライセンス調査報告書](../research/dependency-licenses.md)
- [標準UI & 拡張メニュー仕様書](../../developer/design-ui/ui-and-menu-spec.md)
- [パッケージング・リリース方針](../../developer/release-and-ops/packaging-and-release.md)

---

## 2. 現行実装の棚卸しと課題

コードベースおよびビルド設定の確認により、以下の実装状況と課題が明らかになっています。

### 2.1 UI 導線の欠落（オーファン化）

- [doc-templates.ts](../../../../ui/ts/ui/templates/doc-templates.ts) には `"license-modal-content"`（実体は [license-template.ts](../../../../ui/ts/ui/templates/license-template.ts)）が登録されています。
- 同ファイル内の `"help-modal-content"` にも「詳細はメニューの『📜 著作権・ライセンス表示』または `LICENSE-APACHE` / `LICENSE-MIT` をご覧ください。」と記載されています。
- しかし、[menu-iframe.html](../../../../ui/menu-iframe.html) および [menu-action-system.ts](../../../../ui/ts/core/actions/menu-action-system.ts) にはライセンスモーダルを開くメニュー項目・アクション分岐が存在せず、ユーザーが UI からライセンス表示画面へ到達できない状態です。

### 2.2 ビルド出力へのアセット欠落リスク

- [license-template.ts](../../../../ui/ts/ui/templates/license-template.ts) は `assets/LICENSE-3RD-PARTY.html` への `<a target="_blank">` リンクと `<iframe src="assets/LICENSE-3RD-PARTY.html">` を使用しています。
- 一方、[vite.config.ts](../../../../vite.config.ts) は `root: "ui"` かつ `publicDir` 未指定（Vite 既定の `ui/public`）であり、HTML エントリポイントからの静的アセット解決対象に `ui/assets/LICENSE-3RD-PARTY.html` が含まれません。そのため、`npm run build` 後の `dist/` に `LICENSE-3RD-PARTY.html` が出力されず、本番ビルド・Tauri バンドル実行時に **404（表示不能）** となるリスクがあります。
- また、リポジトリルートの `LICENSE-3RD-PARTY.html` と `ui/assets/LICENSE-3RD-PARTY.html` が別タイムスタンプで並存しており、二重管理の状態です。

### 2.3 WebView における表示方式（`target="_blank"` / `<iframe>`）の制約

- **ファイルサイズと描画負荷**: `ui/assets/LICENSE-3RD-PARTY.html` は約 574 KB（10,000 行超）の単一 HTML であり、モーダル内の狭い `<iframe>` での閲覧は特に Android 画面でスクロール性・可読性が低下します。
- **`target="_blank"` の挙動差**: Tauri の WebView（Windows WebView2 / Android WebView）環境では、`target="_blank"` による別ウィンドウ遷移がウィンドウ制御ポリシーやモバイル WebView の仕様により期待通り開かない、あるいは開いた後に元画面へ戻りにくくなる懸念があります。
- **テーマ・スタイル不整合**: 外部 HTML 側のダークモード判定（`prefers-color-scheme`）と、アプリ本体側のテーマクラス（`body.dark-mode`）が独立しており、表示が一致しない場合があります。

### 2.4 記載内容の網羅性・整合性

- **本体ライセンス片側省略**: [license-template.ts](../../../../ui/ts/ui/templates/license-template.ts) では「Apache-2.0 または MIT」と謳いながら、折りたたみ全文表示が MIT License のみとなっており、Apache-2.0 条文（および NOTICE 相当）が UI 上で確認できません。またヘッダ年号（`2025-2026`）と MIT 本文内年号（`2025`）に差異があります。
- **内包ライブラリ・プラットフォーム依存の未整理**:
  - YAYA 内包の「バベル (`-babel-`)」「DEELX」に関する補足が UI 側テンプレートに未反映です。
  - Android 側の Gradle / Kotlin 依存ライブラリ（AndroidX 等）を収集・表示する仕組みが未整備です。
  - Rust クレートのうち `MPL-2.0`（無改変利用）やマルチライセンス選択（例: `r-efi` における MIT / Apache-2.0 選択）の前提整理がアプリ内表示に反映されていません。

### 2.5 リリース成果物への同梱・自動化不足

- [tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `bundle.resources` には既定ゴースト・バルーンのみが定義されており、`LICENSE-MIT` / `LICENSE-APACHE` / `THIRD-PARTY-NOTICES.md` の同梱設定がありません。
- [licenses-and-guide.ts](../../../../scripts/verification/licenses-and-guide.ts) は `cargo about generate` を実行しますが、`cargo-about` 未インストール時は警告を出してスキップするのみで、CI 上での強制生成・鮮度検証や npm / Gradle 依存の統合収集は未実装です。

---

## 3. 表示対象ライセンスのスコープ整理

アプリ内ライセンス表示および配布物同梱 Notice で扱う対象を、以下の 6 区分に整理します。

| 区分                      | 対象                                                 | 主なライセンス                                                 | 表示・同梱上の要件                                                       |
| :------------------------ | :--------------------------------------------------- | :------------------------------------------------------------- | :----------------------------------------------------------------------- |
| A. 本体                   | Nanai Android Mascot 本体コード・ドキュメント        | MIT OR Apache-2.0                                              | 著作権表示と両ライセンス全文へのアクセス提供                             |
| B. 同梱ネイティブ         | YAYA / 里々 / 華和梨（静的リンクまたは同梱バイナリ） | BSD 3-Clause / BSD 2-Clause                                    | 著作権表示・免責条項の保持、内包ライブラリ注記                           |
| C. Rust 依存              | `Cargo.lock` に含まれる外部クレート                  | MIT / Apache-2.0 / BSD / ISC / Zlib / Unicode-3.0 / MPL-2.0 等 | 著作権表示・許諾文の保持（`dev-dependencies` は除外可）                  |
| D. フロントエンド依存     | バンドルに含まれる npm ランタイム依存                | Apache-2.0 / MIT                                               | 実行時バンドル対象のみ記載（`devDependencies` のビルドツールは原則除外） |
| E. Android ネイティブ依存 | Gradle でリンクされる Kotlin / AndroidX 等           | Apache-2.0 等                                                  | Android ビルド時に生成・同梱しアプリ内で閲覧可能にする                   |
| F. 仕様参照・同梱素材     | UKADOC 仕様群、同梱 `mock_nanai` / バルーン          | CC BY 4.0、MIT OR Apache-2.0                                   | クレジット表記（ゴースト自身の規約閲覧機能とは分離して管理）             |

> **注記（ユーザー導入ゴーストの規約との分離）**: ユーザーが外部から導入するゴースト／シェルの `readme.txt` や `terms.txt` は既存のゴースト情報ビューアで扱う対象であり、本ドキュメントで扱う「ベースウェア（アプリ本体）のオープンソースライセンス表示」とは責務を明確に分離します。

---

## 4. 表示方式・アーキテクチャの比較検討

Windows / Android の両環境で安定して閲覧でき、保守コストを抑えるための方式を比較します。

### 候補案の概要

- **案 1: 現行モーダル拡張 + 静的 HTML 正規配信**
  - `LICENSE-3RD-PARTY.html` を Vite の `public/` 配下（または `build.rollupOptions` で明示コピー）へ移し、既存 `<iframe>` 表示を修正する案。`target="_blank"` は廃止しモーダル内またはアプリ内専用ビューで完結させる。
- **案 2: 構造化 JSON データ駆動のアプリ内ライセンスビュー（推奨）**
  - ビルド前または CI で `cargo-about` 等から **JSON 形式** でライセンスメタデータを生成し、ライセンス本文は種別ごと（MIT / Apache-2.0 / BSD-3-Clause 等）に重複排除して保持する案。
  - フロントエンドは単一モーダル（または専用画面）上で、カテゴリタブ・インクリメンタル検索・アコーディオン展開付きのネイティブ DOM として描画する。
- **案 3: プラットフォーム別ネイティブ表示の併用**
  - Windows はローカル HTML / テキストを同梱して既定ブラウザまたは専用ウィンドウで開き、Android は Gradle プラグイン（`play-services-oss-licenses` 等）または専用 WebView Activity で表示する案。

### 方式比較表

| 評価軸                     | 案 1: 静的 HTML + iframe 修正           | 案 2: 構造化 JSON + ネイティブ DOM（推奨）   | 案 3: プラットフォーム別ネイティブ併用         |
| :------------------------- | :-------------------------------------- | :------------------------------------------- | :--------------------------------------------- |
| 実装コスト                 | 低（既存修正のみ）                      | 中（JSON 生成・一覧 UI 実装）                | 高（Windows / Android 個別実装）               |
| Android / Windows 一貫性   | 高（UI 共通）                           | 最高（テーマ・操作感も完全統一）             | 低（プラットフォームごとに UI・導線が分岐）    |
| 検索性・モバイル可読性     | 低（574 KB の iframe 内スクロール）     | 高（検索フィルタ・折りたたみ・レスポンシブ） | 中（Android 標準画面は簡素、検索性は実装依存） |
| バンドルサイズ効率         | 低（重複ライセンス本文で肥大化）        | 高（条文重複排除により大幅に軽量化可能）     | 中（HTML/メタデータ二重持ちになりやすい）      |
| オフライン・WebView 安全性 | 中（iframe 内のリンク挙動に注意が必要） | 高（外部遷移・iframe 不要で完結）            | 高（OS 標準機構または独立ビュー）              |

---

## 5. UI 導線および画面構成の設計方針

### 5.1 アクセス導線

1. **コンテキストメニュー（右クリック / 長押しメニュー）**:
   - 「情報・ヘルプ」配下またはシステムメニュー項目として **「📜 著作権・ライセンス表示」**（アクション ID: `license`）を追加し、`menu-action-system.ts` から `"license-modal-content"` を直接開けるようにします。
2. **ヘルプモーダルからの遷移**:
   - `"help-modal-content"` 内のテキスト案内（「詳細はメニューの『📜 著作権・ライセンス表示』…」）に加え、クリックで直接ライセンスモーダルへ切り替わるボタンを配置します。
3. **コマンドパレット / 設定画面（将来拡張）**:
   - 設定モーダル下部またはコマンドパレットから「ライセンス表示」を実行可能にします。

### 5.2 モーダル・ビュー内の情報構成

モーダルは「概要をすぐ確認でき、必要な条文だけを展開できる」2 階層構成とします。

1. **アプリ本体とライセンス方針**: プロジェクト名、バージョン、著作権表示（年号統一）、MIT / Apache-2.0 双方の折りたたみ全文。
2. **組み込み SHIORI・ネイティブコンポーネント**: YAYA（バベル / DEELX 注記含む）、里々、華和梨の著作権表示と各ライセンス全文。
3. **伺か関連規格・公式リファレンス**: UKADOC（CC BY 4.0）および各 SHIORI ドキュメントへの謝辞・権利表記。
4. **サードパーティライブラリ一覧（検索・フィルタ付き）**:
   - 「すべて / Rust / フロントエンド / Android」のフィルタとキーワード検索。
   - 各ライブラリ名・バージョン・ライセンス識別子・著作権者・リポジトリリンクを表示し、クリックで該当ライセンス条文を展開（同一条文は共通テンプレート参照でメモリ・DOM 負荷を抑制）。
5. **外部リンクの扱い**: WebView 内で誤ってアプリ画面が置き換わるのを防ぐため、外部 URL は Tauri の opener / 外部ブラウザ起動方針に従うか、コピー可能なテキストまたは確認付きリンクとして扱います。

---

## 6. ビルド・配布・CI パイプライン統合

### 6.1 開発・ビルド時のアセット保証

- 静的 HTML を残す場合でも、JSON 生成方式へ移行する場合でも、成果物は Vite が確実に `dist/` へ取り込むパス（例: `ui/public/` 配下、または TypeScript から直接インポート可能な `ui/ts/generated/`）に統一し、ルート直下の古い `LICENSE-3RD-PARTY.html` の重複を解消します。

### 6.2 配布パッケージへの物理ファイル同梱

GUI を起動できない環境や再配布要件（Apache-2.0 の `NOTICE` / ライセンスファイル同梱要件等）に備え、以下を整備します。

- `LICENSE-MIT`、`LICENSE-APACHE`、および生成された `THIRD-PARTY-NOTICES.md`（または `THIRD-PARTY-NOTICES.txt`）を [tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `bundle.resources` に含め、Windows インストーラ・ポータブル ZIP・Android パッケージのすべてに同梱する。

### 6.3 CI 自動検証の強化

- `cargo-deny`（または `about.toml` と連動したライセンスチェック）を `.github/workflows/ci.yml` に組み込み、許可リスト外のライセンス混入を PR 時点で検知します。
- リリースワークフロー（`.github/workflows/release.yml`）では、`cargo-about` による Notice 生成（および必要に応じて npm / Android 依存の統合）をリリースビルド前段で確実に実行し、古いライセンス一覧のままリリースされることを防ぎます。

---

## 7. 段階的実装ロードマップ

| フェーズ                        | 主な作業内容                                                                                                                                                                             | 状態 / 期待効果                                                                         |
| :------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| Phase 1: 即時修正・導線復旧     | メニューとヘルプから `license-modal-content` への導線を接続する。`LICENSE-3RD-PARTY.html` の配置を `dist/` に含まれる経路へ統一し重複を解消する。Apache-2.0 全文と著作権年号を補完する。 | **実装済み**（`license-template.ts`・導線・Apache-2.0 全文・年号補完を反映済み）        |
| Phase 2: UX 刷新（JSON 駆動化） | `about.hbs` を用いた HTML 生成から構造化 JSON 生成（`ui/ts/generated/third-party-licenses.json`）へ移行し、検索・カテゴリフィルタ付きのモーダル UI を実装する。`<iframe>` 依存を撤廃する。 | **実装済み**（案 2 の構造化 JSON + ネイティブ DOM 一覧・検索・フィルタを実装済み）      |
| Phase 3: 配布同梱・CI 統合      | `bundle.resources` へ `LICENSE-*` と `THIRD-PARTY-NOTICES.md` を追加する。npm ランタイム依存・Android Gradle 依存を統合収集し、CI で鮮度と許可ライセンスを自動検証する。                 | **主要項目実装済み**（`bundle.resources` 同梱、npm/Android Gradle 依存収集、CI `cargo-deny` `licenses/bans/sources` 強制を実装済み。生成物鮮度検証は `v0.3.0` 目標） |
