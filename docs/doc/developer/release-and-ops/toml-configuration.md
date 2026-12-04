# TOML 設定ファイル仕様 (`config.initial.toml` / `config.local.toml`)

本文書では、Nanai Android Mascot の内部設定ファイルとして採用している TOML 設定ファイル（`config.initial.toml` および `config.local.toml`）の構造、読み込み・マージ・保存の仕組み、および他の永続化データとの棲み分けを整理します。

## 0. TOML 採用方針と伺か（ukagaka）標準互換性・SSP 相互移植性

- **伺か（ukagaka）標準フォーマットの遵守**: ゴースト・シェル・バルーン・プラグイン側の定義ファイル（`descript.txt`、`surfaces.txt`、`install.txt`、`updates2.dau`、SHIORI 辞書等）は **UKADOC / SSP 準拠の伺か標準形式をそのまま使用** し、独自に TOML へ置き換えたり非互換な拡張を行わない。
- **TOML の適用範囲限定**: `config.initial.toml` / `config.local.toml` の TOML 採用は、あくまでベースウェア（NAM）自身の内部設定・状態管理に限定し、コンテンツ互換性・他ベースウェアとの相互運用性を損なわない範囲で運用する。
- **SSP 互換性・相互移植性・ファイル統合**: WebView `localStorage` 依存を排除し、`UserDataRoot/profiles/<slot>/profile.toml`（NAM 固有設定含む）および `profiles/<slot>/setting/{general,ghost,ssp}.txt`（SSP 互換テキスト設定）の直接読み書きと、`ssp_port.rs` による相互インポート／エクスポートを実装済みです（詳細は [ssp-config-compatibility-and-portability-study.md](../../proposals/studies/ssp-config-compatibility-and-portability-study.md) を参照）。

---

## 1. 関連ファイル一覧

| 役割                       | ファイル                                                  | 説明                                                                        |
| :------------------------- | :-------------------------------------------------------- | :-------------------------------------------------------------------------- |
| 初期設定テンプレート       | [config.initial.toml](../../../../config.initial.toml)    | 全環境共通の既定値を定義する読み取り専用ベースの TOML                       |
| ローカル設定・状態ファイル | `config.local.toml`                                       | 実行環境ごとの上書き設定および直近ゴースト履歴を保持                        |
| バックエンドコマンド       | [config.rs](../../../../src-tauri/src/commands/config.rs) | `get_app_config`, `record_ghost_loaded`, `set_user_data_root`（移行対象）   |
| パス解決                   | [paths.rs](../../../../src-tauri/src/common/paths.rs)     | `resolve_asset_path` による設定ファイル探索とフォールバック                 |
| フロントエンド連携         | [config.ts](../../../../ui/ts/core/config.ts)             | `loadAppConfig()` で起動時に `get_app_config` を呼び出し `AppConfig` へ反映 |

---

## 2. 読み込み・生成・保存の仕組み

### 2.1 起動時ロードとマージ (`get_app_config`)

1. [config.rs](../../../../src-tauri/src/commands/config.rs) が `resolve_asset_path("config.initial.toml", &app_handle)` および `resolve_asset_path("config.local.toml", &app_handle)` でパスを解決する。
2. `config.initial.toml` をパースしてベースとなる TOML テーブルを構築する。
3. `config.local.toml` が存在しない場合は、`config.initial.toml` の内容をそのままコピーして `config.local.toml` を自動生成する。
4. `config.local.toml` が存在する場合はパースし、ベーステーブルへマージする（同名のトップレベルテーブル同士はサブキー単位で上書きマージされる）。
5. マージ結果を JSON に変換してフロントエンド（[config.ts](../../../../ui/ts/core/config.ts) の `loadAppConfig()`）へ返す。

### 2.2 状態の書き戻し (`record_ghost_loaded`)

- ゴーストが読み込まれると `record_ghost_loaded(ghost_name)` が呼ばれ、`config.local.toml` の `[state]` テーブルを更新する。
- `last_ghost` に直近のゴースト名を設定し、`last_ghosts` 配列の先頭へ重複排除して追加する（最大 20 件まで保持）。

---

## 3. セクション別スキーマ（`config.initial.toml` 既定値）

### 3.1 `[paths]`（パス・既定ファイル名）

| キー                  | 型     | 既定値           | 説明                                 |
| :-------------------- | :----- | :--------------- | :----------------------------------- |
| `default_ghost_dir`   | string | `"assets/ghost"` | 既定のゴースト検索ルート             |
| `fallback_ghost_name` | string | `"mock_nanai"`   | フォールバック時に読み込むゴースト名 |
| `fallback_shell_name` | string | `"master"`       | フォールバック時のシェル名           |
| `surfaces_txt`        | string | `"surfaces.txt"` | サーフィス定義ファイル名             |
| `descript_txt`        | string | `"descript.txt"` | 記述定義ファイル名                   |

