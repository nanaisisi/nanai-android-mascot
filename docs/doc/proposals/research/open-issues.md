# Nanai Android Mascot - 課題・残タスク一覧 (Open Issues)

本ドキュメントは、GitHub Issues（Open 全 79 件 / 2026-12-19 時点・`#366`〜`#384` 反映済み、`#321` クローズ済み）を基準に、現在の課題・検討事項・残タスクを整理した一覧です。リリース対象ごとの進捗・確認チェックリストは [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md)、長期・後回しトラックは [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md) を参照してください。

---

## 1. GitHub Open Issues 一覧（全 79 件）

### 1.1 仕様互換・コア挙動・SHIORI / SAORI（22 件）

| Issue | タイトル | 区分・状態 | 関連ドキュメント / 補足 |
| :--- | :--- | :--- | :--- |
| `#244` | broken n shell (3 or more) | v0.3.0（実装済み・確認待ち） | 3 人目 `\p[2]`・4 シェル表示およびバルーンサイズ同期の最終確認 |
| `#248` | Add collision detection event | v0.3.0（実装済み・確認待ち） | 実ゴーストでの当たり判定整合確認 |
| `#250` | Broken spec support | 長期 / Phase 6 | 規格サポートの破損箇所・未対応仕様の継続修正 |
| `#284` | Improve any ghost and shiori | 長期 / Phase 6 | 多様なゴースト・SHIORI の動作安定化 |
| `#308` | Consider any shiori | v0.3.0（未実装・優先） | 各種 SHIORI エンジンの対応検討 |
| `#311` | Support metainfo-standard | v0.3.0（未実装） | `ukatech/metainfo-standard` 対応 |
| `#315` | Fix marker from shiori | v0.3.0（実装済み・確認待ち） | SHIORI マーカーおよびクロマキー透過確認 |
| `#317` | Add menu finish after wait for ghost finish event. | v0.3.0（実装済み・確認待ち） | 終了イベント待機と安全終了確認 |
| `#329` | Add ghost chenge wait for ghost change event. | v0.3.0（実装済み・確認待ち） | `OnGhostChanging` 待機確認 |
| `#330` | Improve baseware ghost | v0.3.0（実装済み・確認待ち） | デフォルトゴースト改善確認 |
| `#331` | Fix ghost update | v0.3.0（実装済み・確認待ち） | ゴーストネットワーク更新確認 |
| `#333` | Add ghost setting keep | v0.3.0（実装済み・確認待ち） | ゴースト設定保持確認 |
| `#334` | Add support 64bit dll | v0.3.0（実装済み・確認待ち） | 64bit SHIORI DLL プロキシ動作確認 |
| `#345` | Add support alternative SAORI | v0.3.0（未実装） | 代替 SAORI サポート |
| `#369` | Add impl spec priority and other not spec fn | v0.3.0（進行中・一部実装済み） | 規格優先度は作成済み（`10094225` / `9dbd8453`）、非規格機能は定義途中 |
| `#372` | Resolve ukadoc-spec/manual partial items (17) | v0.3.0（未実装・案 C Wave 2） | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| `#373` | Wire ukadoc-spec/descript partial items to UI (178) | v0.3.0（未実装・案 C Wave 2） | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| `#374` | Wire ukadoc-spec/list partial items & resolve 1 unconfirmed (580) | v0.3.0（未実装・案 C Wave 3） | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| `#375` | Wire remaining partial spec items (dev/spec/ssp config/howto) | v0.3.0（未実装・案 C Wave 4） | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| `#382` | Implement or mark unsupported 9 new system.* properties | v0.3.0（未実装） | `docs/spec/ukadoc-spec/list/propertysystem/property-system/` |
| `#383` | Raise spec test traceability & assurance levels (L2 -> L3/L4) | 長期 / v0.4.0 | `#250` から分離したテスト・保証レベル向上 |
| `#384` | Implement ukadoc-ssp/functions unimplemented items (139) | 長期 / v0.4.0 | 案 C から分離した `ukadoc-ssp/functions` 未実装分 |

### 1.2 UI・シェル・バルーン・描画・メディア（22 件）

