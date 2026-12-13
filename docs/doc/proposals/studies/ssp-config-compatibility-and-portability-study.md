> **AI 関与について**: このドキュメントは Antigravity の支援により作成・更新されました。本ドキュメントは NAM（Nanai Android Mascot）における設定管理の SSP 互換性・相互移植性・UKADOC / SSP 仕様との対応方針および実装結果をまとめた記録です。

# SSP 設定互換性・相互移植性 検討書

> **ステータス**: 実装完了（`localStorage` 直接参照の撤廃・Rust バックエンド単一保持、`profiles/<slot>/setting/{general,ghost,ssp}.txt` 直接読み書き、thilmera 式スロット、ZIP / SSP 転送互換ツールすべて実装済み。実機 QA・クラウド API 直接連携・`.ssg` 互換は将来課題）  
> **対象スコープ**: `config.initial.toml` / `config.local.toml` / `localStorage` / `schedules.json` / `data_root.txt` 等を含む設定・永続化データ全般の、SSP 互換性およびプラットフォーム間・環境間の相互移植性向上。

関連ドキュメント:

- [toml-configuration.md](../../developer/release-and-ops/toml-configuration.md) - TOML 設定ファイル仕様（方針概要）
- [windows-install-and-data-directory-study.md](./windows-install-and-data-directory-study.md) - Windows 版インストール先およびデータディレクトリ配置 検討書
- [本体設定（configuration）体系.md](../../ssp-spec/implicit-specs/ssp-compatibility-reference/本体設定（configuration）体系.md) - SSP 本体設定ダイアログ体系（内部リファレンス）
- [SSP 設定メニュー (ukadoc-ssp)](../../../ukadoc-ssp/config/index.md) / [フォルダ設定](../../../ukadoc-ssp/config/folder.md) / [セーブデータ共有](../../../ukadoc-ssp/config/saveshare.md) / [ゴーストごとの設定](../../../ukadoc-ssp/config/eachghost.md) - UKADOC / SSP 公式仕様リファレンス

---

## 1. 基本方針

- **伺か（ukagaka）標準フォーマットの遵守**: ゴースト・シェル・バルーン・プラグイン側の定義ファイル（`descript.txt`・`surfaces.txt`・`install.txt`・`updates2.dau`・SHIORI 辞書等）は UKADOC / SSP 準拠の標準形式をそのまま使用し、独自形式へ置き換えない。
- **「自己設定ファイル形式」と「SSP 向け変換ツール」の切り分け**:
  - **NAM 自己設定ファイル形式**: アプリ自身の内部設定・状態保存は、構造化・型安全・バージョン間移行がしやすい形式（`config.local.toml` 等）へ `localStorage` を統合し、NAM 自身の環境間移植（Windows ↔ Android / 別 PC）を完結させる。
  - **SSP 向けインポーター／エクスポーター（転送互換性）**: `SSP.exe` 本体の内部設定ファイル（`ssp.txt` 等）をそのまま代替・同一視するのではなく、共通設定項目をテキスト形式で持ち運ぶ **転送互換性向上のための変換レイヤー** として切り出して提供する。

---

## 2. 現行設定・永続化データの棚卸し

### 2.1 ファイルベース永続化（バックエンド管理）

| ファイル                                    | 形式     | 管理箇所                                                         | 役割                                                                                          |
| :------------------------------------------ | :------- | :--------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| `config.initial.toml` / `config.local.toml` | TOML     | [config.rs](../../../../src-tauri/src/commands/config.rs)        | ベースウェア基本定数・SHIORI 優先順・`[state]`（`last_ghosts` / `last_ghost` / `last_shell`） |
| `data_root.txt`                             | テキスト | [paths.rs](../../../../src-tauri/src/common/paths.rs)            | `app_data_dir()` 直下のカスタム `UserDataRoot` パス                                           |
| `schedules.json`                            | JSON     | [calendar.rs](../../../../src-tauri/src/commands/calendar.rs)    | カレンダー・スケジュールデータ                                                                |
| `recent-files.json`                         | JSON     | [general.rs](../../../../src-tauri/src/commands/file/general.rs) | 最近使ったファイル（`tauri-plugin-store`）                                                    |
| `ui-cache.json`                             | JSON     | [tauri-helper.ts](../../../../ui/ts/core/tauri-helper.ts)        | UI 内部キャッシュ（`tauri-plugin-store`）                                                     |

