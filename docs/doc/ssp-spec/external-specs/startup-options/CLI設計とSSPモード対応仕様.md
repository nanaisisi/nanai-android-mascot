# `nam` CLI 設計・ヘルプモード切替・ヘルプ構成と SSP モード対応仕様

本ドキュメントは、`nam`（`nam.exe`）の CLI における **ヘルプモード切替（`--help-mode`：デフォルト = SSP 厳密互換 `ssp` / サブ = 標準 CLI ヘルプ `standard`）**、**コマンド階層・ヘルプ出力順の設計原則**、および **本家 SSP（[functions/option.md](../../../../ukadoc-ssp/functions/option.md)）互換モードの実装状況と段階的対応計画** を定義する。

関連ドキュメント:

- [起動オプション仕様](./起動オプション仕様.md)（全オプションのリファレンス）
- [SSP との仕様差異・`nam` 独自仕様一覧](../../../nam-spec/ssp-differences-and-custom-specs.md)（モード切替仕様と現実装の差分）
- [検証対象ゴースト一覧・方針](../../../developer/planning/verification-target-ghosts.md)（外部ゴースト互換検証で必要となる試験起動モード）

---

## 0. 現行実装（Before）と本仕様による変更点（After）

現行の `nam` CLI（`src-tauri/src/setup/cli/help.rs`・`parser.rs`）は、引数なし `--help` で `clap` の標準出力ヘルプを出すなど**標準的な CLI 動作寄り**になっており、一方で SSP 起動オプションの大半はパースのみでランタイム未接続の状態にある。本仕様で定義する変更点は以下の通り。

| 項目 | 現行実装（Before） | 本仕様による変更点（After） |
| :--- | :--- | :--- |
| **`nam --help` / `-h` / `/?`（引数なし）** | `clap` 標準ヘルプを標準出力へ出して即終了 | 既定（`--help-mode ssp`）をブラウザ起動へ変更し、現行の標準出力ヘルプは `--help-mode standard` / `NAM_HELP_MODE=standard` へ切替式で提供 |
| **`nam --help <topic>`** | 組み込み 5 トピックは標準出力、URL／相対パスはブラウザ起動 | `ssp` 時はブラウザ起動、`standard` 時は標準出力（`self-update` トピック追加） |
| **標準出力ヘルプの構成** | `CliArgs` 定義順のフラット一覧 | `help_heading` / `display_order` で「よく使う → ジャンル別 → その他」の 3 段構成へ整理 |
| **SSP 起動オプション群** | パース済み・ランタイム未接続の項目が多数 | `readonly` / `kiosk` / `--ghost` / `--sstp-listen` / `--fmo-name` / `--time-shift` 等を各サブシステムへ結線 |
| **自己更新 CLI** | `--check-update` / `--update` のみ | SSP 2.9.50 の `--self-update` 系と終了コード体系を追加し、既存 2 つを互換エイリアス化 |

---

## 1. ヘルプモード切替（デフォルト = `ssp` 厳密互換 / サブ = `standard` 標準 CLI ヘルプ）

`nam` の CLI は、**既定の挙動を本家 SSP（`ssp.exe`）厳密互換（`ssp`）** とし、一般的な CLI ツールとしての標準出力ヘルプを使いたい場合は **`--help-mode`（環境変数 `NAM_HELP_MODE`）** によってサブ（`standard`）へ切り替える構成を採用する。

### 1.1 モード定義

| モード名 | 指定値 | 位置づけ | 主な挙動 |
| :--- | :--- | :--- | :--- |
| **SSP 厳密互換** | `ssp`（既定） | **標準（デフォルト）** | 本家 `ssp.exe` に厳密準拠する。`--help` / `-h` / `/?` は引数有無を問わず Web ブラウザでヘルプページを開く（`NAM_HELP_NO_BROWSER=1` や非 GUI 環境では URL 表示へフォールバック） |
| **標準 CLI ヘルプ** | `standard` | **サブ（切替式）** | 一般的な CLI ツールとして振る舞う。`--help` / `-h` / `/?` はブラウザを開かず、「よく使う → ジャンルごと → その他」の整理済みオプション一覧を標準出力へ出して即終了する。`--help <topic>` は組み込みトピックを標準出力へ出す |

### 1.2 切替方法と優先順位

以下の優先順位（上が高優先）でヘルプモードを決定する。

1. **コマンドラインオプション**: `--help-mode=<ssp|standard>`（値省略時の `--help-mode` は `standard` として扱う）
2. **環境変数**: `NAM_HELP_MODE`（`ssp` または `standard`。端末常用ユーザーは環境変数で常時 `standard` へ切替可能）
3. **既定値**: `ssp`（無指定時は必ず SSP 厳密互換）

