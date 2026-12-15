# WASM プラグイン構想および PLUGIN/2.0 互換ローダー計画（さくらコード式）

- **区分**: 通常検討（未決定）
- **関連文書**:
  - [javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md](../../nam-spec/platform/wasm-and-plugin-extensibility/javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md)
  - [dll-to-wasm-packaging-research.md](../research/dll-to-wasm-packaging-research.md)
  - [plugin.md](../../../ukadoc-spec/spec/plugin.md)
  - [saori（外部呼出しモジュール）の代替戦略.md](../../nam-spec/shiori-script/plugin-and-shiori-fallback-spec/saori（外部呼出しモジュール）の代替戦略.md)

## 1. 背景と位置づけ（WebExtension 式との対比）

これまでの Nanai のプラグイン構想では、VSCode や Firefox Mobile（WebExtension）を原案とした **`plugin.json` + ES Module (`PluginContext`) ベースの拡張モデル**（[javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md](../../nam-spec/platform/wasm-and-plugin-extensibility/javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md)）を中心に検討してきました。

これに対し本検討書では、**伺か標準の「さくらコード（さくらスクリプト `\![raiseplugin]` / `\![notifyplugin]`）および `PLUGIN/2.0`（`descript.txt`）」をそのまま採用する「さくらコード式」の WASM プラグイン方式**を検討します。

| 比較軸 | 従来原案（VSCode / Firefox Mobile / WebExtension 式） | 本検討案（さくらコード / PLUGIN/2.0 式） |
| :--- | :--- | :--- |
| **設定・定義** | `plugin.json`（`permissions`, `index.js`） | `descript.txt`（`type,plugin`, `filename`, `wasm`） |
| **呼び出し・連携** | `PluginContext`（`events.on`, `menu.registerItem`, `ui.*`） | さくらスクリプト（`\![raiseplugin]`, `\![notifyplugin]`）および `GET/NOTIFY PLUGIN/2.0` |
| **得意領域** | アプリ UI 拡張、メニュー追加、リッチな Web API 連携 | ゴースト辞書との直接連携、SSP 等の既存ベースウェアとの完全互換 |
| **実行基盤** | WebView 内 JS/TS ランタイム | WebView WASM ローダー（基準）＋ `plugin_wasm.dll`（互換代替） |

Nanai では WebView 側（WebAssembly + WebWorker）での WASM プラグイン実行を基準仕様（正）としつつ、SSP などの既存 Windows ベースウェア向けには互換用代替システムとして PLUGIN/2.0 DLL（`plugin_wasm.dll`）を提供することで、**1 つの `.wasm` プラグインが双方でそのまま動く設計**を目指します。

---

## 2. SAORI ではなく PLUGIN/2.0 とする理由と役割分担

当初の「SAORI DLL としてのローダー」案に対し、伺か仕様上の責務を整理すると以下の通り役割が分かれます。

| 規格 / 対象 | 呼び出し元 | さくらスクリプトからの扱い・制約 | 本計画での位置づけ |
| :--- | :--- | :--- | :--- |
| **PLUGIN/2.0** | ベースウェア全体（`\![raiseplugin]` / `\![notifyplugin]`） | 全ゴースト共通で呼び出し可能で、返却された `Script:` をそのまま実行できる | **本命（採用）** |
| **SAORI/1.0** | 個別ゴーストの SHIORI（`FUNCTIONEX`） | `\![raiseplugin]` 経由では非同期・片道となり、SHIORI 変数への同期戻り値返却ができない | 対象外（既存の [saori.rs](../../../../src-tauri/src/shiori/saori.rs) と [mod.rs](../../../../crates/nam-engine/src/saori/mod.rs) の `SaoriRouter` で対応） |
| **SHIORI/3.0** | ベースウェア本体 | ゴーストのメイン SHIORI 差し替えには使えず役割が衝突する | 対象外（WebView の [wasm-shiori-loader.ts](../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) と [wasm.rs](../../../../src-tauri/src/shiori/wasm.rs) の責務） |

> **方針**: さくらスクリプト起点で呼ばれる互換ローダーは **PLUGIN/2.0 互換（`plugin_wasm.dll`）に一本化** し、WebView 側の `handlePluginEvent` 経路と 1:1 で対応させます。

---

## 3. アーキテクチャ全体像