### 2.2 WebView `localStorage` キー（撤廃済み → Rust バックエンド単一管理）

以下の設定・状態は以前 `localStorage` に分散していたが、`ui/ts/core/app-settings.ts` のプロファイルストアへ集約し、Tauri 実行時は `localStorage` を直接読み書きせず Rust バックエンド（`profiles/<slot>/profile.toml` および `setting/*.txt`）のみを単一ソースとする構成へ移行済みである（`localStorage` は非 Tauri／単体テスト時のフォールバックのみ）。

| キー名                                                    | 主な参照・保存箇所                                                                                                                                                                                            | 移行前の内容・旧課題（現在は Rust バックエンドへ統合済み）             |
| :-------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------- |
| `nanai-android-mascot-settings`                           | [app-settings.ts](../../../../ui/ts/core/app-settings.ts), [modal-settings-handlers.ts](../../../../ui/ts/ui/modal/modal-settings-handlers.ts), [command-palette.ts](../../../../ui/ts/ui/command-palette.ts) | 設定モーダル全体の JSON（開発者モード・表示設定等）                    |
| `nanai_shell_scale` / `nanai_balloon_scale`               | [app-settings.ts](../../../../ui/ts/core/app-settings.ts), [submenu.ts](../../../../ui/ts/ui/menu/submenu.ts)                                                                                                 | シェル・バルーン表示倍率（`nanai-android-mascot-settings` と二重管理） |
| `nanai_balloon_theme`                                     | [balloon-window.ts](../../../../ui/ts/ghost/balloon-window.ts), [balloon-theme-apply.ts](../../../../ui/ts/core/actions/balloon-theme/balloon-theme-apply.ts)                                                 | 選択中のバルーン名                                                     |
| `nanai_balloon_offset` / `nanai_balloon_offset_<scope>`   | [balloon-drag.ts](../../../../ui/ts/surface/balloon-drag.ts)                                                                                                                                                  | バルーン位置オフセット                                                 |
| `nanai_recent_ghosts` / `AppConfig.storageKeys.lastGhost` | [ghost.ts](../../../../ui/ts/ghost/ghost.ts), [app-menu.ts](../../../../ui/ts/ui/app-menu.ts)                                                                                                                 | 履歴・前回ゴースト（`config.local.toml` の `[state]` と重複）          |
| `char_bounds_<windowLabel>`                               | [snap.ts](../../../../ui/ts/surface/interaction/drag/snap.ts)                                                                                                                                                 | キャラクターウィンドウ座標・サイズ                                     |
| `nanai_sakura_natural_height`                             | [character.ts](../../../../ui/ts/surface/character.ts)                                                                                                                                                        | 初回フィット計算用のキャッシュ高さ                                     |
| 背景データ URL / 初回起動フラグ                           | [environment.ts](../../../../ui/ts/core/app/environment.ts), [ghost-shiori.ts](../../../../ui/ts/ghost/ghost-shiori.ts)                                                                                       | 背景画像・ゴースト初回起動済み記録                                     |
| `nanai_cache_<key>`                                       | [tauri-helper.ts](../../../../ui/ts/core/tauri-helper.ts)                                                                                                                                                     | `tauri-plugin-store` 利用不可時のフォールバック                        |

---

## 3. SSP との互換性向上・独自設定との分離方針

### 3.1 「独自設定」と「将来統合・SSP 互換設定」の分離