#### 使用例

- SSP 厳密互換（デフォルト）:
  - `nam --help` / `nam /?`（ブラウザで SSP ヘルプを開く）
  - `nam --option readonly --ghost "C:\path\to\ghost"`
- 標準 CLI ヘルプモード（サブ切替）:
  - `nam --help-mode standard --help`
  - `nam --help-mode=standard --help offline-dump`
  - `NAM_HELP_MODE=standard nam --help`

---

## 2. CLI 階層原則と標準 CLI モードのヘルプ出力順

### 2.1 サブコマンド階層の抑制（フラット優先の原則）

- **深いネストの禁止**: サブコマンドが 2 階層・3 階層と深くなるほど、コマンド体系は難解になり、発見性・記憶負荷・ショートカットやスクリプトからの利用性が悪化する。
- **SSP 互換オプションのフラット維持**: 本家 SSP の起動オプション（`--ghost`、`--install`、`--option`、`--offline-dump`、`--offline-tool`、`--self-update` 等）はすべてトップレベル引数として提供されている。既存ショートカット・自動化スクリプトとの互換性を保つため、`nam` でもトップレベルをフラットに維持する。
- **グルーピングは階層ではなくヘルプ見出しで表現する**: オプション数の増加に対してはサブコマンドの多段ネストではなく、`clap` の `help_heading` と `display_order` を用いて標準 CLI モードの `--help` 出力上で意味的なまとまりを明示する。
- **独自サブコマンド追加時の上限**: 将来的に `nam` 固有の補助機能にサブコマンドを導入する場合でも、**最大 1 階層（`nam <subcommand> [options]`）** を上限とし、2 階層以上のネストは設けない。

### 2.2 `--help-mode standard` における `--help` 出力の並び順規約

`--help-mode standard`（または `NAM_HELP_MODE=standard`）での `--help` 出力は、利用頻度と認知負荷の低さに基づき、必ず **「よく使うオプション → ジャンルごとのグループ → その他（上級・試験・診断・ヘルプモード）」** の 3 段構成で並べる。

| 順序 | 大分類 | 見出し (`help_heading`) | 対象オプション | 設計意図 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **よく使うオプション** | `Common Options` | `--ghost` (`-g`), `--random` (`-r`), `--install` (`-i`), `--option` (`-o`), `--help` (`-h`), `--version` (`-V`) | 日常利用の大半を占める基本操作を先頭に集約する |
| 2-A | **ジャンル: 起動・外部連携** | `Startup & Integration` | `--boot-background`, `--ukagaka-link` (`-m`), `--ssf` (`-s`), `--windowmode`, `--guifont` | 起動時の表示形態や外部スキーム／ファイル連携をまとめる |
| 2-B | **ジャンル: 実行分離・通信互換** | `Isolation & IPC` | `--fmo-name` (`-f`), `--sstp-listen` | 多重起動・分離環境・SSTP/FMO テスト向け設定をまとめる |
| 2-C | **ジャンル: 本体更新** | `Self-Update` | `--self-update`, `--channel`, `--force`, `--restart`, `--output`, 互換 `--check-update`, `--update` | SSP 2.9.50 準拠の自動更新と従来エイリアスをまとめる |
| 2-D | **ジャンル: オフラインサーフェスダンプ** | `Offline Surface Dump` | `--offline-dump`, `--dump-shell`, `--dump-scope`, `--dump-surface-list`, `--dump-output-dir`, `--dump-output-prefix`, `--dump-error-log`, `--dump-surface-option`, `--dump-bind`, `--dump-animation` | ダンプ専用フラグ群を隔離し、通常利用の視界を邪魔しない |
| 2-E | **ジャンル: オフラインツール** | `Offline Tool` | `--offline-tool`, `--target-dir`, `--output`, `--password` | NAR / 更新定義 / アーカイブ生成の専用フラグ群をまとめる |
| 3 | **その他（試験・診断・ヘルプモード）** | `Testing, Diagnostics & Help Mode` | `--help-mode`, `--time-shift`, `--allow-timemachine-control`, `--quiet`, `--log-level` | ヘルプモード切替・試験用タイムマシン制御・ログ制御など常用しない上級オプションを末尾へ寄せる |

#### 補足ルール