```text
                [共通パッケージ: .wasm プラグイン + descript.txt]
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          ▼                                                       ▼
 [基準: Nanai WebView 側]                              [互換代替: SSP / ネイティブ側]
  WebView WASM ローダー                                 plugin_wasm.dll (Rust cdylib + wasmi)
   ├─ WebWorker + WebAssembly                            ├─ Win32 PLUGIN/2.0 ABI (load/request/unload)
   ├─ plugin.ts (raiseplugin / notifyplugin)             ├─ Shift_JIS ↔ UTF-8 境界変換
   └─ VFS (メモリ / IndexedDB)                           └─ VFS (プラグインフォルダ配下の公開)
```

### 3.1 既存コードベースとの接続点

| コンポーネント | 現状 | 計画上の役割 |
| :--- | :--- | :--- |
| [plugin.ts](../../../../ui/ts/ghost/command-handler/plugin.ts) | `execute_plugin_event` 呼び出し、非 Tauri 時は `notfound` フォールバック | WebView 側の `WasmPluginLoader` へディスパッチする主経路を追加 |
| [wasm-shiori-loader.ts](../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) | Worker + `WebAssembly` + 仮想 FS 管理基盤を実装済み | プラグイン向けの `WasmPluginLoader` 設計のベースとして流用・共通化 |
| [modal-plugin-explorer.ts](../../../../ui/ts/ui/modal/modal-plugin-explorer.ts) | プラグイン一覧 UI（内蔵モック + `scan_plugins` 連携） | WASM プラグインの有効/無効状態・メタデータ表示に対応 |
| [ext.rs](../../../../src-tauri/src/commands/ext.rs) | `scan_plugins` とスタブ実装の `execute_plugin_event` | `descript.txt` の `filename` / `wasm` メタデータ読み取りおよび Rust 側フォールバック接続 |

---

## 4. 互換性を保つための共通仕様

WebView ローダー（基準）と代替システム（`plugin_wasm.dll`）で同一の `.wasm` バイナリを無改変で動作させるため、以下の契約を統一します。

### 4.1 WASM プラグイン側 C ABI（UTF-8 統一）

プラグインの実装言語（Rust / C / C++ / AssemblyScript 等）に依存しない最小構成の線形メモリインターフェースを採用します。

- `plugin_alloc(len: i32) -> i32`: 線形メモリ上のバッファ確保
- `plugin_free(ptr: i32, len: i32)`: 確保済みバッファの解放
- `plugin_load(dir_ptr: i32, dir_len: i32) -> i32`: プラグイン初期化（0 で成功）
- `plugin_request(req_ptr: i32, req_len: i32) -> i64`: `GET PLUGIN/2.0` / `NOTIFY PLUGIN/2.0` の UTF-8 文字列を受け取り、レスポンスの `(ptr << 32) | len` を返却
- `plugin_unload() -> i32`: 終了処理・リソース解放

> **文字コード境界**: WASM 内部および WebView 側は常に UTF-8 とし、SSP 等の Shift_JIS を要求するベースウェアとの境界変換は代替システム（`plugin_wasm.dll`）側で吸収します。

### 4.2 パッケージ構成（`descript.txt` 互換）

1 つのフォルダ構成をそのまま Nanai と SSP の双方に配置できるよう、`descript.txt` を以下のように定義します。

```text
plugin/my_wasm_plugin/
  ├── descript.txt        # type,plugin / name,MyPlugin / filename,plugin_wasm.dll / wasm,plugin.wasm
  ├── plugin.wasm         # 共通 WASM プラグイン本体
  └── plugin_wasm.dll     # (SSP 配布時のみ同梱) 互換代替ローダー DLL
```

- **Nanai 側**: `wasm` キー（または `filename` の `.wasm` 指定）を優先して WebView WASM ローダーで実行します。
- **SSP 側**: 従来の `filename,plugin_wasm.dll` をロードし、同一フォルダ内の `plugin.wasm`（デフォルト名または設定ファイル指定）を読み込んで実行します。

### 4.3 ホスト関数と環境差の吸収

WebView 側と代替 DLL（`plugin_wasm.dll`）側で同一の挙動を保証するため、ホスト関数は以下の 2 段階に分けて定義します。

