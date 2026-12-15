# SSP 向け WASM ローダープラグイン（PLUGIN WASM）でどこまでできるか (`plugin-wasm-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連実装**:
  - [plugin.ts](../../../../../ui/ts/ghost/command-handler/plugin.ts)
  - [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts)
  - [modal-plugin-explorer.ts](../../../../../ui/ts/ui/modal/modal-plugin-explorer.ts)
  - [ext.rs](../../../../../src-tauri/src/commands/ext.rs)
- **関連仕様**: [plugin.md](../../../../ukadoc-spec/spec/plugin.md)

## 1. 位置づけ：SSP 上の WASM ローダープラグイン (`plugin_wasm.dll`)

本計画の中心は、**SSP に PLUGIN/2.0 準拠の WASM ローダープラグイン（`plugin_wasm.dll`）を載せたとき、どこまでできるか** を定義することです。
nam の WebView 側 WASM ローダー（WebAssembly + WebWorker）を基準仕様（正）とし、WebView が存在しない **SSP 上で同じ `.wasm` プラグインを動かす互換代替システム** として `plugin_wasm.dll`（Rust `cdylib` + `wasmi`）を位置づけます。

```text
                [共通パッケージ: .wasm プラグイン + descript.txt]
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          ▼                                                       ▼
 [基準: nam WebView 側]                              [互換代替: SSP / ネイティブ側]
  WebView WASM ローダー                                 plugin_wasm.dll (Rust cdylib + wasmi)
   ├─ WebWorker + WebAssembly                            ├─ Win32 PLUGIN/2.0 ABI (load/request/unload)
   ├─ plugin.ts (raiseplugin / notifyplugin)             ├─ Shift_JIS ↔ UTF-8 境界変換
   └─ VFS (メモリ / IndexedDB)                           └─ VFS (プラグインフォルダ配下の公開)
```

---

## 2. 共通仕様（WebView 側と代替 DLL 側の統一契約）

### 2.1 WASM 側 C ABI（UTF-8 統一）

- `plugin_alloc(len: i32) -> i32`: 線形メモリ上のバッファ確保
- `plugin_free(ptr: i32, len: i32)`: 確保済みバッファの解放
- `plugin_load(dir_ptr: i32, dir_len: i32) -> i32`: プラグイン初期化（0 で成功）
- `plugin_request(req_ptr: i32, req_len: i32) -> i64`: `GET PLUGIN/2.0` / `NOTIFY PLUGIN/2.0` の UTF-8 文字列を受け取り、レスポンスの `(ptr << 32) | len` を返却
- `plugin_unload() -> i32`: 終了処理・リソース解放

### 2.2 パッケージ構成（`descript.txt` 互換）

```text
plugin/my_wasm_plugin/
  ├── descript.txt        # type,plugin / name,MyPlugin / filename,plugin_wasm.dll / wasm,plugin.wasm
  ├── plugin.wasm         # 共通 WASM プラグイン本体
  └── plugin_wasm.dll     # (SSP 配布時のみ同梱) 互換代替ローダー DLL
```

### 2.3 ホスト関数最小セット

| 区分 | ホスト関数（案） | 内容・制約 |
| :--- | :--- | :--- |
| **必須（共通）** | `host_log(level, ptr, len)` | デバッグ・エラーログ出力 |
| **必須（共通）** | `host_vfs_read` / `host_vfs_write` | プラグイン固有ディレクトリ配下のみに限定したファイル読み書き |
| **必須（共通）** | `host_now_ms()` | 現在時刻（UNIX エポック ms）の取得 |
| **任意（機能判定付き）** | `host_http_get(url_ptr, url_len)` | 許可ドメインへの HTTPS GET。未対応・非許可時はエラーコードを返しフォールバック |

---

## 3. PLUGIN WASM で「どこまでできるか」（適用範囲と限界）

### 3.1 できること（守備範囲）

