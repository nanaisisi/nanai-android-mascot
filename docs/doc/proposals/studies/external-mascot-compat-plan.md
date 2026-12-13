> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。設計方針・外部リポジトリ分離前提はオーナーユーザーと AI の協議に基づき整理されています。

# 既存デスクトップマスコット等への互換システム提供計画（外部リポジトリ前提）

- **ステータス**: 検討中（未決定）
- **位置づけ**: 既存デスクトップマスコットおよび他ベースウェアとの双方向互換システムを、Nanai Android Mascot 本体とは独立した **外部リポジトリ** として設計・提供するための計画
- **対象範囲**: 外部互換リポジトリ構成、共通プロトコル・スキーマ、3D シェルレンダラ、SHIORI/さくらスクリプトブリッジ、アセット相互変換アダプタ、Nanai 本体との連携境界
- **関連文書**:
  - [3d-shell-support-plan.md](./3d-shell-support-plan.md)
  - [baseware-comparison-plan.md](../research/baseware-comparison-plan.md)
  - [all_desktopmascot.md](../research/all_desktopmascot.md)
  - [shiori-support-design.md](../../developer/architecture/shiori-support-design.md)
  - [gpu-acceleration-study.md](./gpu-acceleration-study.md)

---

## 1. 目的と外部リポジトリ分離の前提

本計画は、[3d-shell-support-plan.md](./3d-shell-support-plan.md) で整理した 3D シェルおよびデスクトップマスコット互換の仕組みを、Nanai Android Mascot 本体に抱え込むのではなく、**独立した外部リポジトリとして構築・提供する** 方針を定義します。

### 外部リポジトリとして作成する主な理由

1. **本体との責務・依存関係の分離**: Three.js / `@pixiv/three-vrm` や他エンジン向け SDK（Unity / C# / Godot 等）、変換ツール群の依存を Nanai 本体のビルド・バイナリ・Android APK サイズから切り離せる。
2. **既存デスクトップマスコット・他ベースウェアからの再利用性**: `nanai-android-mascot` 専用に閉じず、既存の 3D デスクトップマスコット（`uDesktopMascot` / `Mate Engine` / `VPet` 等）や他伺かベースウェア（`SSP` / `ninixw` / `Ikagaka` / `Engawa` 等）からも独立して導入できる。
3. **ライセンス・配布境界の明確化**: 3D 関連ライブラリや外部マスコット形式アダプタのライセンス管理を外部リポジトリ側に集約し、Nanai 本体のライセンス・ストア配布規約への影響を最小化できる。

---

## 2. 互換システムが提供する 3 つの柱

| 柱 | 役割 | 主なターゲット | 実現方式のイメージ |
| :--- | :--- | :--- | :--- |
| **A. 共通コントラクト・スキーマ層** | 2D/3D シェル制御とイベント通知の共通言語 | 全連携先（Nanai / 既存マスコット / 他ベースウェア） | 宣言的マニフェスト（`shell3d.json` 相当）＋ WebSocket / SSTP 拡張 / JSON-RPC による状態同期仕様 |
| **B. 伺か互換ブリッジ（`shiori-bridge`）** | 既存デスクトップマスコット上で伺かゴースト（SHIORI / さくらスクリプト）を動かす | `uDesktopMascot` / `Mate Engine` / `VPet` / 独自 Unity・Godot 製マスコット | ローカルデーモン（サイドカー）または WASM/FFI ライブラリとして SHIORI 実行・さくらスクリプト解析を提供し、表現命令だけをマスコット側へ渡す |
| **C. 3D レンダラ・アセット変換アダプタ** | 既存マスコット資産や VRM を伺かベースウェアで動かせるようにする | Nanai Android Mascot / `SSP`（SAORI・PLUGIN 経由）/ Web 系ベースウェア | WebGL2 汎用 VRM レンダラ（`renderer-web`）および既存マスコット形式（VRM + 音声 + モーション設定）→ 3D シェル互換変換ツール |

---

## 3. 想定する外部リポジトリ構成案

1 つの外部リポジトリ（または機能別パッケージ群）として、以下のレイヤー分割を想定します。

| ディレクトリ / パッケージ | 責務 | 備考 |
| :--- | :--- | :--- |
| `spec/` | 共通スキーマ定義（`shell3d.json`、表情・モーション・当たり判定・リップシンク制御メッセージ） | Nanai 側仕様とも整合させる単一の情報源 |
| `packages/renderer-web/` | WebGL2（Three.js + `@pixiv/three-vrm`）ベースの汎用 VRM シェルレンダラ | `premultipliedAlpha` 透過対応、SpringBone、自動まばたき、LookAt、Raycast 当たり判定を内包 |
| `packages/shiori-bridge/` | 外部マスコット向けの SHIORI 実行・さくらスクリプトパーサ・イベントディスパッチャ | WebSocket / SSTP 互換エンドポイントを提供し、非伺かアプリからゴーストを利用可能にする |
| `packages/importers/` | 既存デスクトップマスコットのモデル・ボイス・モーション設定を 3D シェル定義へ変換・解決 | VRM / `.vrma` / 音声ファイルのマッピング生成 |
| `adapters/` | 各環境向けの薄い接続アダプタ（`nanai-tauri` / `ssp-plugin` / `unity-cs` / `godot` 等） | 本体側への侵入を最小限に抑えるためのグルーコード |

