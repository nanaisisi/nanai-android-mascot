# Firefox Mobile / WebExtension 規格をどこまで参考にできるか (`firefox-webextension-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連比較**: [reference-specs-comparison.md](./reference-specs-comparison.md)
- **関連仕様**: [javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md](../../../nam-spec/platform/wasm-and-plugin-extensibility/javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md)

## 1. 概要

Firefox Mobile の WebExtension（Manifest V2/V3）は、モバイル端末（Android）上でサードパーティ拡張を安全・省電力に動かす実証済みモデルです。Nanai の JS/TS 拡張および WASM サンドボックスの権限設計において最も近い参考規格となります。

---

## 2. 参考にできる点（取り入れるべき設計）

| 要素 | Firefox Mobile / WebExtension での仕組み | Nanai での適用方法 |
| :--- | :--- | :--- |
| **明示的権限モデル (`permissions`)** | `manifest.json` に必要権限（通信先ドメイン・ストレージ等）を宣言し、未許可 API を遮断 | `plugin.json` や WASM マニフェストで `network:fetch` や VFS 権限を宣言させ、未許可のホスト関数呼び出しを拒否する |
| **イベント駆動の省電力ライフサイクル** | Background Script / Service Worker をイベント時のみ動かし、アイドル時は停止 | Android のバックグラウンド制限に合わせ、常時ポーリングを避けてイベント発火時のみ Worker / WASM を動かす |
| **メッセージパッシング通信** | `runtime.sendMessage` のような JSON / 構造化データの非同期メッセージ交換 | UI（メインスレッド）とプラグイン（Worker / Rust）間を疎結合な非同期メッセージで接続する |
| **隔離ストレージ (`storage.local`)** | 拡張ごとに分離された Key-Value / 仮想ストレージを提供 | プラグイン固有の VFS / IndexedDB 領域のみを読み書き可能にし、他プラグインやゴーストへの干渉を防ぐ |

---

## 3. 参考にできない点・限界（取り入れない設計）

1. **ブラウザ・タブ前提の API 体系**
   - `browser.tabs`・`webRequest`・Web ページへの Content Script 注入といった仕組みはブラウザ固有であり、マスコットアプリには対応概念がありません（対象はキャラクター・バルーン・メニューに置き換わります）。
2. **Service Worker の厳格な強制終了モデル**
   - MV3 のように数分で Worker を強制破棄するルールを厳格適用すると、ゴーストと連携して状態を保持し続けるプラグインの体感と噛み合わない場面が出ます（VFS への状態退避が必須になります）。
3. **既存伺か文化（SSP）との非互換**
   - WebExtension 式の JS API（`PluginContext`）を使う拡張は SSP では動かず、Nanai 独自の拡張フォーマットになります。

---

## 4. 結論

Firefox Mobile / WebExtension 規格は **「Android 上での権限管理・Worker 隔離・UI 拡張（JS/TS プラグイン）」の基準として最大限に採用** できます。一方で、SSP 互換を重視する軽量プラグイン領域はさくらコード式へ切り分ける必要があります。
