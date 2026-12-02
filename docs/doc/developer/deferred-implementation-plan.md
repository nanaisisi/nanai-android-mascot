# 後回しの細かい実装段階（Deferred Implementation Plan）

本文書では、[implementation-roadmap.md](./implementation-roadmap.md) における **Phase 2 以降（当面は後回しとし、Phase 1 完了後または必要になったタイミングで段階的に着手する作業）** を細分化して管理します。直近の作業は [near-term-implementation-plan.md](./near-term-implementation-plan.md) を参照してください。

---

## Phase 2: リンター対応・構造整理

- **目的**: 静的解析・構造リンターで許容リスト（`.deslop-please.allow`）に逃がしている構造負債や未使用警告を解消し、保守性を高める。
- **主な作業**:
  - [ ] `npm run lint:deslop` で報告されるフロントエンド循環依存（`ui/ts/` 配下の `core` / `ui` / `surface` / `ghost` 間および `internal-window-manager` 内）をイベント・インターフェース分離で段階的に解消する
  - [ ] `wide-directory` 指摘ディレクトリ（`ui/ts/core/`, `ui/ts/ui/`, `ui/ts/surface/`, `ui/ts/ghost/`, `tests/` 等）を責務単位のサブディレクトリへ整理する
  - [ ] `.deslop-please.allow` を `deslop-please --update-allow` で段階的に縮小する
  - [ ] `cargo check --tests` で出ている既存デッドコード警告（`shiori/cpp.rs` 等）の使用箇所整理または整理削除を行う
  - [ ] `npm run lint:rust`（`cargo-coupling` Grade B+ 以上、Critical/High/Cycle 0）を維持する
  - [ ] `#251` 外部クレート `dpi` パッチ（`Cargo.toml` の `[patch.crates-io]`、[dpi-patch-spec.md](./specs/dpi-patch-spec.md)）の解消：パッチ維持は望ましくないため、上流クレートの修正取り込みまたはバージョン更新によるパッチ撤去を目標とする

---

## Phase 3: 実機検証・品質保証 (QA)

- **目的**: 単体テストや静的チェックでは確認できない OS 実環境・権限・パッケージング動作を検証する。
- **主な作業**:
  - [ ] **Windows 実機検証**: NSIS インストーラー導入、署名付き `tauri-plugin-updater` の実更新・再起動、設定→フォルダタブでの別ドライブ移行（`EXDEV` 回避）、ポータブルモード（`.portable` / `userData/`）を検証する
  - [ ] **Android 実機／エミュレータ検証**: オーバーレイ権限（`SYSTEM_ALERT_WINDOW`）、`NanaiForegroundService`、Release APK の R8 難読化影響、`android:installLocation="auto"` での SD カード移動、SAF 経由の `.nar` 取り込みを検証する

---

## Phase 4: ドキュメント整理・テーマ別トピックハブ構築

- **詳細作業計画**: [documentation-reclassification-plan.md](./documentation-reclassification-plan.md)（2 段階再分類方式、5 区分タグ付け、センシティブ文書の分離ルール、テーマ別トピックハブ設計）
- **目的**: 検討書・確定仕様・開発者ガイドが [docs/README.md](../../README.md) や各ディレクトリに散在して把握しづらい状態を解消し、テーマ別に目的の文書へすぐ辿り着ける導線を作る。
- **主な作業**:
  - [ ] [docs/README.md](../../README.md) のインデックスを最新化し、現行のロードマップ（`implementation-roadmap.md` / `near-term-implementation-plan.md` / `deferred-implementation-plan.md`）を最上位の入口として配置する
  - [ ] 以下のテーマ別トピック（またはハブセクション／専用インデックスファイル）を作成し、関連ドキュメント・検討書・実装ファイルを束ねる
    - **配布・更新・インストール**: `app-updater.md`, `distribution-strategy.md`, `packaging-and-release.md`, `windows-install-and-data-directory-study.md`
    - **ウィンドウ・オーバーレイ・スナップ**: `window-design.md`, `window-snap.md`, `android-window-architecture.md`, `android-native-overlay-study.md`, `android-unified-overlay.md`, `android-overlay-return-to-app-study.md`
    - **SHIORI・スクリプト・VFS**: `shiori-integration.md`, `shiori-support-design.md`, `sakura-script-and-balloon-spec.md`, `encoding-and-vfs-spec.md`, `plugin-and-shiori-fallback-spec.md`
    - **UI・操作・メニュー・ライセンス**: `ui-and-menu-spec.md`, `ssp-menu-exact-spec.md`, `custom-operation-system-study.md`, `license-display-study.md`
    - **検証・キャッシュ・アーキテクチャ**: `architecture.md`, `build-configuration.md`, `strict-code-verification-system.md`, `cache-system-reassessment.md`, `native-architecture-study.md`, `external-crate-sharing-study.md`
  - [ ] 古い計画・履歴文書（`TODO.md`, `implementation_plan.artifact.md`, `pending-issues-and-roadmap.md` 等）に「アーカイブ／現行ロードマップへの誘導バナー」を付与して新旧を区別する

---

## Phase 5: 後回しの配布・署名・ストア対応（将来検討 / ベストエフォート）

