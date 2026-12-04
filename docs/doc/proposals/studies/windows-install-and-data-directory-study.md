> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。本ドキュメントは NAM（Nanai Android Mascot）における Windows 版のインストール先およびデータ・ログ・アセット配置方針の検討および決定事項を記録するものです。

# Windows 版インストール先およびデータディレクトリ配置 検討書

> **ステータス**: 決定済み（本体・ユーザーデータ分離型を採用）  
> **対象スコープ**: Windows 版における実行ファイル・同梱リソース・ゴースト・バルーン・プラグイン・設定・ログの配置先整理、および NSIS / ポータブル版の配置・保護方針の確定。

関連ドキュメント:

- [installation.md](../../user/installation.md) - インストールガイド
- [encoding-and-vfs-spec.md](../../nam-spec/platform/encoding-and-vfs-spec/index.md) - 文字コード変換 & 仮想ファイルシステム（VFS）仕様
- [shiori-integration](../../nam-spec/shiori-script/shiori-integration/index.md) - SHIORI 組み込み統合技術仕様

---

## 1. 背景と課題（ファイル変更周りの不安定さ）

現在のコードベースおよび設定を確認すると、Windows 版の配置先とファイル書き込み先について以下の課題・懸念が存在する。

### 1.1 現行の実装・設定状況

1. **バンドル・インストール設定が未指定（Tauri デフォルト依存）**
   - [../../../src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) では `productName` が `nanai-android-mascot`、`identifier` が `com.nanai-android-mascot.mascot`、`bundle.targets` が `"all"` となっており、`bundle.windows`（NSIS / WiX）のインストール先指定は行われていない。
   - `bundle.resources` により `ghost/mock_nanai`、`balloon/nam`、`balloon/nam_vertical` がリソースディレクトリへ同梱される構成になっている。
2. **パス解決が多段フォールバックで分散している**
   - [../../../src-tauri/src/common/paths.rs](../../../../src-tauri/src/common/paths.rs) の `resolve_asset_path` および `resolve_ghost_directory` は、以下のルートを順に探索している。
     - カレントディレクトリ基準のプロジェクトルート（開発時向け）
     - `app_handle.path().resource_dir()`
     - `app_handle.path().app_data_dir()` および `app_data_dir()/files`
     - `userData/ghost` と `ghost` の混在探索
   - [../../../src-tauri/src/commands/ext.rs](../../../../src-tauri/src/commands/ext.rs)（`plugin` / `headline`）、[../../../src-tauri/src/ghost/scan/directory/scan.rs](../../../../src-tauri/src/ghost/scan/directory/scan.rs)（`userData/ghost`）、[../../../src-tauri/src/commands/calendar.rs](../../../../src-tauri/src/commands/calendar.rs)（`schedules.json`）、[../../../src-tauri/src/commands/shell/balloon/info.rs](../../../../src-tauri/src/commands/shell/balloon/info.rs) は、いずれも `app_data_dir()`（Windows では `%APPDATA%\com.nanai-android-mascot.mascot` 系）を基準に参照・保存している。
3. **実行ファイル基準・ログ出力先の未統一**
   - [../../../src-tauri/src/shiori/dynamic/host.rs](../../../../src-tauri/src/shiori/dynamic/host.rs) では `std::env::current_exe()` を参照している箇所がある。
   - [../../../src-tauri/src/tray/logging.rs](../../../../src-tauri/src/tray/logging.rs) の `log_tray` は現在 `std::println!` のみであり、ファイルログの出力先・ローテーション方針が未整備である。

### 1.2 「ファイル変更が怪しい」と感じられる具体的な要因

伺か互換ベースウェアは一般的なアプリと異なり、**アプリやコンテンツ自身によるファイル書き込み・差し替え・削除**が頻繁に発生する。

