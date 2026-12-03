# アプリ本体自動アップデーター (App Updater)

本文書では、Nanai Android Mascot デスクトップ版におけるアプリ本体の自動アップデート機能（`tauri-plugin-updater`）の構成、UI 導線、署名・配信手順、および運用上の注意点を整理します。リリース全体のビルド・公開フローは [packaging-and-release.md](./packaging-and-release.md) を参照してください。

---

## 1. 関連ファイル一覧

| 領域                 | ファイル                                                                      | 主な役割                                                                     |
| :------------------- | :---------------------------------------------------------------------------- | :--------------------------------------------------------------------------- |
| Tauri 設定           | [tauri.conf.json](../../../../src-tauri/tauri.conf.json)                      | `bundle.createUpdaterArtifacts`、`plugins.updater.endpoints` / `pubkey` 設定 |
| 権限設定             | [default.json](../../../../src-tauri/capabilities/default.json)               | `updater:default` 権限の付与                                                 |
| Rust プラグイン登録  | [lib.rs](../../../../src-tauri/src/lib.rs)                                    | `#[cfg(desktop)]` での `tauri_plugin_updater` 初期化                         |
| Rust コマンド        | [app_updater.rs](../../../../src-tauri/src/commands/update/app_updater.rs)    | `check_app_update` / `download_and_install_app_update` / `restart_app`       |
| コマンド登録         | [invoke/mod.rs](../../../../src-tauri/src/invoke/mod.rs)                      | Tauri Invoke ハンドラーへのコマンド登録                                      |
| フロントエンド制御   | [updater.ts](../../../../ui/ts/core/app/updater.ts)                           | 更新確認・進捗イベント受信・確認/進捗/再起動ダイアログ描画                   |
| 起動時自動チェック   | [lifecycle.ts](../../../../ui/ts/core/app/lifecycle.ts)                       | 起動完了後の非同期自動チェック（`autoUpdateCheck` 設定に連動）               |
| 設定画面 UI          | [settings-templates.ts](../../../../ui/ts/ui/templates/settings-templates.ts) | 一般タブの「今すぐNAMの更新を確認...」ボタンと自動チェック設定               |
| 設定ハンドラー       | [modal-settings-handlers.ts](../../../../ui/ts/ui/modal-settings-handlers.ts) | 設定画面からの手動更新確認トリガー                                           |
| メニュー / パレット  | [submenu-renderer.ts](../../../../ui/ts/ui/submenu-renderer.ts)               | 設定サブメニュー「NAM本体の更新確認...」およびコマンドパレット導線           |
| リリースワークフロー | [release.yml](../../../../.github/workflows/release.yml)                      | 署名鍵注入、`.sig` 生成、`latest.json` 自動生成と GitHub Release 添付        |

---

## 2. アーキテクチャと処理フロー

### 2.1 更新確認・適用の流れ

1. **更新チェック (`check_app_update`)**
   - デスクトップ環境では `tauri_plugin_updater::UpdaterExt` を通じて `plugins.updater.endpoints`（GitHub Releases の `latest.json`）を取得し、現在の `tauri.conf.json` のバージョンと比較します。
   - Android 環境（`#[cfg(target_os = "android")]`）では `available: false` を返す安全なスタブとして動作します。
2. **確認ダイアログ表示**
   - 新バージョンが見つかった場合、現在バージョン・新バージョン・公開日時・リリースノート（`body`）をモーダル表示し、「ダウンロードして更新」または「後で」を選択できます。
   - 起動時の自動チェック（`silent: true`）では、更新がない場合や通信エラー時はダイアログを出さずログのみ出力します。
3. **ダウンロードと適用 (`download_and_install_app_update`)**
   - バックエンドから `app-updater-progress` イベント（`stage`: `started` / `downloading` / `installing` / `finished`、`downloaded`、`content_length`）を発行し、フロントエンドのプログレスバーと受信サイズ表示を更新します。
   - 署名の検証に成功するとインストーラーが適用され、完了後に「今すぐ再起動（`restart_app`）」または「後で再起動」を選択できます。

