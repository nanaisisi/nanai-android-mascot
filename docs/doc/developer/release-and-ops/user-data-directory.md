# 保存ディレクトリ仕様 (`UserDataRoot`)

本ドキュメントでは、Nanai Android Mascot におけるユーザーデータ保存ディレクトリ（`UserDataRoot`）の解決優先順位、Scoop / ポータブル版の永続化仕様、任意パスへの変更・移行手順、および SSP 互換のフォルダ探索仕様を定義します。

## 1. 解決の優先順位 (`resolve_user_data_root`)

起動時および各種読み書き処理では、[paths.rs](../../../../src-tauri/src/common/paths.rs) の `resolve_user_data_root` により、次の優先順位で保存ディレクトリを決定します。

| 優先順 | 決定元                                 | 対象パス                                                                                   | 備考                                                                      |
| :----- | :------------------------------------- | :----------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| 1      | 環境変数 `NAM_DATA_DIR`                | 環境変数で指定された任意パス                                                               | `~` / `%VAR%` / 引用符除去を適用して解決                                  |
| 2      | カスタム設定 (`data_root.txt`)         | 実行ファイル横 `data_root.txt` 優先、無ければ `app_data_dir()/data_root.txt`               | 設定画面「フォルダ」タブからの変更先                                      |
| 3      | ポータブル / Scoop 検出                | `<exe_dir>/userData`                                                                       | `userData/`、`.portable`、`install.json`+`manifest.json`、Scoop パス検出時 |
| 4      | デフォルト (`resolve_default_user_data_root`) | Windows 新規は `%LOCALAPPDATA%\nanai-android-mascot`、既存データあり時は `app_data_dir()` | Android は `app_data_dir()` を使用                                        |

- 関連実装: [paths.rs](../../../../src-tauri/src/common/paths.rs)、[config.rs](../../../../src-tauri/src/commands/config.rs)

## 2. Scoop 版・ポータブル版の永続化仕様

Scoop マニフェストでは `"pre_install"` により `.portable` を作成し、`"persist": "userData"` により `<exe_dir>/userData` を `scoop/persist/nanai-android-mascot/userData` へ永続化します。

- **Scoop 環境の判定 (`is_scoop_managed_install`)**:
  - 実行パスに `/scoop/apps/` を含む場合
  - 環境変数 `SCOOP` または `SCOOP_GLOBAL` 配下の `apps/` にある場合
  - 実行ファイルと同階層に `install.json` と `manifest.json` が両方存在する場合
- **初期保存ディレクトリ**:
  - Scoop 版およびポータブル版では `resolve_default_user_data_root` が `<exe_dir>/userData` を返します。
  - これにより、`ghost/`・`balloon/`・`profiles/` 等がバージョン固有フォルダ直下ではなく永続化領域 `userData/` へ保存され、`scoop update` や `scoop cleanup` でデータが失われません。
- **任意パスへの上書き**:
  - Scoop / ポータブル環境でも設定画面から任意の別フォルダへ変更でき、`data_root.txt` を削除（「標準に戻す」）すると `<exe_dir>/userData` へ戻ります。

## 3. 任意パス指定とデータ移行

設定画面の「フォルダ」タブ（[settings-templates.ts](../../../../ui/ts/ui/templates/settings-templates.ts)、[modal-settings-handlers.ts](../../../../ui/ts/ui/modal/modal-settings-handlers.ts)）から `set_user_data_root` コマンドを呼び出して変更します。

- **入力パスの正規化 (`parse_user_supplied_path`)**:
  - 前後の空白およびエクスプローラー「パスのコピー」等で付く引用符（`"..."` / `'...'`）を自動除去します。
  - `%USERPROFILE%` 等 `%VAR%` 形式の環境変数および先頭 `~` を展開します。
  - 相対パスや既存ファイルを指定した場合はエラーを返します。
- **既存データの移行 (`migrate_existing` / `migrate_user_data_from`)**:
  - 「別フォルダから移行...」ボタンにより、保存先変更とは独立して旧フォルダや別フォルダのデータを現在の `UserDataRoot` へ後から取り込めます（DLsite Nest 式）。
  - `ghost`、`balloon`、`plugin`、`headline`、`userData`、`schedules.json`、`config.local.toml`、`profiles`、`active_profile.txt` を移行先へ移動します（別ドライブ間の移動にも対応）。
  - 移行元と移行先が親子関係にある場合は事故防止のためエラーで中断します。
  - 移行途中でエラーが発生した場合は、移動済み項目を元の場所へ自動ロールバックし、`data_root.txt` も元の値へ戻します。
- **エクスプローラー連携 (`open_user_data_root`)**:
  - 「エクスプローラーで開く」ボタンから現在の `UserDataRoot` を OS のファイラーで直接開けます（未作成の場合は自動作成）。

## 4. ディレクトリ構造とサブフォルダ探索