---

## 4. 対象別・双方向互換シナリオ

### 4.1 既存デスクトップマスコット側へ「伺か互換」を提供する場合

- **課題**: 多くの 3D デスクトップマスコットはモデル表示・物理・単発ボイス再生に強い一方、長期的な会話状態管理・豊富なイベントフック・既存ゴースト資産（YAYA / 里々 / 華和梨）を持たない。
- **互換アプローチ**:
  1. 外部リポジトリの `shiori-bridge` がゴースト（SHIORI）をロードし、さくらスクリプトを解釈して「発話テキスト」「サーフィス/表情 ID（`\s[ID]`）」「リップシンク母音列」へ正規化する。
  2. マスコット側の `adapters/` がそれを受け取り、自前の 3D モデル（VRM 等）と吹き出し UI へ反映する。
  3. マスコット側のクリック・撫で・ドラッグ等を Raycast で検出し、`OnMouseClick` / `OnMouseMove` として `shiori-bridge` へ返す。

### 4.2 Nanai Android Mascot / 既存ベースウェア側へ「3D マスコット互換」を提供する場合

- **課題**: 伺かベースウェアは SHIORI・バルーン・イベント体系が成熟している一方、VRM 等の 3D モデルや現代的な物理・モーション表現をそのまま読み込めない。
- **互換アプローチ**:
  1. 外部リポジトリの `packages/importers/`（または VFS アダプタ）が、既存マスコット用フォルダ構成や VRM + `.vrma` を `shell3d.json` ベースの 3D シェルとして解釈可能にする。
  2. Nanai 側（WebView）は `packages/renderer-web/` をオプショナルモジュール（または外部プラグイン）として読み込み、2D サーフィスと同じ抽象インターフェース越しに 3D 描画する。
  3. `SSP` 等の他ベースウェア向けには、`adapters/ssp-plugin/`（SAORI / PLUGIN / SSTP 連携）経由で外部レンダラウィンドウを同期させる道も残す。

---

## 5. Nanai Android Mascot 本体との連携境界

Nanai 本体の安定性・保守性・Android 配布制約を守るため、本体と外部リポジトリの境界を次のように設計します。

- **境界 1（オプショナル導入）**: Nanai 本体の 2D ゴースト基本機能は外部リポジトリに依存せず単独でビルド・動作する。3D シェル機能は設定またはプラグイン/パッケージ経由で有効化する。
- **境界 2（宣言的コマンド同期）**: Nanai のキャラクターウィンドウ制御（`work_area()` 基準配置、スナップ、`#coord-popup`、`requestAnimationFrame` コアレス）はすべて Nanai 本体が保持し、外部レンダラには「モデル描画・表情・モーション・ヒットテスト・アンカー座標算出」のみを委譲する。
- **境界 3（Android 制約への配慮）**: Android 版ではローカルプロセス常駐（サイドカー）や動的コードダウンロード（Google Play DCL 規約）が制限されるため、Android 向けは WebView 内の `renderer-web`＋許可されたアセット読込経路のみを使用する。

---

## 6. 段階的ロードマップ

| フェーズ | マイルストーン | 主な作業内容 | 完了条件（目安） |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **外部リポジトリ立ち上げ・仕様策定** | 外部リポジトリ作成、ライセンス選定、`spec/`（`shell3d.json` およびイベントブリッジプロトコル）の初版定義 | スキーマ・プロトコル仕様確定、Nanai 側関連文書との突合完了 |
| **Phase 1** | **汎用 Web 3D レンダラ + Nanai 連携 PoC** | `packages/renderer-web` で単体 VRM 表示（透過・SpringBone・LookAt・リップシンク）を実装し、Nanai キャラ窓で動作確認 | Nanai 側の 2D/3D 切り替え境界が破綻なく動作 |
| **Phase 2** | **外部マスコット向け SHIORI ブリッジ** | `packages/shiori-bridge` を構築し、WebSocket / SSTP 経由で外部 3D アプリ（1〜2 種のサンプルまたは既存 OSS マスコット）から SHIORI 会話を駆動 | 外部マスコット上からゴーストの発話・表情切替・クリック反応が動作 |
| **Phase 3** | **変換アダプタ・他ベースウェア展開** | `packages/importers` による既存マスコット資産の取り込み対応、SSP 等他ベースウェア向けアダプタの検証 | 既存マスコット資産の相互運用および複数環境での動作確認 |