- **SHIORI / SAORI による動的ファイル書き込み**: YAYA（`yaya_variable.cfg` 等）、里々、華和梨などの DLL は、ゴーストディレクトリ配下の辞書・セーブデータ・ログに対して直接読み書きを行う。
- **ネットワーク更新・`.nar` インストール**: ゴースト・バルーン・プラグインの追加・更新・削除では、既存ファイルの上書きや削除が発生する。
- **UAC / Program Files 制約との衝突**: 仮に `C:\Program Files\...` 配下に配置された場合、通常ユーザー権限ではアプリ配下への書き込みが拒否されるか、Windows の VirtualStore へリダイレクトされ、ファイル変更が反映されない・消える・別パスに書かれるといった不整合が起きる。
- **探索ルートの重複によるシャドウイング**: `resource_dir()` と `app_data_dir()` と `app_data_dir()/files` と `userData/` が並存しているため、同名ゴーストや同名ファイルが存在した際に「どこが読まれ、どこに変更が保存されたのか」を把握しづらい。
- **SSP 運用とのギャップ**: SSP ユーザーは書き込み可能な単一のアプリフォルダを開き、その直下の `ghost/`・`balloon/`・`plugin/` を直接確認・編集・バックアップする運用に慣れている。`%APPDATA%\com.nanai-android-mascot.mascot` 配下への分散は発見性・運用性が低い。

---

## 2. 提案方針：`%LOCALAPPDATA%\Programs\NAM` への配置

SSP に倣い、Windows 版の標準配置先を **`%LOCALAPPDATA%\Programs\NAM`** とする案を検討する。

### 2.1 `%LOCALAPPDATA%\Programs\NAM` の特徴

| 項目             | 特徴・評価                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| 権限要件         | ユーザー領域のため UAC（管理者権限）不要でインストール・更新・ファイル変更が可能                                   |
| 書き込み耐性     | VirtualStore リダイレクトが発生せず、SHIORI セーブ・ネットワーク更新・ログ出力がそのまま書き込める                 |
| パス長・文字種   | パスが短くスペースを含まないため、古い SHIORI DLL / SAORI での長大パス・特殊文字トラブルを抑制できる               |
| ユーザー発見性   | エクスプローラーから追いやすく、VS Code や他ユーザーアプリと同じ Windows 標準の Per-User 配置（`Programs\`）に揃う |
| 既存環境との識別 | フォルダ名が `NAM` と簡潔で、`com.nanai-android-mascot.mascot` より直感的                                             |

---

## 3. 配置モデル比較（案 A / 案 B / 案 C）

`%LOCALAPPDATA%\Programs\NAM` を基準とした場合でも、「本体とユーザーデータの境界をどう引くか」により以下の 3 案が考えられる。

| 観点                           | 案 A: Tauri 標準分離型（現状維持）                                | 案 B: 完全 SSP 型（単一ディレクトリ同居）                                        | 案 C: `%LOCALAPPDATA%\Programs\NAM` 内サブディレクトリ分離型（推奨候補） |
| ------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| インストール先                 | `Program Files` または `AppData\Local\<productName>`              | `%LOCALAPPDATA%\Programs\NAM`                                                    | `%LOCALAPPDATA%\Programs\NAM`                                            |
| ゴースト・バルーン・プラグイン | `%APPDATA%\com.nanai-android-mascot.mascot` と `resource_dir` に分散 | `NAM\ghost\`・`NAM\balloon\`・`NAM\plugin\` に同居                               | `NAM\userData\ghost\`（または `NAM\ghost\`）へ統一                       |
| 設定・スケジュール・ログ       | `%APPDATA%\com.nanai-android-mascot.mascot`                          | `NAM\config\`・`NAM\logs\` に同居                                                | `NAM\config\`・`NAM\logs\`（または `NAM\userData\` 配下）に集約          |
| メリット                       | Tauri 標準 API のみで完結する                                     | SSP とほぼ同じ感覚でフォルダを直接管理・バックアップ・ポータブル運用できる       | SSP 的な見通しやすさと、本体ファイル／ユーザーデータの分離を両立できる   |
| デメリット / リスク            | 探索パスが複雑化し、ファイル変更の所在が分かりにくい              | アップデータ／アンインストーラが `NAM\` を丸ごと削除するとユーザーデータも消える | インストーラ／アップデータ側で保護対象フォルダを明示する必要がある       |

### 3.1 案 C で想定するディレクトリ構成イメージ

案 B の「`NAM` フォルダを開けばすべて揃う」体験を維持しつつ、本体更新・アンインストール時の事故を防ぐため、本体バイナリとユーザー書き込み領域の境界を明確にする構成案を示す。

```text
%LOCALAPPDATA%\Programs\NAM\
  ├── nanai-android-mascot.exe   # アプリ本体（更新時に差し替え）
  ├── resources\                 # 同梱初期リソース（読み取り専用扱い・更新時に差し替え）
  │   ├── ghost\mock_nanai\
  │   └── balloon\
  ├── ghost\                     # ユーザー導入ゴースト・SHIORI セーブ・ネットワーク更新先（保持対象）
  ├── balloon\                   # ユーザー導入バルーン（保持対象）
  ├── plugin\                    # ユーザー導入プラグイン（保持対象）
  ├── headline\                  # ヘッドライン（保持対象）
  ├── config\                    # schedules.json 等の設定ファイル（保持対象）
  └── logs\                      # アプリ・トレイ・SHIORI ログ（保持対象）