### 3.2 `[timing]`（タイマー・表示速度、単位: ms）

| キー                     | 型      | 既定値   | 説明                        |
| :----------------------- | :------ | :------- | :-------------------------- |
| `random_talk_min`        | integer | `60000`  | ランダムトーク間隔の最小値  |
| `random_talk_max`        | integer | `180000` | ランダムトーク間隔の最大値  |
| `second_change_interval` | integer | `1000`   | `OnSecondChange` の発火間隔 |
| `long_press_duration`    | integer | `600`    | 長押し判定時間              |
| `balloon_type_speed`     | integer | `40`     | バルーン文字送り速度        |

### 3.3 `[scale]`（表示倍率設定）

| キー              | 型    | 既定値 | 説明                 |
| :---------------- | :---- | :----- | :------------------- |
| `ghost_default`   | float | `1.0`  | キャラクター既定倍率 |
| `ghost_min`       | float | `0.5`  | キャラクター最小倍率 |
| `ghost_max`       | float | `2.0`  | キャラクター最大倍率 |
| `balloon_default` | float | `1.0`  | バルーン既定倍率     |
| `balloon_min`     | float | `0.8`  | バルーン最小倍率     |
| `balloon_max`     | float | `1.5`  | バルーン最大倍率     |
| `step`            | float | `0.1`  | 倍率変更の刻み幅     |

### 3.4 `[shiori]`（SHIORI 制御）

| キー                  | 型       | 既定値                                       | 説明                                    |
| :-------------------- | :------- | :------------------------------------------- | :-------------------------------------- |
| `auto_boot`           | boolean  | `true`                                       | 起動時の自動ブート可否                  |
| `second_change_event` | boolean  | `true`                                       | `OnSecondChange` イベント送信可否       |
| `preferred_dll_names` | string[] | `["yaya.dll", "shiori.dll", "satoriya.dll"]` | SHIORI DLL 探索時の優先ファイル名リスト |

### 3.5 `[update]`（ネットワーク更新チェック設定）

| キー                   | 型      | 既定値 | 説明                                    |
| :--------------------- | :------ | :----- | :-------------------------------------- |
| `check_on_boot`        | boolean | `true` | 起動時の更新確認（SSP `conn2.md` 相当） |
| `interval_hours`       | integer | `24`   | 更新チェック間隔（時間）                |
| `notification_enabled` | boolean | `true` | 更新通知の有効/無効                     |

### 3.6 `[state]`（実行状態・履歴）

| キー          | 型       | 既定値           | 説明                                                       |
| :------------ | :------- | :--------------- | :--------------------------------------------------------- |
| `last_ghosts` | string[] | `["mock_nanai"]` | 直近に読み込んだゴースト名の履歴（先頭が最新、最大 20 件） |
| `last_ghost`  | string   | `"mock_nanai"`   | 前回読み込んだゴースト名                                   |
| `last_shell`  | string   | `"master"`       | 前回使用したシェル名                                       |

---

## 4. 他の設定・永続化データとの棲み分け

| 永続化対象                                  | 保存形式・場所                                                              | 主な用途                                                                |
| :------------------------------------------ | :-------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| `config.initial.toml` / `config.local.toml` | TOML（`resolve_asset_path` 解決先、通常は `UserDataRoot` または開発ルート） | ベースウェア基本定数・SHIORI 優先順・直近ゴースト履歴                   |
| `data_root.txt`                             | テキスト（`app_data_dir()` 直下）                                           | カスタム `UserDataRoot`（別ドライブ等）のブートストラップ参照先         |
| `schedules.json`                            | JSON（`UserDataRoot` 配下）                                                 | カレンダー・スケジュール情報                                            |
| `profiles/<slot>/profile.toml`              | TOML（`UserDataRoot/profiles/<slot>/`）                                     | 統合プロファイル設定・状態・`os_specific` 分離（`localStorage` 依存排除済み） |
| `profiles/<slot>/setting/*.txt`             | テキスト（`general.txt` / `ghost.txt` / `ssp.txt`）                         | SSP 互換項目の直接読み書き・`ssp_port.rs` 相互変換用設定                |

### 補足・今後の整理事項

- Tauri 実行時は `app-settings.ts` を通じて Rust バックエンド（`profiles/<slot>/`）が単一ソースとなり、WebView `localStorage` は非 Tauri／単体テスト時のフォールバックに限定されています。
- `resolve_asset_path("config.initial.toml", ...)` について、本番ビルドで `bundle.resources` に `config.initial.toml` を含めるか、デフォルト値をコード側でもフォールバック保証するかの整理が引き続き必要。