- **詳細トピックの分離**: 各 `--option` フラグの詳細や `--offline-dump` / `--offline-tool` / `--self-update` の終了コード一覧はメインヘルプに詰め込みすぎず、`--help-mode standard` 時の `--help <topic>`（`option`, `offline-dump`, `offline-tool`, `self-update`, `sstp`, `timemachine`）で参照できるようにする。
- **旧ショートスイッチの注記**: Windows/SSP 由来の `/o`, `/g`, `/i`, `/r`, `/f`, `/m`, `/s`, `/?` はヘルプ末尾（`after_help`）に 1 ブロックで簡潔に記載する。
- **引数検証の扱い**: ファイル関連付け等からの未知引数耐性は維持しつつ、明示的な pre-GUI モード（`--offline-tool` / `--offline-dump` / `--self-update`）では仕様通り不正引数を終了コード `1` で明示失敗させる。

### 2.3 `--help-mode standard` の `--help` 出力イメージ

```text
Usage: nam [OPTIONS] [FILES]...

Common Options:
  -g, --ghost <GHOST>...          Launch specified ghost(s) by folder, name, UUID, or path
  -r, --random                    Launch a random ghost
  -i, --install <NAR>...          Install NAR archive(s)
  -o, --option <FLAGS>            Comma-separated boot flags (readonly, kiosk, standalone, ...)
  -h, --help [TOPIC]              Show CLI help (standard mode) or open SSP help (default ssp mode)
  -V, --version                   Print version information and exit

Startup & Integration:
      --boot-background[=ON|OFF]  Start ghost behind other windows
      --windowmode [MODE]         Start in window mode (shared | perghost)
  -m, --ukagaka-link <URL>        Execute x-ukagaka-link: URL
  -s, --ssf <SSF>                 Execute SSF file
      --guifont <FONT>            Override GUI font name

Isolation & IPC:
  -f, --fmo-name <NAME>           Override FMO name
      --sstp-listen <TARGETS>     Temporary SSTP listen targets (port, ipv4:port, [ipv6]:port, none)

Self-Update:
      --self-update [ACTION]      Check or apply app update without GUI (check | apply)
      --channel <CHANNEL>         Update channel (stable | test)
      --force                     Terminate running nam instances from same binary before apply
      --restart                   Restart nam after update apply
      --output <FILE>             Output path (for --self-update JSON or --offline-tool)

Offline Surface Dump:
      --offline-dump <DIR>        Dump surfaces or validate surfaces.txt without GUI
      --dump-shell <SHELL>        ...
      ...

Offline Tool:
      --offline-tool <KIND>       Build nar, updatedata, or archive without GUI
      --target-dir <DIR>          Target directory for --offline-tool
      --output <FILE>             Output file path
      --password <PASS>           Encryption password (nar / archive)

Testing, Diagnostics & Help Mode:
      --help-mode[=<MODE>]        Help output mode: ssp (default, open browser) | standard (stdout CLI help)
      --time-shift <VALUE>        Temporary virtual time offset (+sec, -sec, 0, ISO8601)
      --allow-timemachine-control Allow runtime timemachine control via SakuraScript / SSTP
      --quiet                     Suppress log output
      --log-level <LEVEL>         Set log level (off, error, warn, info, debug, trace)

Legacy SSP switches: /o /g /r /i /f /m /s /? are also accepted.
Set NAM_HELP_MODE=standard to default to standard CLI help output.
```

---

## 3. SSP 互換モード・起動オプション実装ギャップ監査

[src-tauri/src/setup/cli/](../../../../../src-tauri/src/setup/cli/mod.rs)、[src-tauri/src/lib.rs](../../../../../src-tauri/src/lib.rs)、[src-tauri/src/setup/mod.rs](../../../../../src-tauri/src/setup/mod.rs) の現状と、本家 SSP 仕様（[functions/option.md](../../../../ukadoc-ssp/functions/option.md)）の差分一覧は以下の通り。