```

> **補足**: `ghost/` 等を直下に置くか `userData/ghost/` 配下にまとめるかは、SSP 互換の見通しやすさ（直下配置）とアンインストーラ保護の実装容易性（`userData/` 1 フォルダのみ除外）のトレードオフとなる。

---

## 4. 技術的論点と対策が必要なポイント

### 4.1 インストーラ・アップデータによるユーザーデータ消失の防止（最重要）

`%LOCALAPPDATA%\Programs\NAM` 配下にユーザー導入ゴーストやセーブデータを置く場合、以下を必ず設計する必要がある。

1. **NSIS / WiX のアンインストール挙動**:
   - デフォルトのアンインストーラがインストールディレクトリ全体を削除する設定になっていると、アンインストールや再インストール時にユーザーのゴースト・セーブデータが失われる。
   - **対策**: アンインストール時は本体ファイル・`resources\` のみを削除し、ユーザーデータ（`ghost\`・`balloon\`・`plugin\`・`config\`・`logs\` 等）は残す（または確認ダイアログで削除可否を選択させる）。
2. **Tauri Updater / 上書き更新時の保護**:
   - 自動更新・手動上書きインストールの際、既存の `ghost\` や `config\` を上書き・初期化しないこと。

### 4.2 同梱アセット（`mock_nanai` 等）の更新とユーザー変更の競合回避

- `resources\` に同梱されている `mock_nanai` 等をユーザーが改造・更新するケース、あるいはアプリ更新で同梱版が更新されるケースを切り分ける必要がある。
- 案:
  - 同梱ゴーストは `resources\ghost\` から読み込む、または初回起動時のみ `ghost\` へ展開し、以降はユーザー側を優先する。
  - ただし SHIORI が書き込みを行う場合は読み取り専用では動作しないため、**初回展開（または書き込み可能コピー）** とし、アプリ更新時にユーザー変更済みのフォルダを無断上書きしないルールが必要。

### 4.3 `paths.rs` の探索ルート整理と単純化

現行の [../../../src-tauri/src/common/paths.rs](../../../../src-tauri/src/common/paths.rs) にある `app_data_dir()` と `app_data_dir()/files` と `userData/*` の多段フォールバックを整理し、論理ルートを一本化する。

- **開発時（`cargo tauri dev`）**: ワークスペースルート（`assets/` または開発用データディレクトリ）
- **Windows 本番時**: 実行ファイル基準の `%LOCALAPPDATA%\Programs\NAM`（環境変数または設定によるポータブル／カスタムルート上書きも許容）
- **Android 本番時**: OS 制約によりアプリ固有ストレージ（`app_data_dir()`）＋ SAF 連携（[encoding-and-vfs-spec.md](../../nam-spec/platform/encoding-and-vfs-spec/index.md) 準拠）

### 4.4 ログ・診断出力の統合

- [../../../src-tauri/src/tray/logging.rs](../../../../src-tauri/src/tray/logging.rs) の `println!` 出力を含め、Windows 版では `NAM\logs\` 配下へ日次または世代ローテーション付きで書き出すことで、「何が書き換わったか / どこで失敗したか」を後から追跡できるようにする。

### 4.5 将来の MSIX 化を見据えた分離設計（重要）

将来的に Windows の配布形式を **MSIX** へ移行する場合、インストール先（`WindowsApps` 配下）は **完全に読み取り専用** となり、実行ディレクトリ直下への直接書き込みはできなくなる（`LocalCache` への仮想化またはアクセス拒否となる）。

そのため、当面 `%LOCALAPPDATA%\Programs\NAM` を採用する場合でも、コード上の設計は以下の境界を維持しておくことが望ましい。

- **本体・同梱リソースルート（読み取り専用前提）**: `InstallRoot` / `ResourceRoot`
- **ユーザー書き込みルート（SHIORI セーブ・`.nar` 展開・ネットワーク更新・設定・ログ）**: `UserDataRoot`

この 2 つをコード上で明確に分離（例: 案 C の構造）しておけば、当面は `NAM\` 配下で SSP 的な一括管理を実現しつつ、将来の MSIX 移行時には `UserDataRoot` の既定先（またはユーザー指定フォルダ）を切り替えるだけで破綻なく移行できる。また、MSIX 環境ではユーザーがフォルダを探しづらくなるため、トレイやメニューからの「データフォルダを開く」導線の用意も併せて検討対象とする。

### 4.6 マルチドライブ対応（本体・データの別ドライブ配置）

Windows 環境ではシステムドライブ（`C:`）の容量節約や SSD/HDD の使い分けのため、アプリ本体や大容量になりやすいゴースト・バルーン群を `D:` や `E:` などの別ドライブに配置したいニーズがある。

1. **アプリ本体の別ドライブ配置**
   - **NSIS インストーラ**: インストール先ディレクトリの選択を許可し、`D:\Programs\NAM` 等へ配置できるようにする（`tauri-plugin-updater` もインストール先に対してインプレース更新を行う）。
   - **ポータブル ZIP 版**: 任意ドライブへ展開してそのまま運用できるよう、実行ファイルと同階層にデータ領域を置くポータブル判定（または起動時設定）を検討する。
2. **`UserDataRoot` の別ドライブ分離（カスタムデータフォルダ）**
   - 本体が `C:`（または Microsoft Store 等のシステム管理領域）に配置されている場合でも、設定（ブートストラップ設定ファイルや環境変数）で `UserDataRoot` を `D:\NanaiData\` 等へ変更できるようにする。
   - **設定画面（フォルダタブ）との連携**: SSP の「フォルダ」設定と同様に、追加のゴースト・バルーン探索パスや既定の保存先ドライブを指定・変更できる導線を用意する。
3. **ドライブ跨ぎ実装上の注意点**
   - **クロスドライブ移動（`EXDEV` 回避）**: `.nar` 解凍やネットワーク更新時、OS 一時フォルダ（`%TEMP%`）から別ドライブ（`D:\...`）へ `std::fs::rename` すると失敗するため、展開先と同一ドライブ上に一時作業フォルダを作るか、`copy + remove` フォールバックを必ず実装する。
   - **Verbatim プレフィックス除去**: `std::fs::canonicalize` 等で付与される `\\?\D:\...` は古い SHIORI / SAORI DLL が解釈できないため、`clean_verbatim_path` による正規化を徹底する。
   - **ポータブル環境でのドライブ文字変動**: リムーバブルメディア等でドライブ文字が変わり得る運用では、履歴・設定に絶対パスをハードコードせず、`UserDataRoot` 基準の相対識別子（ゴーストディレクトリ名等）で保持する。

### 4.7 ドライブ・ストレージ間の移動方針（Windows / Android）

1. **Windows（OS 操作での移動対応）**
   - **目標**: Windows「設定 → アプリ → 移動」（MSIX パッケージ時）や、エクスプローラーでのフォルダ移動（ポータブル運用・`UserDataRoot` 移動）など、OS 側の操作でインストール先やデータ位置が変更されても正常動作する構成とする。
   - **設計要件**:
     - 設定・履歴・キャッシュ等にインストール先や `UserDataRoot` の絶対パスを永続化せず、起動時の `current_exe()`・OS 標準 API・`UserDataRoot` 基準の相対識別子（ゴーストディレクトリ名等）で毎回動的に解決する。
     - `shiori-host32.exe` や `resources/` の参照も実行ファイル基準で動的解決する。
     - なお、Win32 インストーラー（NSIS / MSI）形式では OS 仕様上 Windows 設定画面の「移動」ボタンが非活性となるため、OS 設定画面からのアプリ移動を直接使う場合は MSIX 化を前提とする（ポータブル版／データフォルダのエクスプローラー移動は上記設計により即時対応可能）。
2. **Android（SD カードへのインストール対応）**
   - **マニフェスト設定**: [AndroidManifest.xml](../../../../src-tauri/gen/android/app/src/main/AndroidManifest.xml) に `android:installLocation="auto"` を設定し、端末・OS（Adoptable Storage や外部移動対応端末）が許容する場合に SD カードへのインストールおよびアプリ移動を可能にする。
   - **設計・運用上の留意点**:
     - パス解決に `/data/data/...` や `/sdcard/...` をハードコードせず、毎回 OS が返す `app_data_dir()`（`filesDir` 等）を参照して移動後のマウント先へ追従する。
     - Android 11 以降の Scoped Storage や OEM 制限により一部端末では SD カード移動が制限される場合があること、また外部メディア抜去時は動作停止する点に留意し、大容量ゴーストの退避・バックアップには引き続き SAF（Storage Access Framework）も併用する。

### 4.8 PowerShell インストーラー（`install.ps1`）対応案

GitHub Releases からの直接導入をコマンド 1 行で自動化できるよう、PowerShell インストールスクリプト（`install.ps1`）の提供を検討する（未実装）。

1. **想定コマンド・パラメータ設計**
   - 基本実行: `irm https://github.com/nanaisisi/nanai-android-mascot/releases/latest/download/install.ps1 | iex`（またはダウンロード後に `& .\install.ps1 -InstallDir D:\NAM -DataDir D:\NanaiData` のように引数指定）。
   - 主なオプション案:
     - `-InstallDir <Path>`: 展開・インストール先（別ドライブ指定に対応）。
     - `-DataDir <Path>`: `UserDataRoot`（`data_root.txt`）の初期設定先。
     - `-Portable`: ポータブル ZIP（`*-windows-x86_64-portable.zip`）を展開し、同階層に `.portable` / `userData\` を構成して配置。
     - `-Version <Tag>`: 指定バージョンの導入（未指定時は最新リリース）。
2. **セキュリティ・検証・更新保護**
   - `release.yml` が生成する `SHA256SUMS.txt` を同時取得し、`Get-FileHash` で SHA256 ハッシュを照合してから展開・実行する。
   - `-InstallDir` に既存環境がある場合は、ユーザーデータ（`ghost\`・`balloon\`・`userData\`・`config\`）を上書き・削除しないよう本体ファイルのみ差し替える。
   - 実行ポリシー（ExecutionPolicy）に引っかからないよう、`RemoteSigned` 環境でも実行可能な配布導線（リリースページでのワンライナー案内とダウンロード実行の両記）を用意する。

---

## 5. 決定事項（確定方針）

本検討書における検討事項は、以下の通り決定・反映済みとする。

1. **Windows インストーラ方式と既定インストール先**:
   - NSIS 通常版は `tauri.conf.json`（`bundle.windows.nsis.installMode: "currentUser"`）により UAC 不要の Per-User インストールとする。
   - Tauri v2 の `tauri.conf.json` には `$INSTDIR` を `Programs\nam` へ直接変更する設定項目がなく、カスタム `.nsi` テンプレートの全面フォークはアップグレード保守コストが高いため、NSIS 既定先は Tauri 標準（`%LOCALAPPDATA%\nam`）を維持する。
   - ポータブル ZIP / `install.ps1` の既定展開先は `%LOCALAPPDATA%\Programs\nam` とする。
2. **本体とユーザーデータの分離方針**:
   - 将来の MSIX 移行やデータ保護を容易にするため、**本体（`InstallRoot` / `ResourceRoot`、読み取り専用扱い）と `UserDataRoot`（書き込み可能）を分離**する構成を採用する。
   - 通常版の既定 `UserDataRoot` は `%APPDATA%\com.nanai-android-mascot.mascot` とし、`data_root.txt`（設定画面「フォルダ」タブ）または環境変数 `NANAI_DATA_DIR` により別ドライブ等へ変更可能とする。
   - ポータブル運用時は実行ファイル同階層の `.portable` / `userData/` 検出（`detect_portable_root`）により同階層へ配置する。
3. **既存 `%APPDATA%\com.nanai-android-mascot.mascot` からの移行方針**:
   - 通常版の既定 `UserDataRoot` を維持するため、既存環境からの自動マイグレーションは不要（必要時は設定画面から任意パスへ移動可能）。
4. **アンインストーラ保護ルール**:
   - 通常版は本体と `UserDataRoot` が分離されているため、NSIS アンインストール時にユーザーデータが消失せず、`hooks.nsh` への特別なディレクトリ保護ルール追加は不要（`.nar` 関連付けと `App Paths` のみ後始末する）。
5. **ルート抽象化・マルチドライブ・`install.ps1`**:
   - `paths.rs` の `resolve_user_data_root` / `collect_user_data_roots` / `move_path_cross_drive` / `clean_verbatim_path`、設定画面「フォルダ」タブ、および `install.ps1`（`SHA256SUMS.txt` 検証対応）にて実装済み。
