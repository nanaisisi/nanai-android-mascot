> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。設計方針・優先順位はオーナーユーザーと AI の協議に基づき整理されています。

# 3D シェル対応計画（既存ベースウェア・デスクトップマスコット参照）

- **ステータス**: 検討中（未決定）
- **位置づけ**: 伺か互換シェル（2D サーフィス）を 3D モデル（VRM 等）へ拡張するための技術方針・段階的実装計画
- **対象範囲**: `ui/ts/surface/`、`crates/nam-surface/`、ウィンドウ・当たり判定制御、Android 統合オーバーレイ
- **関連文書**:
  - [external-mascot-compat-plan.md](./external-mascot-compat-plan.md)
  - [gpu-acceleration-study.md](./gpu-acceleration-study.md)
  - [hit-test-transparency-improvement-study.md](./hit-test-transparency-improvement-study.md)
  - [shell-mouse-shiori-integration-study.md](./shell-mouse-shiori-integration-study.md)
  - [baseware-comparison-plan.md](../research/baseware-comparison-plan.md)
  - [all_desktopmascot.md](../research/all_desktopmascot.md)
  - [shiori-support-design.md](../../developer/architecture/shiori-support-design.md)
  - [android-unified-overlay.md](../../nam-spec/android-unified-overlay.md)

---

## 1. 目的と前提方針

本計画は、既存の伺か互換ベースウェアおよび近年の 3D デスクトップマスコットから得られる設計知見を **Nanai Android Mascot**（Tauri v2 + Rust/WASM + WebView + Android 統合オーバーレイ）へ統合し、**2D シェル互換性を維持したまま 3D シェル（主に VRM）へ対応する** ためのロードマップを定義します。

### 基本前提

1. **単一ゴースト・複数キャラクターモデルの維持**: [shiori-support-design.md](../../developer/architecture/shiori-support-design.md) で定めた「1 つの SHIORI インスタンスが `\0` / `\1` / `\p[N]` を駆動する」モデルをそのまま踏襲し、表現層のみ 2D / 3D を選択・混在可能にする。
2. **SHIORI と描画層の疎結合**: ゴースト側の会話ロジック（YAYA / 里々 / 華和梨等）を書き換えずに 3D モデルを動かせるよう、既存のさくらスクリプト（`\s[ID]` 等）およびマウスイベント（`OnMouseClick` / `OnMouseMove` 等）を 3D 表現へ橋渡しする。
3. **ウィンドウ・スナップ不変条件の遵守**: ワークスペース（`work_area()`）基準の初期配置、キャラ窓の境界クランプなし、スナップシステム、`#coord-popup`、`requestAnimationFrame` コアレスといった既存ウィンドウ制御の不変条件を 3D シェル時にも維持する。

---

## 2. 既存ベースウェア・デスクトップマスコットからの参照知見

| 分類 | 主な参考対象 | 特徴・仕組み | 本作へ取り入れる設計知見 |
| :--- | :--- | :--- | :--- |
| **伺か 3D 拡張** | **SSP + Uka3D** | SAORI / プラグイン / SSTP 経由で 3D モデルを描画し、SHIORI から制御する拡張構成 | SHIORI（ロジック）と 3D レンダラ（表現）の責務分離。`\s[ID]` や拡張コマンドによる表情・モーション指示。 |
| **Web ベースウェア** | **Ikagaka / Engawa** | ブラウザ・WebView 上での描画レイヤー抽象化と仮想 FS によるアセット解決 | WebView 内レンダラの 2D / 3D 切り替えインターフェース設計、VFS 経由での 3D アセット読込。 |
| **クロスプラットフォーム / Android 系** | **ninixw / areka / pono-droid** | マルチ OS ウィンドウ抽象化、Android オーバーレイ統合、モバイル省メモリ設計 | Windows マルチウィンドウと Android 統合オーバーレイ（[android-unified-overlay.md](../../nam-spec/android-unified-overlay.md)）の差異を吸収する描画抽象。 |
| **現代 3D デスクトップマスコット** | **Desktop Mate / VRM Mate / Mate Engine / uDesktopMascot / VPet** | VRM 0.x/1.0 標準採用、SpringBone、MToon、LookAt、リップシンク、ドラッグ/クリック反応、他ウィンドウ吸着 | VRM（glTF 2.0）を第一級フォーマットに据え、自動まばたき・視線追従・揺れ物物理・音声/文字送り連動リップシンクを標準装備する。 |