現時点では非対応とし、公開規模の拡大や要望に応じて個別に着手する。詳細は [distribution-strategy.md](./distribution-strategy.md) を参照。

- **署名・SmartScreen 対策**:
  - [ ] Windows 向け商用コード署名証明書または OSS 向けコード署名（SignPath.io 等）の導入を検討する
- **アプリストア系**:
  - [ ] **Microsoft Store**: MSIX（`windows.fullTrustProcess` 宣言と仮想化対応）または非パッケージ Win32 インストーラー提出、およびストア版向けビルドフラグでの `tauri-plugin-updater` 無効化を整備する
  - [ ] **Google Play**: AAB 提出、オーバーレイ権限等のストア審査説明準備、プレイポリシー整合確認を行う
  - [ ] **F-Droid**: 公式再現ビルドレシピ（Rust + Android NDK + Vite + `wasm-pack`）または IzzyOnDroid / 自前 F-Droid リポジトリ配信を検討する
- **その他パッケージ管理・ドキュメント整備**:
  - [ ] `winget-pkgs` へのマニフェスト登録、および必要に応じて PowerShell インストーラー（`install.ps1`）の配布を検討する
  - [ ] 機能追加・変更に合わせてユーザー向けドキュメント（[installation.md](../user/installation.md), [user-guide.md](../user/user-guide.md), [troubleshooting.md](../user/troubleshooting.md)）を最新化する

---

## Phase 6: 規格対応の推進（長期・数か月単位）

- **目的**: 課題がなくなるまで時間をかけて継続的に取り組む長期トラックとして、UKADOC / SSP 互換仕様の未実装・部分実装・互換不具合を段階的に解消する。
- **主な作業（代表的な関連 Issue）**:
  - [ ] `#284` Improve any ghost and shiori（多様なゴースト・SHIORI の動作安定化と互換性向上）
  - [ ] `#250` Broken spec support（規格サポートの破損箇所・未対応仕様の継続的な修正）
  - [ ] `#248` Add collision detection event（当たり判定イベントの網羅・整合性向上）
  - [ ] `#244` broken n shell (3 or more)（3 人目 `\p[2]` 以降の複数シェル表示・制御の**段階的解消・確認中**）
  - [ ] [spec-implementation-and-assurance-plan.md](../design/planning/spec-implementation-and-assurance-plan.md) に沿い、未実装または Core/Backend Only に留まっている仕様項目の UI 接続・テスト紐付けを進める
  - [ ] `npm run verify:spec` で検出される未作成スペックや未マッピング見出しの整理を進め、保証レベル（L2 → L3 / L4）を引き上げる
  - [ ] ネットワーク更新（`updates2.dau` / `updates.txt`）や外部プロトコル（SAORI / SSTP / FMO / PLUGIN）のエッジケース互換検証を拡充する

---

## 別枠（要慎重検討・段階導入）: アーキテクチャ刷新・独自拡張トラック

以下の 5 領域は **既存挙動・互換性・ネイティブ/UI 境界への影響が大きくセンシティブ** なため、通常のリファクタリングや規格実装とは切り離し、**事前の方針合意・PoC・段階的ロールバック可能な設計** を前提として個別に扱う。

| 対象領域 | 参照ドキュメント | センシティブな理由・留意点 |
| :--- | :--- | :--- |
| キャッシュシステムの棚卸し・統合・廃止 | [cache-system-reassessment.md](../design/cache-and-async/cache-system-reassessment.md) | 描画・SHIORI 応答・メモリ使用量・競合状態に直結し、誤った統合や廃止でリグレッションを起こしやすい |
| TS / WASM / Rust 境界の整理 | [native-architecture-study.md](../architecture/native-architecture-study.md), [ts-to-wasm-migration-plan.md](../architecture/ts-to-wasm-migration-plan.md) | 破壊的変更やデータ受け渡し契約の変更を伴うため、局所対応と全面刷新の線引きが必須 |
| 他ベースウェアとの共通化・外部クレート化 | [external-crate-sharing-study.md](../architecture/external-crate-sharing-study.md) | `nanai-core` / `crates/ui` / `src-tauri` 間の重複統合・クレート分割・公開 ABI（C ABI / WASM 分離）を伴い、ワークスペース全体の依存関係に影響する |
| SSP 独自拡張の仕分け実装 | [ssp-extension-triage.md](../nam-spec/ssp-extension-triage.md) | どこまで互換を追うか／切り捨てるかのプロダクト判断に直結し、一度実装すると保守負債が増える |
| NAM 独自操作システム | [custom-operation-system-study.md](../nam-spec/custom-operation-system-study.md) | 既存メニュー・SSP 操作感・Desktop/Android 差分の全てに影響するため、選択式 UI の慎重な検証が必要 |
| Android オーバーレイのネイティブ化・アプリ復帰導線 | [android-window-architecture.md](../nam-spec/android-window-architecture.md), [android-native-overlay-study.md](../nam-spec/android-native-overlay-study.md), [android-overlay-return-to-app-study.md](../nam-spec/android-overlay-return-to-app-study.md) | Android OS 制約（BAL・`SYSTEM_ALERT_WINDOW`・JNI スレッド安全性）が絡み、端末依存の不具合リスクが高い |
