# 後回しの細かい実装段階（Deferred Implementation Plan）

本文書では、[implementation-roadmap.md](./implementation-roadmap.md) における **Phase 3 以降（当面は後回しとし、Phase 2 完了後または必要になったタイミングで段階的に着手する作業）** を細分化して管理します。先行するドキュメント整理は [documentation-reclassification-plan.md](./documentation-reclassification-plan.md)、当面の実装作業は [near-term-implementation-plan.md](./near-term-implementation-plan.md) を参照してください。

---

## Phase 3: リンター対応・構造整理

- **目的**: 静的解析・構造リンターで許容リスト（`.deslop-please.allow`）に逃がしている構造負債や未使用警告を解消し、保守性を高める。
- **主な作業**:
  - [x] `npm run lint:deslop` で報告されるフロントエンド循環依存（`ui/ts/` 配下の `core` / `ui` / `surface` / `ghost` 間および `internal-window-manager` 内）をイベント・インターフェース分離で段階的に解消する
  - [x] `wide-directory` 指摘ディレクトリ（`ui/ts/core/`, `ui/ts/ui/`, `ui/ts/surface/`, `ui/ts/ghost/`, `tests/` 等）を責務単位のサブディレクトリへ整理する
  - [x] `.deslop-please.allow` を `deslop-please --update-allow` で段階的に縮小する（36 件 → 20 件 → 9 件。`module-cycle` 2 件および不要な `field-leak` 9 件を解消し、残る 9 件を上限ベースラインとして維持）
    - `field-leak`（2 件）: `DockManager::_attachedElement` / `_gestureRecognizer`（`AndroidBridge` 公開 getter 契約および既存単体テストでの参照一致検証のため維持）
    - `shallow-module`（6 件）: `scripts/verification`, `ghost/command-handler/dialogs`, `ghost/command-handler/system`, `surface/interaction/drag`, `commands::file`, `commands::shell`（サブモジュールを束ねるバレル・ファサード／Tauri コマンド登録入口としての意図的構造）
    - `wide-directory`（1 件）: `cpp/yaya-shiori/tinyxml2/docs/search/`（外部サブモジュール生成物のため対象外）
  - [x] `cargo check --tests` で出ている既存デッドコード警告（`shiori/cpp.rs` 等）の使用箇所整理または整理削除を行う
  - [x] `npm run lint:rust`（`cargo-coupling` Grade B+ 以上、Critical/High/Cycle 0）を維持する
  - [x] `#251` 外部クレート `dpi` パッチ（`Cargo.toml` の `[patch.crates-io]`、[dpi-patch-spec.md](../specs/dpi-patch-spec.md)）の解消：真因が `.cargo/config.toml` の `[profile.dev]` における Cranelift × LLVM コード生成バックエンド混在（Windows x64 ABI 不整合）であることを特定し、`llvm` 統一により公式 `dpi 0.1.2` で正常起動することを確認・撤去完了

---

## Phase 4: 実機検証・品質保証 (QA)

- **目的**: 単体テストや静的チェックでは確認できない OS 実環境・権限・パッケージング動作を検証する。
- **主な作業**:
  - [ ] **Windows 実機検証**: NSIS インストーラー導入、署名付き `tauri-plugin-updater` の実更新・再起動、設定→フォルダタブでの別ドライブ移行（`EXDEV` 回避）、ポータブルモード（`.portable` / `userData/`）を検証する
  - [ ] **Android 実機／エミュレータ検証**: オーバーレイ権限（`SYSTEM_ALERT_WINDOW`）、`NanaiForegroundService`、Release APK の R8 難読化影響、`android:installLocation="auto"` での SD カード移動、SAF 経由の `.nar` 取り込みを検証する

---

## Phase 5: 後回しの配布・署名・ストア対応（将来検討 / ベストエフォート）

現時点では非対応とし、公開規模の拡大や要望に応じて個別に着手する。詳細は [distribution-strategy.md](../release-and-ops/distribution-strategy.md) を参照。