### 2.2 ユーザー操作導線

| 導線               | トリガー                                    | 挙動                                                                   |
| :----------------- | :------------------------------------------ | :--------------------------------------------------------------------- |
| 起動時自動チェック | アプリ初期化完了の 3 秒後                   | `settings.autoUpdateCheck !== false` かつ Tauri 環境時にサイレント実行 |
| 設定画面           | 一般タブ「今すぐNAMの更新を確認...」ボタン  | 更新有無・エラーを含めてモーダル表示                                   |
| 設定サブメニュー   | 「設定(O)」→「NAM本体の更新確認...」        | 更新有無・エラーを含めてモーダル表示                                   |
| コマンドパレット   | 「NAM本体の更新確認」（`check-app-update`） | 更新有無・エラーを含めてモーダル表示                                   |

---

## 3. 電子署名と配信設定

Tauri v2 のアップデーターは、更新ファイルの改ざんやなりすましを防ぐため、Minisign 形式の電子署名検証を必須としています（Windows のコード署名証明書とは別物です）。

### 3.1 鍵ペアの生成

- ローカル環境で以下を実行し、秘密鍵と公開鍵を生成します。

```powershell
cargo tauri signer generate -w "$env:USERPROFILE\.tauri\nanai.key"
```

（`npm` 版の `@tauri-apps/cli` ではなく `cargo-tauri` を使用しているため、`npx tauri` ではなく `cargo tauri` を実行してください）

### 3.2 GitHub Secrets / Variables の設定