| Issue | タイトル | 区分・状態 | 関連ドキュメント / 補足 |
| :--- | :--- | :--- | :--- |
| `#285` | Add input boxes | v0.3.0（実装済み・確認待ち） | 主要入力ダイアログ確認 |
| `#296` | Remake Calender modiable window | v0.3.0（実装済み・確認待ち） | カレンダー表示・編集・移動確認（[calendar-enhancement-study.md](../studies/calendar-enhancement-study.md)） |
| `#316` | Improve util window design and move | v0.3.0（実装済み・確認待ち） | ユーティリティウィンドウ改善確認 |
| `#322` | Fix kisekae | v0.3.0（実装済み・確認待ち） | 着せ替え切替・状態復元確認 |
| `#325` | Improve chroma key etc | v0.3.0（実装済み・確認待ち） | PNA / クロマキー描画確認 |
| `#326` | Improve close balloon | v0.3.0（実装済み・確認待ち） | バルーン終了・割り込み挙動確認 |
| `#327` | Improve menu sidebar aspect ratio | v0.3.0（実装済み・確認待ち） | メニューサイドバーのアスペクト比維持確認 |
| `#328` | Improve menu change between shell | v0.3.0（未実装） | メインキャラ・n キャラ・カレンダー間で縦の長さが異なるメニュー切替時のサイズ・描画改善 |
| `#332` | Add version display | v0.3.0（実装済み・確認待ち） | バージョン表示確認 |
| `#336` | Add support multi tap pono-droid style | v0.3.0（未実装） | pono-droid 風マルチタップ対応 |
| `#338` | Improve selected design to mark only, remove hover design | v0.3.0（実装済み・確認待ち） | マーク選択・ホバー削除確認 |
| `#339` | Improve line break or font size | v0.3.0（実装済み・確認待ち） | 改行・フォントサイズ確認 |
| `#341` | Add lite /dark theme mode menu etc original | v0.3.0（実装済み・確認待ち） | ライト／ダークテーマ確認 |
| `#342` | Add hit transparent | v0.3.0（実装済み・確認待ち） | 透過領域クリックスルー確認（[hit-test-transparency-improvement-study.md](../studies/hit-test-transparency-improvement-study.md)） |
| `#346` | Add support svg sound file | v0.3.0（未実装） | Qwen-SVG の CodeAudio 等の音声入り SVG サウンドファイル対応 |
| `#347` | Consider support proposal Easing in SVG (RFC) | 長期 / 検討 | [svg-easing-rfc-study.md](../studies/svg-easing-rfc-study.md) |
| `#350` | Add identify svg etc file type | v0.3.0（未実装） | Qwen-SVG 等の静止画・動画・文字・音声統合 SVG を含む SVG 等の内容ベース種別識別 |
| `#351` | Add identify img lossless file | v0.3.0（未実装） | 可逆画像ファイルの種別判定 |
| `#352` | Add alignment | v0.3.0（実装済み・確認待ち） | `alignmenttodesktop` / `osuwari` / 軸ロック / Win32 DWM / Android `visualViewport` 追従を実装済み（[alignment-support-study.md](../studies/alignment-support-study.md)） |
| `#367` | Improve exproler, search etc | v0.3.0（進行中・一部実装済み） | エクスプローラー SSP スタイル改善済み（`ebf868b5` / `6b2e5773`）、検索等は継続 |
| `#370` | Fix cursor | v0.3.0（一部実装済み・確認待ち） | 修正コミット済み（`e1ae76cd` / `32f39b58`）・残件確認待ち |
| `#371` | Fix support animation | v0.3.0（未実装） | アニメーション対応修正 |

### 1.3 Android・マルチプラットフォーム・性能（6 件）

| Issue | タイトル | 区分・状態 | 関連ドキュメント / 補足 |
| :--- | :--- | :--- | :--- |
| `#295` | Add android reusing tray img, persistent notifications and menu buttons at app display. | v0.3.0（未実装） | Android トレイ画像再利用・常駐通知・メニューボタン |
| `#319` | Consider ensure continuity for both in-app and overlay displays. | v0.3.0（未実装） | Android インアプリ⇔オーバーレイ連続性 |
| `#324` | Consider Android background sound | v0.3.0（未実装） | Android バックグラウンド音声制御 |
| `#356` | Improve gpu accel | v0.3.0（未実装） | [gpu-acceleration-study.md](../studies/gpu-acceleration-study.md) |
| `#357` | Improve async | v0.3.0（未実装） | [async-runtime-compio-study.md](../studies/async-runtime-compio-study.md) |
| `#365` | Improve feature not windows | v0.3.0（未実装） | `#[cfg(windows)]` 分岐の Linux / macOS 向け整理・改善 |

### 1.4 配布・更新・署名・構成管理（19 件）