- **署名・証明書・SmartScreen 対策**:
  - [ ] Windows 向け商用コード署名証明書または OSS 向けコード署名（SignPath.io 等）の導入を検討する
  - [ ] Android 向けリリース署名証明書（Keystore / アップロード鍵）の生成・安全なバックアップと GitHub Secrets（`ANDROID_KEYSTORE_*`）への登録・運用を整備する（Google Play 提出時は Play App Signing との鍵分離も検討）
- **アプリストア系**:
  - [ ] **Microsoft Store**: MSIX（`windows.fullTrustProcess` 宣言と仮想化対応）または非パッケージ Win32 インストーラー提出、およびストア版向けビルドフラグでの `tauri-plugin-updater` 無効化を整備する
  - [ ] **Google Play**: AAB 提出、オーバーレイ権限等のストア審査説明準備、プレイポリシー整合確認を行う
  - [ ] **F-Droid**: 公式再現ビルドレシピ（Rust + Android NDK + Vite + `wasm-pack`）または IzzyOnDroid / 自前 F-Droid リポジトリ配信を検討する
- **その他パッケージ管理・ドキュメント整備**:
  - [ ] `winget-pkgs` へのマニフェスト登録、および必要に応じて PowerShell インストーラー（`install.ps1`）の配布を検討する
  - [ ] 機能追加・変更に合わせてユーザー向けドキュメント（[installation.md](../../user/installation.md), [user-guide.md](../../user/user-guide.md), [troubleshooting.md](../../user/troubleshooting.md)）を最新化する

---

## Phase 6: 規格対応・多言語化の推進（長期・数か月単位）