| 分類 | オプション / モード | パーサー | ランタイム接続 | 現状の不足点 |
| :--- | :--- | :--- | :--- | :--- |
| ヘルプモード | `--help-mode` / `NAM_HELP_MODE` | 未対応 | 未対応 | 現状は引数なし `--help` が常時標準出力固定。デフォルトを `ssp`（ブラウザ起動）、サブを `standard`（標準出力ヘルプ）へ切り替える機構が未実装 |
| Pre-GUI | `--offline-dump` 一式 | 対応済 | 対応済 | ヘルプ整理・詳細エッジケース継続検証のみ |
| Pre-GUI | `--offline-tool` 一式 | 対応済 | 対応済 | 7z 暗号化や詳細オプションの継続検証のみ |
| Pre-GUI | `--help` / `--version` | 対応済 | 部分対応 | `help_heading` / `display_order` 未設定、`self-update` トピック未登録、SSP 厳密デフォルト未切替 |
| 本体更新 | `--self-update` / `--channel` / `--force` / `--restart` / `--output` | 未対応 | 未対応 | SSP 2.9.50 仕様一式が未定義（現在は独自 `--check-update` / `--update` のみ） |
| 実行分離 | `--option bootunlock` / `standalone` | 対応済 | 対応済 | 二重起動ロック・FMO ミューテックス制御に接続済み |
| 実行分離 | `--option readonly` | 対応済 | 部分対応 | ジャンプリスト・`initial_install.nar`・`--install` 抑止のみ。設定／プロファイル保存・履歴・キャッシュ・ネットワーク更新・vanish 削除の抑止と専用一時フォルダ分離が未接続 |
| 実行分離 | `--option kiosk` | 対応済 | 部分対応 | トレイ非表示と `bootunlock,standalone` 連動のみ。入力遮断・タスクバー非表示・設定非保存・エラー通知抑止・`alignmenttodesktop=free` 強制が未接続 |
| 実行分離 | `--fmo-name` (`/f`) | 対応済 | 未接続 | FMO 書き出し側で `StartupOptions.fmo_name` を未参照 |
| 実行分離 | `--sstp-listen` | 対応済 | 未接続 | SSTP リスナー起動側で `StartupOptions.sstp_listen` を未参照 |
| ゴースト起動 | `--ghost` (`/g`) | 対応済 | 部分対応 | 先頭 1 件を `current_ghost_name` へ入れるのみ。複数同時起動、UUID 解決、絶対パス時の `temporary_ghost_roots` 参照が未接続 |
| ゴースト起動 | `--random` (`/r`) | 対応済 | 対応済 | 既定ディレクトリからのランダム選択に接続済み |
| ゴースト起動 | `--install` (`/i`) + `callghost` / `deletesource` + `initial_install.nar` | 対応済 | 対応済 | 既存インスタンス委譲時の `callghost` 連動は未対応 |
| 既存委譲 | `single_instance` 委譲 | 部分対応 | 部分対応 | URI と `.nar` のみ委譲。`--ghost` / `--ssf` / `--ukagaka-link` / `--option callghost` の引き渡し未対応 |
| 表示・連携 | `--windowmode` | 対応済 | 部分対応 | `AppState.window_mode` とプロパティ評価には接続済み。実ウィンドウ統合描画は継続課題 |
| 表示・連携 | `--boot-background` | 対応済 | 未接続 | 初期表示時の背面配置および初回発話の前面化抑止が未接続 |
| 表示・連携 | `--ukagaka-link` (`/m`) / `--ssf` (`/s`) | 対応済 | 未接続 | 起動時の初回ゴースト起動後ディスパッチが未接続 |
| 表示・連携 | `--guifont` | 対応済 | 未接続 | UI フォント上書きへの伝播が未接続 |
| 互換フラグ | `--option dpiaware` | 対応済 | 対応済 | Windows Per-Monitor V2 DPI Awareness を起動時に適用済み |
| 互換フラグ | `--option nobootcheck` / `layered` / `region` / `dontloadmodule` | 対応済 | 未接続 | 起動時チェック・描画モード・モジュール読込スキップへ未接続 |
| 試験制御 | `--time-shift` / `--allow-timemachine-control` | 対応済 | 未接続 | `AppState.time_shift_seconds` への格納のみで、時刻取得・`\![timemachine,...]`・SSTP `SetTimeShift` 側が未参照 |

---

## 4. 段階的対応計画

### Phase 0: `--help-mode` 導入とヘルプ構造の整理（CLI UX 基盤）

1. [parser.rs](../../../../../src-tauri/src/setup/cli/parser.rs) に `--help-mode[=<ssp|standard>]` と `NAM_HELP_MODE` 判定を追加し、既定を `ssp`（SSP 厳密互換）、サブを `standard`（標準 CLI ヘルプ）とする。
2. [help.rs](../../../../../src-tauri/src/setup/cli/help.rs) をヘルプモード分岐対応にし、`ssp` では引数なし `--help` / `-h` / `/?` もブラウザで `functions/option.md` を開く挙動へ揃え、`standard` では `clap` ヘルプおよび組み込みトピック（`self-update` を追加）を標準出力へ出す。
3. `CliArgs` へ `help_heading` と `display_order`、`after_help` を設定し、`standard` のヘルプを「よく使う → ジャンルごと → その他」の並び順へ固定する。

### Phase 1（P0）: ゴースト互換検証・自動 E2E 向け SSP モードの接続