---

## 3. アーキテクチャ設計方針

### 3.1 描画基盤の段階的選定（[gpu-acceleration-study.md](./gpu-acceleration-study.md) との整合）

1. **第 1 段階（PoC〜実用主力）: WebView 内 WebGL2（Three.js + `@pixiv/three-vrm` 等）**
   - **選定理由**: VRM 0.x / 1.0 の主要仕様（MToon シェーダ、SpringBone 物理演算、Expression / BlendShape、LookAt、`.vrma` モーション）を、Windows（WebView2）および Android（Android WebView）の双方で追加のネイティブ 3D エンジン開発なしに動かせる。
   - **留意点**:
     - **透過ウィンドウの `premultipliedAlpha` 整合**: WebGL キャンバスを透過ウィンドウへ合成する際、半透明エッジの黒ずみ・白縁が生じない設定を初期検証で確定する。
     - **WebGL コンテキスト数上限への配慮**: ブラウザのコンテキスト上限（通常 8〜16 個）を回避するため、Android 統合オーバーレイでは単一 Canvas 内に `\0` / `\1` / `\p[N]` をまとめて描画する構成を基本とする。
2. **第 2 段階（中長期・ネイティブ移行時）: `wgpu` ハイブリッド構成（キャラ窓のみ `wgpu` Surface）**
   - 将来的にキャラ描画窓を `wgpu`（DX12 / Vulkan / `ANativeWindow`）へ移行する場合も視野に入れ、フロントエンド・バックエンド間の制御プロトコルは「表情・モーション・視線・リップシンク」等の **宣言的な状態指示** として定義し、描画実装を差し替え可能にしておく。

### 3.2 シェル定義・2D/3D 抽象境界

- **シェル種別判定**: `shell/<name>/descript.txt` の拡張キー（例: `nam.shell.type,vrm`）または `shell3d.json` マニフェストの有無により、2D パイプライン（[surface-compositor.ts](../../../../ui/ts/surface/surface-compositor.ts) / `crates/nam-surface/`）と 3D パイプラインを切り替える。
- **共通レンダラ抽象（TS 側インターフェース）**:
  - `loadShell(manifest)` / `dispose()`
  - `setSurface(surfaceId)`（2D では画像・SERIKO 切替、3D では表情・ポーズ・モーション切替）
  - `setLipSync(vowelOrWeight)`（バルーン文字送りと連動）
  - `setLookAt(screenPoint | null)`（カーソル追従）
  - `hitTest(x, y)`（当たり判定部位名の返却）
  - `getBalloonAnchor()`（バルーン追従用の基準座標返却）

### 3.3 伺かプロトコル・インタラクションとの接続

- **`\s[ID]` マッピング**: `shell3d.json`（または `surfaces3d.txt`）で、サーフィス ID ごとに以下の組み合わせを定義する。
  - 表情（Expression 名とウェイト）
  - アニメーション（`.vrma` / glTF クリップ、ループ有無、ブレンド時間）
  - カメラ / モデルオフセット・スケール（ウィンドウ枠へのフレーミング）
- **自動アイドル・リップシンク**:
  - 待機中の自動まばたき・呼吸モーション・SpringBone 更新をフレームループで実行。
  - さくらスクリプトの文字送りイベントに同期し、母音（`aa` / `ih` / `ou` / `ee` / `oh`）または口パクウェイトを駆動する。