- **目的**: 課題がなくなるまで時間をかけて継続的に取り組む長期トラックとして、UKADOC / SSP 互換仕様の未実装・部分実装・互換不具合を段階的に解消するとともに、アプリ全体の多言語対応（i18n）を進める。
- **主な作業（代表的な関連 Issue）**:
  - [ ] **【優先実装】Add input boxes**: 各種インプットボックス（`inputbox` / `passwordinput` / `textareabox` / `sliderinput` / `dateinput` / `timeinput` / `ipinput` / `teachbox` / `communicatebox` 等）の未対応仕様・オプション・ウィンドウ／Android 経路・イベント通知の仕上げと互換性検証を、後回し（Phase 6）内の最優先項目として先行実装する
  - [ ] **【強化方針】カレンダー（シェル・バルーン・メニュー系に次ぐ常駐デスクトップ表現）**: 現行の `main` 共用モーダルから専用ウィンドウ（`skip_taskbar: true`）へ分離し、カレンダースキン・プラグイン・スケジュール連携・常駐配置を含む主要機能として段階的に強化する（[calendar-enhancement-study.md](../../proposals/studies/calendar-enhancement-study.md), [windows-taskbar-and-preview-spec.md](../window-and-shell/windows-taskbar-and-preview-spec.md)）
  - [ ] `#284` Improve any ghost and shiori（多様なゴースト・SHIORI の動作安定化と互換性向上）
    - **将来的な検証対象ゴースト方針**: 同梱の基準ゴースト（`assets/ghost/mock_nanai`）および自動検証用 Conformance Ghost に加え、**公式ゴースト**（SSP 同梱の `Emily/Phase4.5` や主要ベースウェア／SHIORI 公式・標準サンプル系）および**著名・代表的なゴースト**（YAYA / 里々 / 華和梨などの主要 SHIORI、着せ替え、3 人目以降の複数シェル、SAORI、特殊バルーン・表現を用いる代表作、ならびに下記の高負荷ゴースト）を将来的な互換性検証対象として位置づける（詳細: [verification-target-ghosts.md](../planning/verification-target-ghosts.md)）
    - **配置・権利境界**: 第三者著作物を含む外部ゴーストはリポジトリへ同梱・コミットせず（`.gitignore` 管理外のローカル環境へ手動配置）、ローカル実機での手動／半自動互換検証および回帰確認に用いる
  - [ ] `#250` Broken spec support（規格サポートの破損箇所・未対応仕様の継続的な修正）
  - [ ] `#248` Add collision detection event（当たり判定イベントの網羅・整合性向上）
  - [x] `#244` broken n shell (3 or more)（3 人目 `\p[2]`・4 シェル表示およびバルーンサイズ同期を修正済み・`v0.3.0` 最終確認待ち）
  - [ ] [spec-implementation-and-assurance-plan.md](../planning/spec-implementation-and-assurance-plan.md) に沿い、未実装または Core/Backend Only に留まっている仕様項目の UI 接続・テスト紐付けを進める
  - [ ] `npm run verify:spec` で検出される未作成スペックや未マッピング見出しの整理を進め、保証レベル（L2 → L3 / L4）を引き上げる
  - [ ] ネットワーク更新（`updates2.dau` / `updates.txt`）や外部プロトコル（SAORI / SSTP / FMO / PLUGIN）のエッジケース互換検証を拡充する
  - [ ] **高負荷ゴースト互換・性能目標（`CLDSP2+` / `ssp_doom`）**: 近年の高負荷ゴーストである `CLDSP2+`（FMDSP 風サウンドプレイヤー）および `ssp_doom`（伺か DOOM、7〜15+ FPS 動作）の実用動作をベンチマーク目標に据え、高負荷ゴーストを契機に進む SSP 本体の最適化・拡張アップデートも継続的に学習・追従しながら以下を段階的に整備する（詳細: [high-load-ghost-optimization-study.md](../../proposals/studies/high-load-ghost-optimization-study.md)）
    - 高頻度 SHIORI / 同期タイマー（`\![timerraise]`・`\![raise]`・`OnKeyPress` / `OnMouseMove`）の低遅延・非ブロッキング化（IPC キュー詰まり・32bit ホスト往復オーバーヘッドの削減）
    - 高頻度サーフィス切替・動的画像（BMP/PNG/PNA 等）デコードおよび描画転送の軽量化（DOM スラッシング／GC スパイク回避）
    - SSP サウンド拡張（`\![sound,...]` 再生・シーク・音量・多重再生・`OnSoundStop`・スペクトラム／システムプロパティ連携）と複数スコープ独立描画（`#244`）の拡充
  - [x] **設定管理の完全単一化・SSP 直接運用（[ssp-config-compatibility-and-portability-study.md](../../proposals/studies/ssp-config-compatibility-and-portability-study.md)）**: `ui/ts/` 配下の直接 `localStorage` 読み書きを `app-settings.ts` 経由の Rust バックエンド単一保持へ統一し、`profiles/<slot>/setting/{general,ghost,ssp}.txt` の直接読み書き（`setting_txt.rs`）を実装済み
  - [ ] **長期の多言語対応（i18n）**: UI 文字列・設定画面・エラーメッセージの言語リソース外部化、OS 言語の自動追従、日本語・英語を含む多言語ロケール拡充（`config/i18n.md` 準拠）を段階的に整備する

---

## v0.2.0 破壊的変更・機能追加（適用済み / QA 待ち）