| 区分 | ホスト関数（案） | 内容・制約 |
| :--- | :--- | :--- |
| **必須（共通）** | `host_log(level, ptr, len)` | デバッグ・エラーログ出力 |
| **必須（共通）** | `host_vfs_read` / `host_vfs_write` | プラグイン固有ディレクトリ配下のみに限定したファイル読み書き |
| **必須（共通）** | `host_now_ms()` | 現在時刻（UNIX エポック ms）の取得 |
| **任意（機能判定付き）** | `host_http_get(url_ptr, url_len)` | 許可ドメインへの HTTPS GET。未対応環境・非許可時は明確なエラーコードを返し、プラグイン側でフォールバック |

---

## 5. 適用範囲と限界（どこまでできるかの線引き）

「WebView 側と SSP 側（`plugin_wasm.dll`）の双方で同じ `.wasm` を動かす」前提において、本方式で実現できる領域と割り切る領域を明確に分けます。

### 5.1 できること（守備範囲）

- **全ゴースト共通の計算・状態管理**: テキスト処理、暗号化、ミニゲーム、スタンプ帳や設定値の永続化（VFS 経由）。
- **イベント駆動のトーク・選択肢 UI**: `OnMenuExec` や `OnSecondChange`、`\![raiseplugin,...]` を受け取り、`\q[選択肢,...]` を含むさくらスクリプト文字列を返して対話的に動作すること。
- **イベント連携**: `PLUGIN/2.0` の `Event:` / `Reference*:` による他ゴーストへの通知や、許可範囲内での外部 HTTP データ取得。

### 5.2 難しいこと・対象外とする領域

| 課題領域 | 制約の理由 | 棲み分け方針 |
| :--- | :--- | :--- |
| **自由な独自 UI・専用ウィンドウ** | 返却値がさくらスクリプト文字列に限定されるため、HTML/CSS/Canvas による独立画面は構築不可 | WebExtension 式（JS/TS プラグイン）側の責務とする |
| **SHIORI 辞書内の同期戻り値** | `\![raiseplugin]` は非同期実行のため `FUNCTIONEX()` のように即値で分岐できない | 同期戻り値は SAORI 側（[saori.rs](../../../../src-tauri/src/shiori/saori.rs)）の責務とし、PLUGIN 側は `OnResult` イベント返却で代替 |
| **常駐 WebSocket / 自律スレッド** | SSP 側の `plugin_wasm.dll` はベースウェアからの `request()` ポーリング駆動が基本となる | 互換プラグインは `OnSecondChange` 等のイベント駆動モデルに統一する |
| **OS ネイティブ機能の直接操作** | WASM サンドボックスおよび Android/Web 互換の制約により Win32 API・レジストリ・任意パスアクセスは不可 | ローダーが提供する最小ホスト関数の範囲内に限定する |

---

## 6. 実装ロードマップ

| フェーズ | 内容 | 主な成果物 |
| :--- | :--- | :--- |
| **Phase 1: WebView 基準ローダー整備** | [wasm-shiori-loader.ts](../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) を参考に `WasmPluginLoader`（Worker + 共通 ABI）を実装し、[plugin.ts](../../../../ui/ts/ghost/command-handler/plugin.ts) から実行可能にする | WebView 側 `WasmPluginLoader`、サンプル `.wasm` プラグイン |
| **Phase 2: `scan_plugins` メタデータ拡張** | [ext.rs](../../../../src-tauri/src/commands/ext.rs) で `id` / `filename` / `wasm` フィールドを解析・返却し、[modal-plugin-explorer.ts](../../../../ui/ts/ui/modal/modal-plugin-explorer.ts) から起動・切替できるようにする | 拡張済み `PluginInfo`、プラグイン管理連携 |
| **Phase 3: 共通 Rust コア (`nam-wasm-loader`)** | `wasmi`（純 Rust）を用いた共通 WASM プラグインローダークレートを新設し、共通 ABI・キャッシュ・VFS を実装する | `crates/nam-wasm-loader` + 単体テスト |
| **Phase 4: 互換代替 DLL (`plugin_wasm.dll`)** | `nam-wasm-loader` を `cdylib` としてビルドし、Win32 PLUGIN/2.0 C ABI（`load` / `request` / `unload`）と Shift_JIS 変換を実装して SSP 上での動作を検証する | `plugin_wasm.dll`、SSP 互換動作確認レポート |
