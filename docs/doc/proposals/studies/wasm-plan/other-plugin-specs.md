# その他の参考プラグイン規格（Helix / Extism / WIT / Zellij 等） (`other-plugin-specs.md`)

- **親目次**: [index.md](./index.md)
- **関連比較**: [reference-specs-comparison.md](./reference-specs-comparison.md)

## 1. 本ファイルの位置づけ

参考対象となり得るプラグイン規格は無数に存在するため、主軸の 3 規格（VSCode / Firefox Mobile WebExtension / Sakana Code）以外の候補は個別ファイルへ分割せず、本ファイルに集約して比較・教訓を記録します。

---

## 2. 参考規格一覧と Nanai への示唆

| 規格 / 事例 | アーキテクチャの特徴 | Nanai で参考にできる点 | 採用しない理由・注意点 |
| :--- | :--- | :--- | :--- |
| **Helix Editor** (Steel / WASM 検討) | 当初 WASM を検討後、Rust ネイティブ組込み Scheme（Steel）を採用 | 「重い WASM ランタイムや未成熟な複雑 ABI はバイナリ肥大・保守負債になる」という教訓。WASM 側は極小 ABI＋軽量 `wasmi` に絞るべき根拠 | 単一言語（Scheme）への統一は、WebView 側 JS/TS や既存伺か文化（SHIORI/SAORI）と共存する Nanai には合わない |
| **Extism** | 多言語 PDK ＋ Host SDK（`host_fn`、境界バイト列受け渡し、`allowed_hosts`） | WebView と Rust（`plugin_wasm.dll`）で共通 ABI・権限マニフェストを設計する際の最も近い実装リファレンス | `wasmtime` 中心の重い構成をそのまま載せず、思想のみ借りて軽量 ABI に落とし込む |
| **Zellij** | Rust 本体 ＋ WASM プラグイン（イベント購読とメッセージパイプのみ、描画は本体担当） | プラグインに直接描画させず、イベント応答・状態返却のみに徹する設計（Sakana Code 式＋さくらスクリプト応答と好相性） | ターミナルペイン固有のレイアウト概念は対象外 |
| **Obsidian / Raycast** | 軽量マニフェスト＋コマンド/パネル中心の限定 UI によりモバイル共通動作を実現 | Android 版でも破綻しない「UI 自由度の意図的な制限」の設計基準 | 独自エコシステム前提であり SSP 互換性はない |

---

## 3. Helix の事例から得る設計上の重要な判断基準

Helix が WASM を一時見送り Steel を選んだ最大の理由は、**「WASM ランタイムによるバイナリ肥大」「複雑な境界 ABI の保守コスト」「多言語分散によるエコシステム分断」** にあります。

Nanai ではこれに対する解として、役割を明確に 2 分割しています。

1. **WebView 側（ブラウザ標準 `WebAssembly` + JS/TS）**: ランタイム追加コストゼロで実行でき、HTML/CSS/JS が Helix の Steel に相当する柔軟なスクリプト層を担う。
2. **互換代替 DLL 側（`plugin_wasm.dll`）**: 複雑な型付き ABI（WIT 等）を避け、**UTF-8 の `PLUGIN/2.0` テキストを 1 本渡すだけの極小 C ABI** に徹することで、Helix が懸念した ABI 複雑化とバイナリ肥大を最小限に抑える。