- [x] **実行ファイル名・インストール先ディレクトリ名の `nanai-android-mascot` 統一**（[binary-and-directory-naming-study.md](../../proposals/studies/binary-and-directory-naming-study.md)）: `productName` / `mainBinaryName` / `[[bin]] name` を `nanai-android-mascot` へ、`install.ps1` の既定展開先を `%LOCALAPPDATA%\Programs\nanai-android-mascot` へ変更し、`hooks.nsh`・`release.yml`・Scoop マニフェストを連動更新する（`nam` / `nanai` の CLI エイリアスは維持）
- [x] **thilmera 式設定スロット・バージョン間移行・ZIP / SSP 転送互換ツール**（`#312`, `#313`, `#314`, [ssp-config-compatibility-and-portability-study.md](../../proposals/studies/ssp-config-compatibility-and-portability-study.md)）: `profiles/<slot>/profile.toml`（`schema_version = 1`）・`os_specific` 分離・`localStorage` 同期＆自動フラッシュ・`schedules.json` 同梱 ZIP 移植・SSP テキスト転送（`general.txt` / `ghost.txt` / `ssp.txt`）および設定画面「フォルダ」タブ UI を実装済み（Windows / Android 実機での最終 QA は Phase 4 で実施）
- [x] **`#289` / `#290` / `#292` / `#293` UI 不具合修正・導線追加**: スクリプト入力専用モーダル分離（`#289`）、Web 型プラグイン管理のテーブル型プラグイン エクスプローラ化（[modal-plugin-explorer.ts](../../../../ui/ts/ui/modal/modal-plugin-explorer.ts), `#290`）、ダークモード時のタブ／入力欄ホワイトアウト修正（`#292`）、Android アプリ表示メニューへのライセンス画面リンク追加（`#293`）を実装済み
- [x] **`#297` 多言語対応（i18n）の `v0.2.0` 実装**: [i18n/index.ts](../../../../ui/ts/i18n/index.ts) / [dictionaries.ts](../../../../ui/ts/i18n/dictionaries.ts) による日英（`auto` / `ja` / `en`）切り替え基盤、設定「国際化」タブでの言語選択、`index.html`・各種モーダル・コマンドパレット・`ssp_port.rs`（`ui_language`）の対応を実装済み（さらなる多言語ロケール拡充は Phase 6 で継続）

---

## 別枠（要慎重検討・段階導入）: アーキテクチャ刷新・独自拡張トラック

以下の 5 領域は **既存挙動・互換性・ネイティブ/UI 境界への影響が大きくセンシティブ** なため、通常のリファクタリングや規格実装とは切り離し、**事前の方針合意・PoC・段階的ロールバック可能な設計** を前提として個別に扱う。

| 対象領域                                           | 参照ドキュメント                                                                                                                                                                                                                                                                                     | センシティブな理由・留意点                                                                                                                             |
| :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| キャッシュシステムの棚卸し・統合・廃止             | [cache-system-reassessment.md](../../proposals/sensitive/cache-system-reassessment.md)                                                                                                                                                                                                               | 描画・SHIORI 応答・メモリ使用量・競合状態に直結し、誤った統合や廃止でリグレッションを起こしやすい                                                      |
| TS / WASM / Rust 境界の整理                        | [native-architecture-study.md](../../proposals/sensitive/native-architecture-study.md), [ts-to-wasm-migration-plan.md](../../proposals/sensitive/ts-to-wasm-migration-plan.md)                                                                                                                       | 破壊的変更やデータ受け渡し契約の変更を伴うため、局所対応と全面刷新の線引きが必須                                                                       |
| 他ベースウェアとの共通化・外部クレート化           | [external-crate-sharing-study.md](../../proposals/sensitive/external-crate-sharing-study.md)                                                                                                                                                                                                         | **仕様・UI 変更はない（互換影響は軽微）** が、作業量が膨大かつコードの別リポジトリ化は同時開発・追従が扱いづらいため、当面はワークスペース内整理を優先 |
| SSP 独自拡張の仕分け実装                           | [ssp-extension-triage.md](../../proposals/sensitive/ssp-extension-triage.md)                                                                                                                                                                                                                         | **仕様・互換性への判断**（何を維持し何を切り捨てるか）に直結し、実装すると保守負債も増えるため慎重検討                                                 |
| NAM 独自操作システム                               | [custom-operation-system-study.md](../../proposals/sensitive/custom-operation-system-study.md)                                                                                                                                                                                                       | **UI 仕様・SSP メニュー互換の独自改変**（すでに `LICENSE` 表示追加等でも影響が生じる領域）に関わるため慎重検討                                         |
| Android オーバーレイのネイティブ化・アプリ復帰導線 | [android-window-architecture.md](../../proposals/sensitive/android-window-architecture.md), [android-native-overlay-study.md](../../proposals/sensitive/android-native-overlay-study.md), [android-overlay-return-to-app-study.md](../../proposals/sensitive/android-overlay-return-to-app-study.md) | Android OS 制約（BAL・`SYSTEM_ALERT_WINDOW`・JNI スレッド安全性）が絡み、端末依存の不具合リスクが高い                                                  |
