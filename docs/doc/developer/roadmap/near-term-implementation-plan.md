# 当面の細かい実装段階（Near-Term Implementation Plan）

本文書では、[implementation-roadmap.md](./implementation-roadmap.md) における **Phase 2（当面のもろもろの実装）** を、着手順に細かい作業ステップへ分解して管理します（先行するドキュメント整理は [documentation-reclassification-plan.md](./documentation-reclassification-plan.md) を参照）。

---

## Step 1: アプリ本体アップデーターと配布基盤の仕上げ（関連: `#283`）

- **目的**: デスクトップ版 `tauri-plugin-updater` と GitHub Releases 連携を本番運用可能な状態にする。
- **主な作業**:
  - [x] `tauri-plugin-updater` 導入・Rust コマンド（`check_app_update` / `download_and_install_app_update` / `restart_app`）実装（[app_updater.rs](../../../../src-tauri/src/commands/update/app_updater.rs)）
  - [x] 起動時自動チェック・設定画面・サブメニュー・コマンドパレット・進捗ダイアログ実装（[updater.ts](../../../../ui/ts/core/app/updater.ts)）
  - [x] `release.yml` への `.sig` / `latest.json` 生成組み込み（[release.yml](../../../../.github/workflows/release.yml)）
  - [x] ローカルで `cargo tauri signer generate` を実行し、公開鍵（`TAURI_UPDATER_PUBKEY`）と秘密鍵（`TAURI_SIGNING_PRIVATE_KEY`）を GitHub Secrets / Variables へ登録する
  - [x] テストタグ（Pre-release または検証タグ）で `release.yml` の `.sig` / `latest.json` 生成を確認する（`v0.1.0` リリースにて生成を確認済み）

---

## Step 2: マルチドライブ・データルート分離・Android 移動対応の仕上げ

- **目的**: Windows の OS 操作／別ドライブ運用と Android の SD カード・外部ストレージ連携を安定させる。
- **主な作業**:
  - [x] `AndroidManifest.xml` への `android:installLocation="auto"` 設定（[AndroidManifest.xml](../../../../src-tauri/gen/android/app/src/main/AndroidManifest.xml)）
  - [x] `resolve_user_data_root` / `collect_user_data_roots` / `move_path_cross_drive` 実装（[paths.rs](../../../../src-tauri/src/common/paths.rs)）
  - [x] 設定画面「フォルダ」タブおよび `get_user_data_root` / `set_user_data_root` 実装（[config.rs](../../../../src-tauri/src/commands/config.rs), [settings-templates.ts](../../../../ui/ts/ui/templates/settings-templates.ts)）
  - [x] ゴースト／バルーンのインストール・更新・アンインストール経路で残存している直書きパスやクロスドライブ移動エッジケース（移動先既存時のマージ・ロールバック等）を点検する
  - [ ] ポータブルモード（`.portable` / `userData/` 同階層配置）と通常版の切り替え動作を Windows 実機で確認する
  - [x] （検討事項確定後）[windows-install-and-data-directory-study.md](../../proposals/studies/windows-install-and-data-directory-study.md) の配置方針を確定し、必要なら NSIS の既定インストール先・保護ルールを `tauri.conf.json` へ反映する（本体・データ分離型を採用し、`tauri.conf.json` に `installMode: "currentUser"` を明記・`install.ps1` の既定展開先を `Programs\nam` へ統一）

---

## Step 3: ライセンス表示 UI・状態保存まわりの整備（関連: `#282`, `#270`）

- **目的**: アプリ内の著作権・サードパーティライセンス表示を最新化し、タスクバー・アプリ状態保存の不具合を解消する。
- **主な作業**:
  - [x] `#282` [license-display-study.md](../../proposals/studies/license-display-study.md) の検討内容に沿い、ライセンス表示モーダルおよび同梱ファイル（`THIRD-PARTY-NOTICES.md` / `LICENSE-3RD-PARTY.html`）の内容を `npm run generate:licenses` で最新化する（新規追加した `tauri-plugin-updater` 等を含む）
  - [x] `#270` Save Taskbar App（タスクバー・連結プレビューの実装: [taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs) / 仕様: [windows-taskbar-and-preview-spec.md](../window-and-shell/windows-taskbar-and-preview-spec.md) — Windows 実機での最終動作確認は Phase 4 QA で実施）