[検証対象ゴースト一覧・方針](../../../developer/planning/verification-target-ghosts.md) の実機検証・自動テストを既存ユーザー環境と干渉させずに回すための最優先群。

1. **`--option readonly` の完全化**:
   - プロファイル／設定保存コマンド、履歴・統計・キャッシュ書込、自動／手動ネットワーク更新、vanish によるファイル削除、SNTP 時刻同期の入口で `startup_options.options.is_readonly_effective()` を検査して抑止する。
   - 一時ディレクトリをプロセス単位で分離する（他インスタンスの一時ファイルへ干渉しない）。
2. **`--ghost` の完全化**:
   - ゴースト探索（[src-tauri/src/ghost/scan/directory/mod.rs](../../../../../src-tauri/src/ghost/scan/directory/mod.rs)）で `AppState.temporary_ghost_roots` を読み取り専用の一時ルートとして合流させ、非同梱のローカル検証ゴーストを絶対パス指定でそのまま起動できるようにする。
   - フォルダ名・ゴースト名に加えて UUID 解決および複数指定時の順次起動へ対応する。
3. **`--sstp-listen` / `--fmo-name` の接続**:
   - SSTP サーバ初期化で `StartupOptions.sstp_listen` を最優先適用し（設定保存はしない、`none` で待受無効）、FMO 生成で `StartupOptions.fmo_name` を反映する。
4. **`--time-shift` / `--allow-timemachine-control` の接続**:
   - ベースウェアの現在時刻参照を共通クロック関数経由に統一して `time_shift_seconds` を加算する。
   - `--allow-timemachine-control` 指定時のみ `\![timemachine,set/reset]` および SSTP `SetTimeShift` を許可し、未指定時は警告ログのみ記録して無視する。

### Phase 2（P1）: SSP 2.9.50 `--self-update` 互換と既存インスタンス委譲

1. **`--self-update [check|apply]` 系の実装**:
   - `--self-update`、`--channel <stable|test>`、`--force`、`--restart`、`--output <JSON>` をパーサーへ追加する。
   - 既存の `--check-update` / `--update` は後方互換エイリアスとして維持しつつ、内部処理を `--self-update` 経路へ統一する。
   - 終了コード（`0`, `1`, `2`, `3`, `4`, `5`, `6`, `10`）および UTF-8 JSON 結果出力を SSP 2.9.50 仕様に揃える。
2. **既存インスタンス委譲の拡充**:
   - `tauri_plugin_single_instance` コールバックで受け取った引数を `parse_args` に通し、`--ghost`、`--install`（+ `callghost` / `deletesource`）、`--ukagaka-link`、`--ssf` を起動中インスタンスへ統一的にディスパッチする。

### Phase 3（P2）: 表示・操作互換オプションの補完

1. **`--option kiosk`**: 入力イベント遮断、タスクバー非表示、`alignmenttodesktop=free` 強制、エラー通知抑止、設定非保存を接続する。
2. **`--boot-background`**: 起動時の背面配置と初回発話時の前面化抑止を接続する。
3. **`--ukagaka-link` / `--ssf`**: 初回ゴースト起動完了後に待機実行するキューを接続する（`type=event&ghost=...` の起動対象反映を含む）。
4. **`--guifont` / `--option dontloadmodule` / `nobootcheck` / `layered` / `region`**: UI フォント上書き、モジュール読込スキップ、起動時チェック抑止、透過描画モード切替を各サブシステムへ接続する。

---

## 5. 検証観点

- **ヘルプモード切替・パーサー単体テスト**:
  - 無指定時は `ssp` になり、`--help` / `-h` / `/?` が SSP ヘルプ URL 解決経路を通ること。
  - `--help-mode` / `--help-mode standard` / `--help-mode=standard` / `NAM_HELP_MODE=standard` 指定時は `standard` になり、`--help` が `Common Options` → 各ジャンル → `Testing, Diagnostics & Help Mode` の順で標準出力されること。
  - `--help-mode=ssp` が `NAM_HELP_MODE=standard` を上書きできること。
- **ランタイム統合検証**:
  - `--option readonly --sstp-listen none --ghost <絶対パス>` で既存プロファイルや `setting/*.txt` を一切書き換えずに検証ゴーストを起動できること。
  - `--time-shift=+86400` で SHIORI へ渡る時刻系通知およびプロパティ値が仮想時刻へ追従すること。
  - `--self-update check --output <path>` が GUI を起動せず仕様通りの終了コードと JSON を出力して終了すること。
- **ドキュメント整合**: 仕様更新後は `npm run verify:spec` を実行し、リンク切れ・未登録文書・テーブル破損がないことを確認する。