```text
<UserDataRoot>/
├── ghost/                 # ゴースト（サブフォルダ階層探索に対応）
│   ├── <ゴースト名>/
│   └── <カテゴリ>/<ゴースト名>/
├── balloon/               # バルーン
├── plugin/                # プラグイン
├── headline/              # ヘッドライン
├── profiles/              # スロット別プロファイル (profile.toml / setting/*.txt)
├── active_profile.txt     # 有効スロット名
├── config.local.toml      # ローカル上書き設定
└── schedules.json         # スケジュールデータ
```

- **サブフォルダ階層探索**: `ghost/`（[scan.rs](../../../../src-tauri/src/ghost/scan/directory/scan.rs) / [paths.rs](../../../../src-tauri/src/common/paths.rs)）・`balloon/`（[info.rs](../../../../src-tauri/src/commands/shell/balloon/info.rs)）・`plugin/` / `headline/`（[ext.rs](../../../../src-tauri/src/commands/ext.rs)）・`calendar/skin` / `calendar/plugin`（[calendar.rs](../../../../src-tauri/src/commands/calendar.rs)）のすべてで、`collect_subdir_candidates` によりカテゴリフォルダ配下を最大 2 階層まで再帰探索します。
- **複数外部フォルダの同時読み込み (`extra_data_roots.txt`)**: 設定画面「フォルダ」タブの「追加読み込みフォルダ」から任意の複数パス（`D:\SSP` や `E:\MyGhosts` 等）を登録でき、`collect_user_data_roots` を通じてゴースト・バルーン・プラグイン・ヘッドライン・カレンダースキン／プラグインを同時にスキャンします。
- **標準アセットの初回シード展開 (`.defaults_seeded`)**: 起動時（[setup/mod.rs](../../../../src-tauri/src/setup/mod.rs)）に `ensure_default_assets_seeded` を実行し、`UserDataRoot` に `.defaults_seeded` が無い初回のみ `resource_dir` 内の標準ゴースト（`mock_nanai`）・標準バルーン（`nam` / `nam_vertical`）・標準カレンダースキン（`default`）を `UserDataRoot` へコピー展開します。これによりユーザー側での編集・削除・更新が可能になり、削除後の意図しない復活や本体更新による上書きを防ぎます。
- **標準同梱ゴーストの外部管理 (`assets/ghost/bundled-ghosts.json`)**: 標準ゴースト `mock_nanai` のソース一式は本体リポジトリで直接保持せず、外部ユーザーゴーストリポジトリ（[nanaisisi/nanai-ghost](https://github.com/nanaisisi/nanai-ghost)）に分離管理しています。ローカル開発・テスト・CI・リリースビルドでは `npm run fetch:bundled-ghost`（[fetch-bundled-ghost.mjs](../../../../scripts/fetch-bundled-ghost.mjs)）によりマニフェストでピン留めされたリビジョンおよび Windows 向け `satori.dll`（SHA-256 検証付き、`satori_license.txt` 同梱必須）を `assets/ghost/mock_nanai/` へ取得してからバンドルします（Android ビルド時は `--skip-shiori` で Windows DLL を除外、オフライン開発時は `--local-repo` / `NAM_GHOST_REPO_DIR` でローカルチェックアウトから取得可能）。

## 5. OS 公式ガイドラインと既定パスの根拠

通常版の既定保存先として `Documents` や `%APPDATA%` (Roaming) ではなく **`app_local_data_dir()`（Windows では `%LOCALAPPDATA%`）** を優先しているのは、各 OS の公式ストレージ設計指針に基づいています。

| OS      | 既定保存先 (`app_local_data_dir` / 相当)               | 公式ガイドライン上の位置づけ                                                                                   |
| :------ | :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\nanai-android-mascot`                            | `FOLDERID_LocalAppData` はマシン固有のアプリデータ・大容量アセット・頻繁な書込向け。`Documents` はユーザー文書専用 |
| macOS   | `~/Library/Application Support/com.nanai-android-mascot.mascot`  | アプリ管理データは `Application Support` 配下へ配置し、`~/Documents` はユーザー作成ファイル専用とする          |
| Linux   | `$XDG_DATA_HOME/nanai-android-mascot`                            | XDG Base Directory 仕様におけるアプリ固有永続データの標準配置先（既定 `~/.local/share`）                       |
| Android | アプリ固有ストレージ (`app_data_dir()`)                | スコープドストレージ規約に基づくアプリ専用領域                                                                 |

- [Microsoft Learn - KNOWNFOLDERID (`FOLDERID_LocalAppData` / `FOLDERID_RoamingAppData` / `FOLDERID_Documents`)](https://learn.microsoft.com/en-us/windows/win32/shell/knownfolderid)
- [Microsoft Learn - Store and retrieve settings and other app data](https://learn.microsoft.com/en-us/windows/apps/design/app-settings/store-and-retrieve-app-data)
- [Apple Developer - File System Programming Guide](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html)
- [freedesktop.org - XDG Base Directory Specification](https://specifications.freedesktop.org/basedir-spec/latest/)

## 関連ドキュメント

- [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md)
- [toml-configuration.md](./toml-configuration.md)
- [installation.md](../../user/installation.md)