SSP は設定・状態ファイルをテキストベース（`setting/` 配下の `.txt` 等）で管理し、WebView `localStorage` のような不透明なブラウザストレージを持たない。一方、NAM には Android オーバーレイや開発者モードなど SSP に存在しない独自設定もあるため、すべてを無理に 1 形式へ押し込めるのではなく、以下の 2 層に分けて整理する。

| 層                           | 対象となる設定・データ                                                                               | 拡張子・配置方針                                              | 備考                                           |
| :--------------------------- | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ | :--------------------------------------------- |
| **伺か標準資産**             | ゴースト・シェル・バルーンの `descript.txt` / `surfaces.txt` 等                                      | **そのまま維持**                                              | UKADOC / SSP 標準形式を厳守                    |
| **SSP 互換設定・状態層**       | ゴースト／シェル／バルーン状態、フォルダ設定、プロキシ、表示倍率、オフセット等                       | `profiles/<slot>/setting/{general,ghost,ssp}.txt` を直接読み書きし、`profile.toml`（[profiles.rs](../../../../src-tauri/src/common/config_profiles/profiles.rs)）と同期維持（[setting_txt.rs](../../../../src-tauri/src/common/config_profiles/setting_txt.rs) / [ssp_port.rs](../../../../src-tauri/src/common/config_profiles/ssp_port.rs) で外部 SSP フォルダとも相互変換） | SSP との相互移植・インポート／エクスポート対象 |
| **NAM 独自設定層**           | Android オーバーレイ設定、開発者モード、UI モーダル固有トグル、ブートストラップ（`data_root.txt`）等 | NAM 固有領域（`config.local.toml` / `.txt` 等）として分離維持 | SSP 非互換・NAM 専用機能を安全に隔離           |
| **揮発キャッシュ層**         | `ui-cache.json`・`nanai_sakura_natural_height` 等                                                    | `cache/` へ隔離（再生成可能）                                 | バックアップ・移行対象から除外                 |

### 3.2 SSP 互換の具体ポイント

1. **WebView `localStorage` 依存の解消**:
   - `nanai-android-mascot-settings` 等をファイルベースへ統合し、`UserDataRoot` をコピーするだけで別 PC・ポータブル環境へ設定ごと移行できるようにする。
   - `config.local.toml` と `localStorage` で二重管理されている `last_ghost`・`recent_ghosts`・`shellScale`・`balloonScale` を単一ソースへ一本化する。
2. **ゴースト／シェル／バルーン単位の状態粒度**:
   - ウィンドウ座標（`char_bounds_*`）・バルーンオフセット（`nanai_balloon_offset_*`）・使用シェル・バルーンテーマを、ウィンドウラベル単位ではなく「ゴースト識別子／シェル名／スコープ番号」単位で保持し、SSP のゴースト別設定と対応付けやすくする。
3. **ゴーストディレクトリ非汚染の徹底**:
   - ベースウェア固有の管理情報やキャッシュを `ghost/<name>/` 内部へ混入させず、`UserDataRoot/setting/` 側で管理することで、SSP と同一のゴースト・バルーンフォルダを共有・コピーしても競合しないようにする。

### 3.3 UKADOC / SSP 公式仕様との対応整理

SSP 公式ドキュメント（[設定メニュー](../../../ukadoc-ssp/config/index.md)）の体系と、NAM における互換・非互換の切り分けは以下のとおりである。