| Issue | タイトル | 区分・状態 | 関連ドキュメント / 補足 |
| :--- | :--- | :--- | :--- |
| `#299` | Support msstore for distribution | 長期 / Phase 5 | Microsoft Store 配布対応 |
| `#300` | Support distribution | 長期 / Phase 5 | 配布チャネル全般（[distribution-strategy.md](../../developer/release-and-ops/distribution-strategy.md)） |
| `#301` | Support Google Play for distribution | 長期 / Phase 5 | Google Play 配布対応 |
| `#302` | Support winget for distribution | 長期 / Phase 5 | `winget-pkgs` 配布対応 |
| `#304` | Support F-droid for distribution | 長期 / Phase 5 | F-Droid 配布対応 |
| `#305` | Add sign | 長期 / Phase 5 | リリース署名基盤 |
| `#306` | Add windows sign | 長期 / Phase 5 | Windows コード署名対応 |
| `#335` | Rename helper areka like name | v0.3.0（実装済み・確認待ち） | ヘルパー名称変更確認（[binary-and-directory-naming-study.md](../studies/binary-and-directory-naming-study.md)） |
| `#337` | Decup default ghost to user ghost repo | v0.3.0（一部実装済み・未完了） | `UserDataRoot` 初回シード分離のみ済。外部ユーザーゴーストリポジトリ（`nanai-ghost` 等）への切り出し・ビルド／CI 取得連携は未完了 |
| `#349` | Add support for creating nar files ci | v0.3.0（未実装） | CI での `.nar` ファイル生成対応（GitHub Actions Marketplace 公開も視野に検討） |
| `#353` | Consider remove plugin | v0.3.0（未実装） | プラグイン機能の削除／再設計判断（[tauri-plugin-migration-study.md](../studies/tauri-plugin-migration-study.md)） |
| `#354` | Add support quic/http3 | v0.3.0（未実装・一部確認） | HTTP/3 QUIC 通信（[quic-http3-support-study.md](../studies/quic-http3-support-study.md)） |
| `#355` | Update not copy originality | v0.3.0（未実装） | [copy-to-originality-study.md](../studies/copy-to-originality-study.md) |
| `#362` | Fix scoop update | v0.3.0（実装済み・確認待ち） | Scoop 版 `userData` 永続化（[user-data-directory.md](../../developer/release-and-ops/user-data-directory.md)） |
| `#363` | Fix self update save data | v0.3.0（実装済み・確認待ち） | 自己更新時の保存データ維持 |
| `#364` | Add support experimental settings | v0.3.0（未実装） | SSP 本家「設定：詳細設定（実験的な設定）」追随実装（`docs/ukadoc-ssp/config/advanced.md`） |
| `#376` | Rename nam-* crates to nam-ukagaka-* and mark private crates publish = false | v0.3.0（未実装） | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |
| `#377` | Prepare and publish initial crates to crates.io (vfs/surface/shiori-*) | v0.3.0（未実装） | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |
| `#378` | Remove legacy nanai CLI alias from installers and Scoop manifest | v0.3.0（未実装） | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |

### 1.5 開発基盤・ドキュメント・QA（10 件）

| Issue | タイトル | 区分・状態 | 関連ドキュメント / 補足 |
| :--- | :--- | :--- | :--- |
| `#340` | Consider dev tool and skill | v0.3.0（実装済み・確認待ち） | 開発ツール・スキル整備確認 |
| `#348` | Add doc spec index of spec doc directories | v0.3.0（実装済み・確認待ち） | 仕様ディレクトリ目次確認 |
| `#359` | Improve repo project file | v0.3.0（実装済み・確認待ち） | プロジェクト設定整理確認 |
| `#360` | Add release note struct | v0.3.0（実装済み・確認待ち） | リリースノート書式・生成確認 |
| `#361` | Add doc plan v0.3.0 | v0.3.0（未実装） | v0.3.0 計画ドキュメント作成・合意 |
| `#366` | Improve auto qa | v0.3.0（一部実装済み・確認待ち） | `f1462e8a`（`Improve qa`）適用済み・残件確認待ち |
| `#368` | Add doc guide refactoring | v0.3.0（実装済み・確認待ち） | `5c3b8451`（`Add doc guide slop refactoring`）作成済み |
| `#379` | Decide & automate license notices freshness check in CI | v0.3.0（未実装） | [license-display-study.md](../studies/license-display-study.md) |
| `#380` | v0.3.0 Android device QA | v0.3.0（未実装） | Android 実機総合動作確認 |
| `#381` | v0.3.0 Windows release QA | v0.3.0（未実装） | Windows 実機総合動作確認 |

---

## 2. 従来の技術課題メモの整理・現在地

初期段階から追跡されていた技術課題の現在の位置付けは以下の通りです。

- **Windows メッセージキューあふれ対策 (`0x80070718`)**: ドラッグ・追従ループの `requestAnimationFrame` コアレスおよび不要な IPC 削減へ統合（[performance-and-ipc-stabilization.md](../../developer/design-cache-and-async/performance-and-ipc-stabilization.md)）。
- **独立ウィンドウ（バルーン・キャラクター）の初期表示同期**: `show_subchar_window` / `show_balloon_window` の `await` 待機および `request-subchar-image` キャッシュ同期で対策済み。
- **C++ SHIORI 組み込みモジュールの整理**: Phase 3 でデッドコード整理を実施済み。今後の拡張は `#308`, `#334` へ引き継ぎ。
- **SSTP / イベントパラメータ・当たり判定・レガシー画像形式**: `#248`, `#250`, `#284`, `#325`, `#351` の各 Issue として継続追跡中。
- **Android 常駐・オーバーレイ・非 Windows 環境対応**: `#295`, `#319`, `#324`, `#365` の各 Issue として継続追跡中（`#321` は `v0.2.2` で修正済みとみなしてクローズ済み）。