| 種別                                | 名前                                 | 設定内容                                                                                                                                  |
| :---------------------------------- | :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| Repository Secret                   | `TAURI_SIGNING_PRIVATE_KEY`          | 生成した秘密鍵ファイルの内容（公開・コミット厳禁）                                                                                        |
| Repository Secret                   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 秘密鍵にパスワードを設定した場合のみ登録                                                                                                  |
| Repository Variable (または Secret) | `TAURI_UPDATER_PUBKEY`               | 生成時に出力された公開鍵文字列（[tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `plugins.updater.pubkey` に直接記載しても可） |

### 3.3 CI (`release.yml`) での動作

- `TAURI_UPDATER_PUBKEY` が設定されている場合、ビルド前に `tauri.conf.json` の `plugins.updater.pubkey` へ自動注入します。
- `TAURI_SIGNING_PRIVATE_KEY` が設定されている場合、`cargo tauri build --ci` が署名付きバンドルと `.sig` ファイルを生成し、`release` ジョブが `windows-x86_64` 用の `latest.json` を自動生成して GitHub Release に添付します。
- `TAURI_SIGNING_PRIVATE_KEY` が未設定の場合（Fork 環境など）は、ビルド失敗を防ぐため `createUpdaterArtifacts` を一時的に `false` にして通常ビルドのみ実行します。

---

## 4. リリース公開時の注意点

- **リポジトリの公開範囲**: アプリは認証なしで `https://github.com/nanaisisi/nanai-android-mascot/releases/latest/download/latest.json` へアクセスします。Private リポジトリでは 404 となるため、自動アップデート配信を行う場合はリポジトリを Public にする必要があります。
- **Draft の解除**: タグ push 直後のリリースは既定で Draft（下書き）として作成されます。GitHub の Releases 画面で **Publish release** を実行するまでは `/releases/latest/` から参照されません。
- **Pre-release タグの扱い**: タグ名に `-` を含む場合（例: `v0.2.0-rc.1`）は自動で Pre-release となり、GitHub の `/releases/latest/` の対象外となります。

---

## 5. 配布形態別の更新・署名方針

アプリストア系と実行ファイル直接配布系の比較、プラットフォーム別の採用方針、および Android 直接配布時の将来方針については [distribution-strategy.md](./distribution-strategy.md) を参照してください。

- 本リポジトリでは `tauri-plugin-updater` を `#[cfg(desktop)]` 限定としているため、Android 版（Google Play 向け AAB および直接配布向け APK）には自己更新機能が組み込まれず、ストア規約との競合は発生しません。

---

## 6. アップデート機構の分類と本プロジェクトの位置づけ

アップデートの仕組みは **「更新の主体（誰が差し替えるか）」** と **「差分データの生成・適用方式（作成者の関与度）」** の 2 軸で整理できます。

| 分類（主体 × 方式）                     | 仕組み・作成者の関与                                                                                              | 代表例                                                   | ストア規約・ローカル改変への耐性                                                 |
| :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------- | :------------------------------------------------------------------------------- |
| セルフアップデート × 全体配布           | アプリ自身が最新版インストーラー全体を取得・署名検証し、再実行して差し替える（作成者は最新版のみ公開）            | 本アプリの `tauri-plugin-updater`（NSIS `passive` 実行） | ストア不可。ローカル改変に左右されず確実に適用できる                             |
| セルフアップデート × 作成者差分生成     | 作成者側が旧版とのバイナリ差分（`bsdiff` 等）を事前生成・公開し、アプリがパッチ適用する                           | 一部デスクトップアプリの自前差分更新                     | ストア不可。**ローカルで内部ファイルが改変されているとパッチ適用が失敗しやすい** |
| 外部／ストア × プラットフォーム自動差分 | 作成者は最新版全体（Depot / AAB）を上げるだけで、プラットフォーム側が差分・チャンク計算と更新を管理する           | Steam（SteamPipe）/ Google Play / Microsoft Store        | ストア標準。本体領域を読み取り専用として扱う前提                                 |
| 外部再インストール × 全体配布           | 外部パッケージ管理やユーザーが最新版インストーラー／ZIP を再導入する                                              | `winget` / `scoop` / F-Droid / GitHub Releases 手動更新  | ストア適合。`UserDataRoot` を分離しておけば安全                                  |
| 本体・コンテンツ分離 × ファイル単位差分 | 本体は上記いずれかで更新し、コンテンツのみ作成者が用意したハッシュ一覧（`updates2.dau` 等）でファイル単位更新する | スマホゲームのアセット DL / 「伺か」のネットワーク更新   | ストア適合。ファイル単位で上書き・保護を制御できる                               |

### 6.1 内部ファイル改変（アセット運用）を踏まえた方針

伺か互換ベースウェアは一般的なアプリと異なり、SHIORI によるセーブデータ書き換えやユーザーによるゴースト・シェルの直接改変など、**内部ファイルがアセット的に改変されやすい** 特性を持ちます。

- **アプリ本体（`exe` + `resources/`）**: バイナリ差分パッチは対象ファイルの事前改変に弱いため、Tauri Updater による全体バンドルの再適用（または外部／ストアによる上書き再導入）を採用し、ローカル改変に依存しない確実な更新を優先する。
- **コンテンツ領域（`UserDataRoot` 配下）**: ユーザーや SHIORI による改変・書き込みが起きる領域は本体更新の対象外として保護し、コンテンツ個別の更新にはファイル単位のハッシュ比較（`updates2.dau` / `updates.txt`）を用いる。

---

## 7. 今後の拡張案：CLI エイリアスとセルフアップデートコマンド

GUI メニューだけでなくコマンドラインや自動化スクリプトからも更新を実行できるよう、以下の拡張を検討対象とする（未実装）。

1. **CLI サブコマンド / フラグ（例: `nanai update` / `nanai --check-update`）**
   - 起動引数で更新確認・適用をトリガーし、通常のデスクトップインストーラー環境では `tauri-plugin-updater` 経由で更新を実行する。
   - Scoop 管理下（実行パスが `scoop\apps\` 配下等）を検出した場合は、`scoop update nanai-android-mascot` へ委譲する（または最新版の案内のみ行う）ことでパッケージマネージャーとの競合を防ぐ。
2. **CLI エイリアス連携（Scoop `"bin"` / シェルエイリアス）**
   - Scoop マニフェストの `"bin"` 定義で短いコマンド名（例: `nanai`）のエイリアスを設定し、導入直後からターミナル上で `nanai` や `nanai update` を実行できるようにする。