| UKADOC / SSP 仕様領域 | SSP 側の仕様概要 | NAM 側の対応方針 |
| :--- | :--- | :--- |
| **本体設定カテゴリ**（[一般](../../../ukadoc-ssp/config/ippan.md)・[ゴースト](../../../ukadoc-ssp/config/ghost.md)・[表示](../../../ukadoc-ssp/config/disp.md)・[喋り/バルーン](../../../ukadoc-ssp/config/talk.md)・[接続](../../../ukadoc-ssp/config/conn1.md)・[国際化](../../../ukadoc-ssp/config/i18n.md)・[開発](../../../ukadoc-ssp/config/dev.md)） | 本体設定ダイアログ単位で SSP 全体設定を保持 | 共通概念を持つ項目（`last_ghost` / `last_shell` / `balloonTheme` / `shellScale` / `balloonScale` / `proxy` / `lang` / `developerMode` 等）を [setting_txt.rs](../../../../src-tauri/src/common/config_profiles/setting_txt.rs) で `setting/{general,ghost,ssp}.txt` にマッピングし、`profile.toml` と同期する |
| **ゴーストごとの設定**（[eachghost.md](../../../ukadoc-ssp/config/eachghost.md)） | 個別ゴーストに対する文字コード・更新・挙動の個別上書き | ゴースト識別子・シェル名・スコープ番号単位の状態（オフセット・座標・使用シェル等）をプロファイル内で分離保持し、SSP のゴースト別設定概念と対応付ける |
| **フォルダ設定**（[folder.md](../../../ukadoc-ssp/config/folder.md)） | `ssp.exe` 外のフォルダは絶対パス記憶を基本とし、フォルダ単位の切替・更新抑止フラグや `(temporary)` を持つ | Windows ↔ Android 間の相互移植性を優先し、絶対パス・ドライブ文字を保存せず `UserDataRoot` 基準の相対識別子で保持する |
| **セーブデータ共有**（[saveshare.md](../../../ukadoc-ssp/config/saveshare.md)） | OneDrive / Dropbox / カスタムフォルダへ `ゴーストのID.ssg`（`yaya_variable.cfg`・`satori_savedata.txt` 等の圧縮アーカイブ）を書き出し、起動時・終了時の 5 秒差ルールで共有する Dev Preview 機能 | NAM のスロット ZIP エクスポートは「アプリ本体設定・状態」を対象とする。ゴーストの SHIORI セーブデータ自体は `ghost/<name>/ghost/master/` 配下の標準ファイルをそのまま維持し、`.ssg` 形式との直接連携は将来課題として切り分ける |

---

## 4. プラットフォーム間（Windows ↔ Android）相互移植性の設計

1. **相対識別子による保存（絶対パス・ドライブ文字の排除）**:
   - 設定内のゴースト・シェル・バルーン参照や履歴には `C:\...` や `/data/...` といった絶対パスを保存せず、`UserDataRoot` 基準の相対パスまたはフォルダ名（識別子）のみを保持する。
2. **共通設定と OS 固有設定の分離**:
   - 表示倍率・テーマ・SHIORI 優先順・ネットワーク設定などの **共通設定** と、Windows 専用（透過・タスクバー・スナップ座標）および Android 専用（オーバーレイ権限・フォアグラウンドサービス）をセクション／ファイル単位で分離する。
   - 異なる OS へ設定ファイルを持ち込んだ場合でも、未対応キーや OS 固有セクションは無視して既定値フォールバックで安全に起動できるようにする。
3. **NAM 自己設定ファイルのバージョン間マイグレーション**:
   - `localStorage`（JSON）や旧 `config.local.toml`・`schedules.json` からの統合・スキーマ更新は、自己設定形式内部の **バージョン間マイグレーション** として扱う。
   - 各設定ファイルへ `schema_version` を持たせ、旧形式検出時は **バックアップ（例: `*.bak`）を保持したまま冪等に新バージョンへ移行** する。
4. **ツール的 UI（自己バックアップ移植 ＆ SSP 向けインポーター／エクスポーター）**:
   - **NAM ↔ NAM 移植（環境移行）**: `localStorage` を排したファイルベース自己設定一式（および `UserDataRoot`）をそのままエクスポート（ZIP 等）／インポート・バックアップ復元（`*.bak` ロールバック）する（Windows はファイルダイアログ、Android は SAF 経由）。
   - **SSP ↔ NAM 変換（相互運用）**: 自己設定形式とは独立した **SSP 向けインポーター／エクスポーター** として、SSP 設定フォルダ（`setting/` 配下の `.txt` 等）と NAM 自己設定の間のマッピング変換・差分／非対応項目プレビューを提供する。