---

## Step 4: Scoop 独自バケット構築（早期対応予定）

- **目的**: 外部審査なしで Windows ユーザー向けに CLI 導入・更新導線を提供する。
- **主な作業**:
  - [x] `scoop-bucket` トピック付きの専用 GitHub リポジトリを作成する（`nanaisisi/nanai-android-mascot-scoop-bucket` を作成済み）
  - [x] ポータブル ZIP（`*-windows-x86_64-portable.zip`）および `SHA256SUMS.txt` を参照するマニフェスト（`autoupdate`・`persist`・`"bin"` エイリアス定義）を配置する（`bucket/nanai-android-mascot.json` 配置済み。あわせて [release.yml](../../../../.github/workflows/release.yml) のポータブル ZIP 梱包対象を `nam.exe` へ修正済み）
  - [ ] `scoop bucket add` / `scoop install` / `scoop update` の動作を確認する（`scoop bucket add` / `scoop info` は確認済み。`v0.1.1` ポータブル ZIP に `nam.exe` が未同梱のため、`scoop install` / `scoop update` の実動作確認は次回リリース以降に実施）

---

## Step 5: CLI エイリアス登録・セルフアップデートコマンド（任意・拡張）

- **目的**: ターミナルや OS の実行ランチャーから短いコマンド名で起動・更新確認・適用を行えるようにする。
- **主な作業**:
  - [x] Windows 通常版（NSIS インストーラー [hooks.nsh](../../../../src-tauri/windows/hooks.nsh)）での `App Paths` レジストリ登録（`nam.exe` / `nanai.exe`）を整備する（Scoop 版 `"bin"` エイリアスは Step 4 バケット作成時に設定）
  - [x] 起動引数（`--check-update` / `--update` / `update`）のパースを追加し、通常版は `tauri-plugin-updater`、Scoop 配下（`\scoop\apps\` 検出）では `scoop update` 案内を行う（[parser.rs](../../../../src-tauri/src/setup/cli/parser.rs), [runtime.rs](../../../../src-tauri/src/setup/cli/runtime.rs)）
  - [x] PowerShell インストーラー（[install.ps1](../../../../install.ps1)）を作成し、[release.yml](../../../../.github/workflows/release.yml) のリリースアセットへ組み込む

---

## Step 6: ファイル拡張子 `.nar` 関連付け追加（SSP 優先）

- **目的**: OS 上で `.nar` ファイルを Nanai からも直接開けるようにしつつ、既に SSP 等を利用している環境の既定設定を尊重する。
- **主な作業**:
  - [x] Windows（`tauri.conf.json` / NSIS フック [hooks.nsh](../../../../src-tauri/windows/hooks.nsh)）および Android（`AndroidManifest.xml` の `intent-filter`）へ `.nar` 拡張子・MIME の受け口を追加する
  - [x] **SSP 優先の関連付け方針**: Windows で既に SSP や他ベースウェアが `.nar` の既定アプリとして関連付けられている場合は勝手に上書きせず（SSP を優先）、未関連付け時の登録または「プログラムから開く（Open With）」候補としての登録・インストーラー／設定での任意選択にとどめる
  - [x] 起動引数やシングルインスタンス通知・Android Intent 経由で渡された `.nar` ファイルパス／URI を既存のゴースト／バルーン取り込み処理へ接続する（Android 実機・NSIS 実機確認は Phase 4 QA で検証）

---

## Step 7: Phase 3（リンター対応）への引き継ぎ前チェック

- **目的**: 当面の機能追加が一段落した時点でコード品質と検証状態を揃える。
- **完了条件**:
  - [x] `cargo fmt --check` / `cargo check --tests` が警告・エラーなしで通過する（新規警告・エラーなし）
  - [x] `npm run typecheck` / `npx @biomejs/biome check` / `npm test` が通過する（194/194 ファイル・861/861 テスト通過）
  - [x] `npm run verify:spec` がリンク切れ・テーブル破損なしで通過する
  - [x] `npm run lint:rust`（`cargo-coupling` / `deslop-please`）の新規違反がないことを確認し、Phase 3（既存許容リストの削減）へ移行する