- **当たり判定とクリックスルー**:
  - 2D の [alpha-hit-mask.ts](../../../../ui/ts/surface/interaction/alpha-hit-mask.ts) に代わる仕組みとして、3D メッシュ / ボーンコライダーへの **Raycast** を用いて `Head` / `Bust` 等の部位名を判定し、SHIORI へ `OnMouseClick` / `OnMouseMove` を発火する。
  - 透過領域のクリックスルー判定では毎フレームの `getImageData` リードバックを行わず、Raycast 結果や軽量バウンディング判定を活用する。
- **バルーン追従基準点**:
  - 3D モデルの頭部・口元ボーンのスクリーン投影座標（またはバウンディングボックス上端）を算出し、キャラ移動・アニメーション時のバルーン追従位置に反映する。

---

## 4. 段階的実装ロードマップ

| フェーズ | マイルストーン | 主な作業内容 | 完了条件（目安） |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **仕様・インターフェース設計** | `shell3d.json` スキーマ・`descript.txt` 拡張仕様・2D/3D 共通レンダラ抽象の定義、利用ライブラリ（Three.js / `@pixiv/three-vrm` 等）のライセンス確認 | 仕様書レビュー完了、`npm run verify:spec` パス |
| **Phase 1** | **PoC（単体 VRM 表示）** | WebGL2 による `\0` 単体 VRM 読込、透過背景の `premultipliedAlpha` 検証、SpringBone・自動まばたき・LookAt・ドラッグ移動/スナップ統合 | VRM モデルが透過ウィンドウ上で表示・ドラッグでき、既存スナップ・ポップアップ不変条件が維持される |
| **Phase 2** | **伺かプロトコル統合** | `\s[ID]` → 表情/モーション変換、文字送り連動リップシンク、3D Raycast 当たり判定 → SHIORI マウスイベント発火、3D 投影座標でのバルーン追従 | 既存 SHIORI（里々 / YAYA 等）の会話・サーフィス切替・触れ反応が 3D で動作する |
| **Phase 3** | **複数キャラ・Android 最適化** | `\1` / `\p[N]` 対応（単一 Canvas マルチアバター / マルチウィンドウ切替）、Android 統合オーバーレイ組み込み、非アクティブ時 FPS スロットリング・VRAM 解放制御 | Windows / Android 双方で複数キャラ表示と安定動作・省電力制御を確認 |
| **Phase 4** | **デスクトップマスコット拡張** | `.vrma` 等ユーザー持ち込みモーション対応、他ウィンドウ上端への吸着（座り込み等）、音声/AI 会話機能との連携 | ユーザー持ち込み VRM + モーションのカスタマイズ運用が可能 |

---

## 5. リスクと未決事項

| 項目 | リスク / 課題 | 対処方針案 |
| :--- | :--- | :--- |
| **APK / バイナリサイズ増** | Three.js + `@pixiv/three-vrm` 追加によるバンドルサイズ増加 | 動的インポート（3D シェル選択時のみロード）と Tree-shaking を徹底し、2D のみの利用時の初期ロード負荷を増やさない。 |
| **Android WebView の GPU 負荷・発熱** | 常駐オーバーレイで 60fps 描画し続けるとバッテリー消費・サーマルスロットリングを招く | 待機アイドル時は 15〜30fps へ動的スロットリングし、会話・ドラッグ・タップ時のみ 60fps へ引き上げる。 |
| **ライセンス・権利表記** | 導入ライブラリの OSS ライセンスおよびユーザー持ち込み VRM の利用規約 | Phase 0 で `credits-and-license.md` / 生成スクリプト（`npm run generate:licenses`）との整合を確認する。 |
| **2D/3D 混在ゴーストの扱い** | `\0` が 3D で `\1` が 2D、あるいはシェル切替時の状態引き継ぎ | キャラクター単位でレンダラを切り替えられる抽象設計とするが、初期実装では「シェル単位で 2D / 3D 統一」から着手する。 |