5. **設定スロット（thilmera 式・複数プロファイル）の保持と切り替え**:
   - 単一の設定ファイルを直接上書きするだけでなく、**thilmera 式の設定スロット切り替え** を参考に、`UserDataRoot/profiles/<slot_name>/`（または `settings/<slot_name>/`）のように **複数の設定スロットを保持して切り替えられる構成** を採用する（アクティブスロット名はブートストラップ設定 `active_profile.txt` 等で管理）。
   - **安全なインポート・移行先**: バージョン間マイグレーションや SSP からのインポート、別 PC／Android からの設定取り込み時に既存スロットを上書きせず **別スロット（例: `ssp-imported` / `android`）として取り込み**、動作確認後に切り替え・不要なら削除・元スロットへ即戻しできるようにする。
   - **スロット単位のエクスポート／複製**: 用途別（通常用・開発検証用・端末別等）に設定を複製・書き出しでき、設定の移植とロールバックを最も安全・簡潔に行える。
6. **クラウド保存・同期・SSP セーブデータ共有との連携余地（将来検討）**:
   - 直接のクラウド API 連携（OAuth・競合解決・暗号化等）は実装・保守コストが高いため、まずは **設定スロットの ZIP エクスポート／インポート** と **OS 側の同期基盤活用**（Windows: OneDrive / Google Drive 同期フォルダへの `UserDataRoot` またはスロット配置、Android: SAF 経由でのクラウドドライブ入出力）で低コストに実現する。
   - SSP 側の [セーブデータ共有](../../../ukadoc-ssp/config/saveshare.md)（`.ssg` ファイルと 5 秒ルールによる SHIORI セーブデータ同期）とは責務を分け、設定スロットは「ベースウェア設定」、`.ssg` 互換は「ゴースト側セーブデータ」の将来拡張として位置づける。
   - 将来的な直接連携（Google Drive / WebDAV / Git 等）を行う場合も、設定スロット単位のテキスト・自己完結構成にしておけば同期・差分マージの対象を最小化できる。

---

## 5. 段階的移行ロードマップ（進捗）

1. **Step A（自己設定の単一ソース化・バージョン管理導入）— 実装済み**: `localStorage` 上の設定・位置・倍率キーを `profiles/<slot>/profile.toml`（`schema_version = 1`）へ統合・自動フラッシュする構成を実装済み（後続のフォローアップで直接 `localStorage` 参照も撤廃済み）。
2. **Step B（独自設定と互換領域の分離・スロット／相対識別子化）— 実装済み**: `os_specific` セクション分離、相対識別子化、`active_profile.txt` による thilmera 式設定スロットの保持・複製・削除・`*.bak` ロールバック機構を実装済み。
3. **Step C（移植 UI・SSP 向けエクスポーター／インポーター実装）— 実装済み**: 設定画面「フォルダ」タブでのスロット操作・ZIP 移植 UI、および [ssp_port.rs](../../../../src-tauri/src/common/config_profiles/ssp_port.rs) による SSP 設定（`general.txt` / `ghost.txt` / `ssp.txt`）相互変換を実装済み。
4. **実装完了済みフォローアップ・残課題**:
   - **`localStorage` の完全廃止（単一ソース化）— 実装済み**: `ui/ts/` 全域から直接の `localStorage` 呼び出しを撤廃し、[app-settings.ts](../../../../ui/ts/core/app-settings.ts) 経由の Rust バックエンド単一保持へ統一済み（非 Tauri／単体テスト用フォールバックのみ残存）。
   - **`setting/*.txt` 直接運用への統合 — 実装済み**: [setting_txt.rs](../../../../src-tauri/src/common/config_profiles/setting_txt.rs) により `profiles/<slot>/setting/{general,ghost,ssp}.txt` を直接読み書きする構成を実装済み。
   - **残課題（QA・将来検討）**: Windows / Android 実機 QA（Phase 4: 別ドライブ移行・SAF 取り込み）、クラウド API 直接連携、SSP `.ssg` セーブデータ共有互換。
