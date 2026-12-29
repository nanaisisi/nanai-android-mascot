- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec/shiori3/) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **PLUGIN 規格**: [ukadoc-spec: plugin](https://ukatech.shillest.net/ukadoc-spec/spec/plugin/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUGTRAQ](https://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / C.Ponapalt, DOIchan!
  - **さくらスクリプト (Sakura Script)**: [ukadoc-spec: さくらスクリプト](https://ukatech.shillest.net/ukadoc-spec/spec/sakura-script/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **バルーン仕様 (Balloon)**: [ukadoc-spec: balloon](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/spec/surfaces/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

> **AI 関与について**: このドキュメントは GitHub
> Copilot の支援により作成されました。キャラクター設定・仕様はオーナーユーザーと AI の協議により決定されています。

# Nanai Android Mascot ドキュメント

## 📚 ドキュメントの3層構造について

本プロジェクトでは、「伺か」の標準仕様と当アプリ独自の実装を明確に分離・整理するため、ドキュメントを以下の **3層構造** で管理しています。

1. **第1層：内部文書 (Nanai Android Mascot 独自実装・設計)**
   - `doc/` 配下。本アプリ特有のアーキテクチャ、設計思想、Tauri/Rustでの実装アプローチをまとめます。
2. **第2層：外部リポジトリ (公式・標準プロトコル仕様)**
   - `ukadoc-spec/` , `ukadoc-ssp/` 配下。Gitサブモジュールとして管理される伺か/SSPの公式仕様（正本）です。
3. **第3層：突合文書 (実装適合マスタ)**
   - `spec/` 配下。第2層の公式仕様に対し、当アプリがどこまで実装できているか（✅ 実装済 / ⚠️ 一部対応 / ❌ 未実装）のカバレッジをトラッキングします。

---

## 📖 ユーザー向けドキュメント (`doc/user` — [全目次](./doc/user/index.md))

- **[installation.md](./doc/user/installation.md)** - インストール手順・ビルドガイド（Windows / Android）
- **[user-guide.md](./doc/user/user-guide.md)** - 基本的な使用方法・操作ガイド
- **[troubleshooting.md](./doc/user/troubleshooting.md)** - トラブルシューティング
- **[credits-and-license.md](./credits-and-license.md)** - 権利表記・著作権・ライセンス（使用単語・規格等の権利者表記）

## 🗺️ まず辿る入口（ロードマップ・テーマ別トピック目次）

散在する設計書・仕様書・検討書を横断して探す場合は、以下のトピック目次および現行ロードマップを起点にしてください。

- **[テーマ別トピック目次 (doc/topics/index.md)](./doc/topics/index.md)** - 全テーマ（配布・更新 / ウィンドウ / SHIORI・VFS / UI / 品質検証 / センシティブ / アーカイブ）の総合目次
- **[全体実装ロードマップ (implementation-roadmap.md)](./doc/developer/roadmap/implementation-roadmap.md)** - Phase 1〜6 の全体開発段階
- **[当面の実装計画 (near-term-implementation-plan.md)](./doc/developer/roadmap/near-term-implementation-plan.md)** - Phase 2 の具体的な実装手順
- **[後回しの実装計画 (deferred-implementation-plan.md)](./doc/developer/roadmap/deferred-implementation-plan.md)** - Phase 3〜6 および要慎重検討トラック
- **[ドキュメント再分類作業計画 (documentation-reclassification-plan.md)](./doc/developer/roadmap/documentation-reclassification-plan.md)** - Phase 1 のドキュメント整理方針

## 🛠️ 第1層: 内部設計・開発者向け文書 (`doc/`)

### 開発者向け (`doc/developer` — [全目次](./doc/developer/index.md))

- **[architecture.md](./doc/developer/core/architecture.md)** - システムアーキテクチャ（Frontend / Tauri Bridge / Rust Backend）
- **[build-configuration.md](./doc/developer/release-and-ops/build-configuration.md)** - ビルド設定リファレンス（Vite / Cargo Features / キャッシュレスビルド / 検証コマンド）
- **[app-updater.md](./doc/developer/release-and-ops/app-updater.md)** - アプリ本体自動アップデーター仕様（`tauri-plugin-updater`・署名・更新分類）
- **[distribution-strategy.md](./doc/developer/release-and-ops/distribution-strategy.md)** - 配布形態・チャネル戦略（形式×経路・アセット保護）
- **[packaging-and-release.md](./doc/developer/release-and-ops/packaging-and-release.md)** - パッケージング・リリース方針（Windows / Android ビルド構成・`release.yml`）
- **[toml-configuration.md](./doc/developer/release-and-ops/toml-configuration.md)** - TOML 設定ファイル仕様（`config.initial.toml` / `config.local.toml`）
- **[code-continuity-and-upgrade-policy.md](./doc/developer/release-and-ops/code-continuity-and-upgrade-policy.md)** - コードの継続性とアップデート互換性方針（データ・IPC・署名鍵保護）
- **[dpi-patch-spec.md](./doc/developer/specs/dpi-patch-spec.md)** - `dpi` クレート改変仕様・記録書（`patches/dpi` / `#251`）

### 📐 設計・開発サブ領域・検討中 (`doc/index.md` — [全体目次](./doc/index.md), `doc/proposals/` — [検討中・未決定](./doc/proposals/index.md), `doc/archive/` — [アーカイブ](./doc/archive/index.md))

- **[ghost-loading-and-animation-policy.md](./doc/developer/design-cache-and-async/ghost-loading-and-animation-policy.md)** - ゴースト読み込み・バナー・会話表示・サーフィス描画の負荷対策コンセプト
- **[implementation-plan-and-spec.md](./doc/archive/planning/implementation-plan-and-spec.md)** - 統合技術仕様書 (Phase 2+)
- **[spec-implementation-and-assurance-plan.md](./doc/developer/planning/spec-implementation-and-assurance-plan.md)** - 仕様実装・動作保証 通貫計画（保証レベル L0〜L4・Phase A〜F）
- **[mockup-and-android-spec.md](./doc/developer/design-ui/mockup-and-android-spec.md)** - UI/UX & モックアップ仕様書（PCシミュレーション・モバイル画面設計）
- **[ui-and-menu-spec.md](./doc/developer/design-ui/ui-and-menu-spec.md)** - 標準UI & 拡張メニュー仕様書
- **[license-display-study.md](./doc/proposals/studies/license-display-study.md)** - ライセンス表示の検討ドキュメント（現行課題・表示方式比較・配布/CI統合方針）
- **[window-design.md](./doc/developer/design-ui/window-design.md)** - ウィンドウ設計（Windows検証 / Android Single Container）
- **[windows-install-and-data-directory-study.md](./doc/proposals/studies/windows-install-and-data-directory-study.md)** - Windows 版インストール先・`UserDataRoot`・マルチドライブ検討書

## 📚 第2層: 外部リポジトリ (公式仕様)

- **[ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/)** - 伺か標準仕様 / ゴースト / シェル (`ukadoc-spec/` サブモジュール)
- **[ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp)** - SSP 拡張仕様 / メニュー規格 (`ukadoc-ssp/` サブモジュール)

## 🔧 第3層: 突合文書 (実装適合マスタ: `spec/`)

- **[SUMMARY.md](./spec/SUMMARY.md)** - **規格別実装適合度自動集計マスタサマリ**
- **[compliance/index.md](./doc/compliance/index.md)** - **仕様準拠・監査記録目次 (`doc/compliance/`)**
- **[ssp-master-compatibility-spec](./doc/ssp-spec/implicit-specs/index.md)** - SSP 互換・暗黙規格統括マスター仕様書 (96 DPI換算, Mutex, DLL, `seriko.use_self_alpha`等)
- **[ssp-font-and-ui-spec](./doc/ssp-spec/implicit-specs/font-and-dpi.md)** - SSP 暗黙仕様: フォントサイズ・インライン要素サイズフィット規格
- **[explorer](./doc/ssp-spec/external-specs/explorer.md)** - エクスプローラ機能仕様
- **[menu-bitmap](./doc/ssp-spec/external-specs/menu-bitmap.md)** - オーナードローメニュー・背景画像仕様
- **[window-snap](./doc/ssp-spec/external-specs/window-snap.md)** - ウィンドウ・スナップ機能および位置リセット仕様

### 内部仕様ディレクトリ (`doc/nam-spec/` — [全目次](./doc/nam-spec/index.md), `doc/ssp-spec/` — [全目次](./doc/ssp-spec/index.md))

各詳細仕様はサブディレクトリごとの `index.md` に分割されています。全一覧は **[テーマ別トピック目次](./doc/topics/index.md)** を参照してください。

- **[standard-ghost-spec](./doc/nam-spec/ghost/standard-ghost-spec/index.md)** - 公式サンプルキャラクター仕様書（`mock_nanai`）
- **[sakura-script-and-balloon-spec](./doc/nam-spec/shiori-script/sakura-script-and-balloon-spec/index.md)** - さくらスクリプトパーサー & バルーン文字送り仕様書
- **[surfaces-and-collision-spec](./doc/nam-spec/ghost/surfaces-and-collision-spec/index.md)** - `surfaces.txt` アニメーション合成 & 当たり判定仕様書
- **[encoding-and-vfs-spec](./doc/nam-spec/platform/encoding-and-vfs-spec/index.md)** - 文字コード変換 (Shift_JIS ↔ UTF-8) & 仮想ファイルシステム (VFS) 仕様書
- **[android-overlay-and-service-spec](./doc/nam-spec/platform/android-overlay-and-service-spec/index.md)** - Android システムオーバーレイ & 常駐生存仕様書
- **[android-unified-overlay.md](./doc/nam-spec/android-unified-overlay.md)** - Android 全キャラ単一ウインドウ統合表示（opt-in）
- **[plugin-and-shiori-fallback-spec](./doc/nam-spec/shiori-script/plugin-and-shiori-fallback-spec/index.md)** - プラグイン & SHIORI 読込み・代替読込み (Fallback) 仕様書
- **[wasm-and-plugin-extensibility](./doc/nam-spec/platform/wasm-and-plugin-extensibility/index.md)** - WASM化指針 & JavaScript拡張システム仕様書
- **[shiori-support-design.md](./doc/developer/architecture/shiori-support-design.md)** - SHIORI 対応検討・実行アーキテクチャ設計（単一ゴースト複数キャラクター前提）
- **[shiori-integration](./doc/nam-spec/shiori-script/shiori-integration/index.md)** - SHIORI 組み込み統合技術仕様
- **[ssp-compatibility-reference](./doc/ssp-spec/implicit-specs/ssp-reference-overview.md)** - SSP 仕様ベース 統合互換リファレンスマニュアル
- **[local-reference-and-test-spec](./doc/nam-spec/platform/local-reference-and-test-spec/index.md)** - ローカル外部仕様・試験環境（local/）連携仕様書
- **[ghost-compatibility-gap-and-roadmap](./doc/nam-spec/ghost/ghost-compatibility-gap-and-roadmap/index.md)** - 伺かゴースト互換性ギャップ分析と実装改善ロードマップ仕様書
- **[compatibility-implementation-plan](./doc/archive/compatibility-implementation-plan/index.md)** - 互換実装計画仕様書

## ⚠️ 要慎重検討（一部に破壊的変更・互換判断の論調を含む検討案）

以下の文書には **破壊的変更オプション・互換性切り捨て判断・OS 制約** に踏み込む論調が含まれます（未決定）。通常の段階的改善と切り分けて参照してください。

- **[cache-system-reassessment.md](./doc/proposals/sensitive/cache-system-reassessment.md)** - 全キャッシュシステムの棚卸し・統合・廃止検討
- **[native-architecture-study.md](./doc/proposals/sensitive/native-architecture-study.md)** - ネイティブ化アーキテクチャ検討案（Windows / Android 横断・破壊的変更オプション整理）
- **[ts-to-wasm-migration-plan.md](./doc/proposals/sensitive/ts-to-wasm-migration-plan.md)** - TypeScript → WASM (Rust) 網羅的移行計画
- **[external-crate-sharing-study.md](./doc/proposals/sensitive/external-crate-sharing-study.md)** - 他ベースウェアとの共通化・外部クレート化検討
- **[ssp-extension-triage.md](./doc/proposals/sensitive/ssp-extension-triage.md)** - SSP 拡張機能（`ukadoc-ssp/functions`）仕分け・実装方針
- **[custom-operation-system-study.md](./doc/proposals/sensitive/custom-operation-system-study.md)** - NAM 独自操作システムおよびメニュー・サブメニュー拡張 検討書
- **[android-window-architecture.md](./doc/proposals/sensitive/android-window-architecture.md)** - Android ウインドウアーキテクチャおよびオーバーレイ提供方式の検討・計画
- **[android-native-overlay-study.md](./doc/proposals/sensitive/android-native-overlay-study.md)** - Android オーバーレイ ネイティブ化案 検討書
- **[android-overlay-return-to-app-study.md](./doc/proposals/sensitive/android-overlay-return-to-app-study.md)** - Android オーバーレイからアプリ画面へ戻る導線の検討書

## 📋 プロセス・調査研究

### 開発プロセス & 履歴 (`doc/developer/process` — [全目次](./doc/developer/process/index.md), [アーカイブ](./doc/archive/index.md))

- **[ai-driven.md](./doc/developer/process/ai-driven.md)** - AI 駆動開発の手法と実践記録
- **[development-approach.md](./doc/developer/process/development-approach.md)** - 開発アプローチ・技術選定
- **[doc-history.md](./doc/archive/planning/doc-history.md)** - ドキュメント変更履歴
- **[documentation-proposal.md](./doc/archive/planning/documentation-proposal.md)** - ドキュメント戦略・提案

### 🔬 調査・研究メモ (`doc/proposals/research` — [全目次](./doc/proposals/research/index.md))

- **[all_desktopmascot.md](./doc/proposals/research/all_desktopmascot.md)** - デスクトップマスコットの立ち位置・原理検討メモ
- **[baseware-comparison-plan.md](./doc/proposals/research/baseware-comparison-plan.md)** - 既存ベースウェア比較検討（計画・比較一覧・技術コミュニティ）
- **[compare_chara_solution.md](./doc/proposals/research/compare_chara_solution.md)** - キャラクターソリューション比較
- **[compare_device_solution.md](./doc/proposals/research/compare_device_solution.md)** - 音声アシスタント・スマートデバイス比較
- **[dependency-licenses.md](./doc/proposals/research/dependency-licenses.md)** - 依存ライセンス調査報告書（Rust/npm/伺か系SHIORI）

## 🔗 関連ナレッジ・姉妹リポジトリ（外部参照）

`nam` 単体の詳細仕様・実装契約の正本は本リポジトリの `doc/` 配下で管理します。エコシステム全般の資料目録・互換実装知見や、複数リポジトリ横断の設計方針は以下の公開リポジトリを参照してください（手元環境でのローカル参照パス解決規約は [ローカル環境接続・外部参照アダプタ仕様書](./doc/nam-spec/platform/local-reference-and-test-spec/index.md) を参照）。

- **[nanai-ukagaka-knowledge](https://github.com/nanaisisi/nanai-ukagaka-knowledge)** - 伺かエコシステムの一次仕様・ベースウェア・SHIORI・ツール目録および汎用互換実装知見（OKF v0.3）
- **[nanai-ukagaka-dev-knowledge](https://github.com/nanaisisi/nanai-ukagaka-dev-knowledge)** - `nam` / `nanai-ghost` / 派生ベースウェア検証ライン間の横断アーキテクチャ・仕様適合マップ（OKF v0.3）
- **[doc-nam-spec](https://github.com/nanaisisi/doc-nam-spec)** - `nam` 独自仕様（`doc/nam-spec/`）のスタンドアロンミラー
- **[doc-ssp-inferred-spec](https://github.com/nanaisisi/doc-ssp-inferred-spec)** - SSP 推測・暗黙仕様（`doc/ssp-spec/`）のスタンドアロンミラー

## 🚀 クイックスタート

### 初めて使う方

1. **[インストールガイド](./doc/user/installation.md)** でアプリをインストール
2. **[ユーザーガイド](./doc/user/user-guide.md)** で基本的な使用方法を確認
3. 問題が発生した場合は **[トラブルシューティング](./doc/user/troubleshooting.md)** を参照

### 開発に参加したい方

1. **[貢献ガイド](../CONTRIBUTING.md)** で貢献方法を確認
2. **[システムアーキテクチャ](./doc/developer/core/architecture.md)** でシステム構成を理解
3. **[AI 主導開発](./doc/developer/process/ai-driven.md)** で開発手法を把握

## 📝 ドキュメントの特徴

### AI 主導開発の記録

このプロジェクトは、AI（GitHub Copilot）を活用した開発手法の実践例です。そのため、従来のドキュメントとは異なる特徴があります：

- **AI 関与の明記**: 各ドキュメントで AI の関与度を明記
- **開発プロセスの記録**: AI 活用の具体的な手法を記録
- **品質管理手法**: AI 生成コンテンツの品質管理方法

### 継続的な更新

- **開発と連動**: コードの変更と同期してドキュメントを更新
- **フィードバック反映**: ユーザーからの意見を積極的に取り入れ
- **品質向上**: 定期的な見直しと改善

## 🎯 対象読者

### 📱 エンドユーザー

- **デスクトップマスコット愛好家**
- **伺かユーザー**
- **Android アプリユーザー**

### 👨‍💻 開発者

- **オープンソース貢献者**
- **Tauri/Rust 開発者**
- **AI 活用開発に興味がある開発者**

### 🔬 研究者・学習者

- **AI 主導開発の研究者**
- **ソフトウェア開発手法の学習者**
- **クロスプラットフォーム開発の学習者**

## 🔍 ドキュメントを探す

### 目的別

- **インストールしたい** → [インストールガイド](./doc/user/installation.md)
- **使い方を知りたい** → [ユーザーガイド](./doc/user/user-guide.md)
- **問題を解決したい** → [トラブルシューティング](./doc/user/troubleshooting.md)
- **開発に参加したい** → [貢献ガイド](../CONTRIBUTING.md)
- **システムを理解したい** → [アーキテクチャ](./doc/developer/core/architecture.md)
- **AI 開発に興味がある** → [AI 主導開発](./doc/developer/process/ai-driven.md)

### 技術レベル別

- **初心者・ユーザー** → [ユーザー向けガイド](./doc/user/user-guide.md) (`doc/user` ディレクトリ)
- **開発者・コントリビューター** → [システムアーキテクチャ](./doc/developer/core/architecture.md) (`doc/developer` ディレクトリ)
- **設計・ロードマップ確認** → [全体ロードマップ](./doc/developer/roadmap/implementation-roadmap.md)、[テーマ別トピック目次](./doc/topics/index.md)
- **仕様策定・互換レイヤー実装** → [文字コード/VFS仕様](./doc/nam-spec/platform/encoding-and-vfs-spec/index.md)、[SHIORIフォールバック仕様](./doc/nam-spec/shiori-script/plugin-and-shiori-fallback-spec/index.md)、`spec/` ディレクトリ
- **開発プロセス・背景設計** → [AI主導開発](./doc/developer/process/ai-driven.md)、[開発アプローチ](./doc/developer/process/development-approach.md) (`doc/process` ディレクトリ)

## 🤝 ドキュメントの改善

### 改善の提案

ドキュメントの改善提案は以下の方法で受け付けています：

1. **GitHub Issues** - 誤字脱字、不明確な説明の報告
2. **Pull Requests** - 直接的な改善提案
3. **Discussions** - 大きな変更やアイデアの議論

### 貢献方法

- **誤字脱字の修正**
- **説明の明確化**
- **新しい情報の追加**
- **翻訳の支援**

詳細は[貢献ガイド](../CONTRIBUTING.md)を参照してください。

## 📊 品質管理

### 品質基準

- **正確性**: 技術的に正確な情報
- **完全性**: 必要な情報の網羅
- **最新性**: 最新の実装状況を反映
- **一貫性**: 統一されたスタイルと構造

### 更新プロセス

1. **定期レビュー**: 月次での内容確認
2. **コード連動**: 実装変更時の同期更新
3. **フィードバック反映**: ユーザー報告の対応
4. **品質チェック**: 公開前の最終確認

## 📅 更新履歴

### 2026 年 10 月 24 日

- ドキュメントインデックス（README.md）を再編し、全詳細仕様書へのリンクおよび実装状況を最新化
- 実装フェーズ（Tauri v2、mock_nanai 構成、フォールバック機構、VFS/文字コード仕様）の反映

### 2025 年 7 月 11 日

- 初期ドキュメント構成の作成
- AI 主導開発ドキュメントの追加
- ユーザーガイドの作成
- システムアーキテクチャの文書化

### 今後の予定

- 各プラットフォーム向け実機テストログの拡充
- WASM SHIORI ビルド・実行手順の追記
- 多言語対応

---

_このドキュメントは継続的に更新され、プロジェクトの成長と共に改善されます。_

_最終更新: 2026 年 10 月 24 日_
