# SAORI WASM でどこまでできるか (`saori-wasm-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連実装**:
  - [saori.rs](../../../../../src-tauri/src/shiori/saori.rs)
  - [mod.rs](../../../../../crates/nam-engine/src/saori/mod.rs)
- **関連仕様**: [saori（外部呼出しモジュール）の代替戦略.md](../../../nam-spec/shiori-script/plugin-and-shiori-fallback-spec/saori（外部呼出しモジュール）の代替戦略.md)

## 1. 現状の実装基盤

Nanai の SAORI 実行は [saori.rs](../../../../../src-tauri/src/shiori/saori.rs)（`execute_saori_core`）および [mod.rs](../../../../../crates/nam-engine/src/saori/mod.rs)（`SaoriRouter`）で階層化されています。

1. **内蔵・互換シム (`SaoriRouter`)**: `internal_*`（暗号化・乱数・日時・テキスト・JWT 等）および `ssu`, `calc`, `string`, `httpc`, `saori_ip` 等の定番 SAORI を Rust でネイティブエミュレート。
2. **ネイティブ DLL フォールバック**: 非 Android 環境のみ `execute_native_dll` で Win32 DLL / `.so` をロード。
3. **安全スタブ**: 未知の SAORI 呼び出し時もクラッシュさせずスタブ応答を返却。

---

## 2. SAORI WASM で「できること」

SAORI/1.0 は SHIORI から `FUNCTIONEX("xxx.dll", arg0, ...)` で**同期的に値を受け取る**用途に特化しています。

1. **純粋計算・データ変換系 SAORI の完全移植**
   - 数式評価、暗号化/ハッシュ、正規表現、形態素解析、文字列加工、ボードゲーム AI 思考ルーチンなど、CPU とメモリだけで完結する SAORI は `.wasm` 化で 100% 再現可能です。
2. **VFS 内のデータ参照**
   - 辞書データや設定ファイルを読み込むタイプの SAORI も、ホストから許可ディレクトリを VFS として渡せば動作します。
3. **SSP 互換の維持**
   - ゴースト同梱の `saori/my_calc.wasm` に対し、Nanai は内蔵 WASM ランタイムで直接実行し、SSP 向けには `saori_wasm.dll`（ローダー）経由で実行する構成が理論上可能です。

---

## 3. 限界と制約（どこまでできるか）

| 分類 | 代表的な SAORI の例 | WASM 化可否 | 理由 |
| :--- | :--- | :---: | :--- |
| **計算・テキスト・ロジック系** | `ssu`, `calc`, `regex`, 自作ゲームロジック | **◎ 可能** | OS 非依存で線形メモリ内の処理のみで完結するため |
| **システム情報・クリップボード系** | `cpuusage`, `clipcopy`, `saori_ip` | **△ ホスト委譲のみ** | WASM 単体では取得不可。`SaoriEnv` 等のホスト関数または既存シムで代替する方が高速・安全 |
| **OS UI / ウィンドウ操作系** | IME 制御、他アプリウィンドウ操作、タスクトレイ | **× 不可** | Win32 API（HWND / フック等）に強く依存するため WASM サンドボックス外 |
| **ハードウェア / 音声直叩き系** | `mciaudio` 等（DirectShow / WinMM 依存） | **× 不可** | ホスト側の音声再生機能・さくらスクリプト（`\![sound,...]`）へ置き換えが必要 |
| **非公開バイナリ SAORI DLL** | ソースコードが現存しない古い DLL | **× 不可** | 再コンパイルできないため、内蔵互換シム（`SaoriRouter`）でのエミュレートが現実的 |

---

## 4. 結論（内蔵シム vs SAORI WASM）

- **定番の汎用 SAORI** は、すでに [mod.rs](../../../../../crates/nam-engine/src/saori/mod.rs) の `SaoriRouter` による Rust 内蔵シムが最速かつ確実です。
- **SAORI WASM が活きるのは「ゴースト作者が独自に書いた計算・ゲームロジック系 SAORI」を Android へ持ち込みたいケース** であり、OS 依存 SAORI まで無理に WASM 化しない線引きが適切です。