1. **全ゴースト共通のロジック・状態管理**: 計算、暗号化、ミニゲーム、スタンプ帳や設定値の VFS 保存。
2. **イベント駆動のトーク・選択肢 UI**: `OnMenuExec` / `OnSecondChange` / `\![raiseplugin,...]` を受け取り、`\q[選択肢,...]` を含むさくらスクリプトを返して対話的に動作すること。
3. **ゴースト・プラグイン間連携**: `PLUGIN/2.0` の `Event:` / `Reference*:` ヘッダによるイベント送信。

### 3.2 難しいこと・対象外とする領域

| 課題領域 | 制約の理由 | 棲み分け方針 |
| :--- | :--- | :--- |
| **自由な独自 UI・専用ウィンドウ** | 返却値がさくらスクリプト文字列に限定され、HTML/CSS/Canvas の独自画面は作れない | WebExtension 式（JS/TS プラグイン）側の責務とする |
| **SHIORI 辞書内の同期戻り値** | `\![raiseplugin]` は非同期実行のため `FUNCTIONEX()` のように即値で分岐できない | 同期戻り値は SAORI 側の責務とし、PLUGIN 側は `OnResult` イベント返却で代替 |
| **常駐 WebSocket / 自律スレッド** | SSP 側の `plugin_wasm.dll` はベースウェアからの `request()` ポーリング駆動が基本 | 互換プラグインは `OnSecondChange` 等のイベント駆動モデルに統一する |
| **OS ネイティブ操作** | サンドボックスおよび Android 互換のため Win32 API・任意パスアクセスは不可 | 共通ホスト関数の範囲内に限定する |

### 3.3 権限（Capability）とサンドボックスのジレンマ

WASM ランタイムによる半標準化を「プラグイン（`plugin_wasm.dll`）」として実装する場合、権限設計において以下の本質的な制約が存在します。

1. **ホスト内部への操作権限がない**: `PLUGIN/2.0` はベースウェアへ `Script:` / `Event:` を返すだけの存在であり、サーフェス描画・バルーン UI・他ゴースト内部状態・ベースウェア設定を直接操作する権限を持たない。
2. **サンドボックスと実用性のジレンマ**: WASM 側のファイル・通信・OS 権限を厳格に絞ればできることが限定され、逆に `plugin_wasm.dll` 側で無制限にホスト API を開放すれば従来の Win32 DLL と変わらずサンドボックス化の意義が失われる。

したがって、プラグイン方式で半標準化できる対象は **「最小権限（計算・固有 VFS・さくらスクリプト応答・許可ドメイン限定 HTTP）で完結する範囲」** に割り切る必要があります。

---

## 4. 実装ロードマップ

| フェーズ | 内容 | 主な成果物 |
| :--- | :--- | :--- |
| **Phase 1: WebView 基準ローダー整備** | [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) を参考に `WasmPluginLoader` を実装し、[plugin.ts](../../../../../ui/ts/ghost/command-handler/plugin.ts) から実行可能にする | WebView 側 `WasmPluginLoader`、サンプル `.wasm` プラグイン |
| **Phase 2: `scan_plugins` メタデータ拡張** | [ext.rs](../../../../../src-tauri/src/commands/ext.rs) で `id` / `filename` / `wasm` を解析・返却し、[modal-plugin-explorer.ts](../../../../../ui/ts/ui/modal/modal-plugin-explorer.ts) と連携する | 拡張済み `PluginInfo`、プラグイン管理連携 |
| **Phase 3: 共通 Rust コア (`nam-wasm-loader`)** | `wasmi` を用いた共通 WASM プラグインローダークレートを新設し、共通 ABI・キャッシュ・VFS を実装する | `crates/nam-wasm-loader` + 単体テスト |
| **Phase 4: 互換代替 DLL (`plugin_wasm.dll`)** | `nam-wasm-loader` を `cdylib` 化し、Win32 PLUGIN/2.0 C ABI と Shift_JIS 変換を実装して SSP で動作検証する | `plugin_wasm.dll`、SSP 互換動作確認 |
