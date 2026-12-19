# GPU アクセラレーション導入検討書

- **ステータス**: 検討中（未決定）
- **位置づけ**: 描画・合成パフォーマンス最適化方針（WebView GPU コンポジタ活用 / WebGL2 / `wgpu` 等の比較検討）
- **対象範囲**: `ui/ts/surface/`（サーフィス合成・SERIKO・バルーン描画・アルファヒットマスク）および `crates/nam-surface/`・Android オーバーレイ描画基盤
- **関連文書**:
  - [高負荷ゴースト互換・最適化検討書](./high-load-ghost-optimization-study.md)
  - [判定透過（クリックスルー / Alpha ヒットテスト）改善検討書](./hit-test-transparency-improvement-study.md)
  - [ネイティブアーキテクチャ検討書](../sensitive/native-architecture-study.md)

---

## 1. 検討の目的と結論（サマリー）

本ドキュメントは、`CLDSP2+` や `ssp_doom` のような高頻度描画ゴースト、および Android オーバーレイ環境での省電力・高フレームレート化を見据え、**GPU アクセラレーションをどの層に・どの方式で適用すべきか**を検討したものである。

結論は以下の通り。

1. **最優先は「WebView 標準の GPU コンポジタを阻害している CPU リードバックの排除」**:
   - 現在のサーフィス合成（`ui/ts/surface/surface-compositor.ts`）やバルーン画像読み込み（`ui/ts/core/actions/balloon-descript/assets.ts`）では、PNA アルファ合成・透過処理のために `getContext("2d", { willReadFrequently: true })` と `getImageData()` / `putImageData()` を利用している。
   - `willReadFrequently: true` はブラウザにソフトウェア（CPU）バックエンドの Canvas を選択させるため、GPU アクセラレーションの恩恵を自ら手放す構造になりやすい。
   - まずは **PNA / クロマキー適用を画像ロード時 1 回（Rust/WASM またはオフスクリーン処理）に閉じ込めて `ImageBitmap` キャッシュ化** し、毎フレームの描画は GPU バックエンドの Canvas 2D（`drawImage`）または CSS コンポジタに委ねるだけで、最小コストかつ最大のリターンが得られる。
2. **特殊合成・シェーダ用途には「WebGL2（フォールバック付き）」を将来候補とする**:
   - Canvas 2D の `globalCompositeOperation` では表現・速度面で不足する高度合成（加算・乗算・リアルタイム色調変更・大量レイヤー合成）が必要になった場合に限り、WebGL2 フラグメントシェーダの導入を検討する。WebGPU は Android WebView 等での互換性制約から現時点では見送る。
3. **`wgpu` は「ハイブリッド構成（キャラ窓 `wgpu` Surface + バルーン WebView）」として中長期候補に位置づける**:
   - WebView を全面廃止してすべてを `wgpu` で描く案は HTML/CSS バルーン・UI との両立コストが高く、逆にオフスクリーン `wgpu` で描いて WebView へ戻す案は CPU リードバック＋IPC 転送がボトルネックになるため採用しない。
   - 一方で、**キャラクター描画ウィンドウのみを `wgpu` Surface（Windows DX12/Vulkan、Android `ANativeWindow`）化し、バルーン・設定 UI は WebView を維持するハイブリッド構成**であれば、リードバックを完全に排除しつつ PNA・SERIKO・補間制御を GPU シェーダで完結できるため、ネイティブ描画移行トラックにおける有力候補となる。

---

## 2. 現在の描画パイプラインとボトルネック分析

| 処理フェーズ | 現在の実装箇所 | 実行主体（現状） | GPU アクセラレーション上の課題 |
| :--- | :--- | :--- | :--- |
| PNA アルファ合成 / クロマキー透過 | `ui/ts/surface/surface-compositor.ts`, `balloon-descript/assets.ts` | JS + Canvas 2D (`willReadFrequently: true`, `getImageData`) | CPU ピクセルループおよび GPU⇔CPU メモリ転送が発生しやすい |
| サーフィスレイヤー合成 | `crates/nam-surface/src/compositor/` / `surface-render.ts` | Rust/WASM 32-bit RGBA 合成・Canvas 2D | 毎フレームのピクセル転送や再合成が増えると CPU/メモリ帯域を消費 |
| キャラ・バルーン最終表示 | WebView2 (Windows) / WKWebView (macOS) / Android WebView | OS / WebView GPU コンポジタ | 最終表示自体は GPU 合成だが、前段の Canvas が CPU だと転送コストが残る |
| 当たり判定用アルファマスク | `ui/ts/surface/interaction/alpha-hit-mask.ts`, `character.ts`, `drag/snap.ts` | Canvas 2D `getImageData()` | 描画用 Canvas と共用すると GPU パイプラインをストールさせる要因になる |

---

## 3. 方式別の比較検討

| 方式 | 概要 | 長所 | 短所 / リスク | 評価 |
| :--- | :--- | :--- | :--- | :--- |
| **案 A: ロード時前処理キャッシュ + GPU Canvas 2D / CSS 合成** | PNA/透過処理やデコードをロード時 1 回に集約して `ImageBitmap` キャッシュ化し、描画用 Canvas から `willReadFrequently` と `getImageData` を排除する | 既存 WebView の GPU アクセラレーションをそのまま最大限活用でき、Windows / macOS / Android すべてで安定動作する。追加依存・バイナリ増なし | ピクセル単位の動的シェーダ効果（リアルタイムぼかしや複雑ブレンド）は Canvas 2D 機能の範囲に限定される | **推奨（第 1 段階）** |
| **案 B: WebGL2 サーフィスレンダラ（Canvas 2D フォールバック付き）** | サーフィス合成専用 Canvas に WebGL2 を用い、シェーダで複数レイヤー・ブレンド・拡大補間を一括処理する | 大量レイヤー合成・`multiply` / `add` 等のブレンドモード・補間制御（ニアレスト/バイリニア）を GPU 上で高速実行できる | 透過ウィンドウ上の WebGL `premultipliedAlpha` 整合性やコンテキストロスト（`webglcontextlost`）対策、モバイル端末でのコンテキスト数上限管理が必要 | **将来候補（第 2 段階・必要時）** |
| **案 C: WebGPU 導入** | 次世代 WebGPU API を用いて描画・コンピュートシェーダを実行する | 最新の GPU パイプライン・コンピュートシェーダを利用できる | Android WebView や一部環境でのサポートが未成熟・不安定であり、起動・初期化オーバーヘッドも大きい | **見送り** |
| **案 D: Rust `wgpu` によるオフスクリーン合成（WebView 戻し）** | `src-tauri` 側で `wgpu` を使いサーフィス合成し、結果をフロントエンドへ渡す | Rust 側で GPU 合成を完結できる | WebView へ渡すために GPU→CPU リードバックと IPC 転送が必須となり、転送コストで相殺される。APK/バイナリサイズも大きく増加 | **不採用** |
| **案 E: `wgpu` ハイブリッド構成（キャラ窓のみ `wgpu` Surface）** | キャラ描画ウィンドウのみ `wgpu`（DX12/Vulkan/GLES）へ直接描画し、バルーン・設定 UI は WebView を維持する | 画像の CPU リードバックと IPC 転送を完全にゼロ化でき、PNA・SERIKO・拡大補間を GPU シェーダで完結できる。Android `ANativeWindow` オーバーレイとも親和性が高い | `wgpu` / `naga` によるバイナリ・APK サイズ増、透過スワップチェーン（`CompositeAlphaMode`）や Android ドライバ差異の検証、ウィンドウ同期管理が必要 | **中長期候補（ネイティブ描画移行時）** |
| **案 F: Rust `wgpu` による全ウィンドウ直接描画** | WebView を全廃し、バルーンや設定 UI も含めて `wgpu` で直接描画する | WebView 境界コストを完全に排除できる | バルーンの HTML/CSS リッチテキスト・フォント描画・設定モーダル・DevTools 等をすべて自前実装する必要があり非現実的 | **不採用** |

---

## 4. 透過ウィンドウ・Android 環境特有の注意点

- **透過ウィンドウと `premultipliedAlpha`**:
  - デスクトップの透明ウィンドウ（WebView2 等）上で WebGL コンテキストを使用する場合、アルファ合成の前提（Premultiplied vs Straight）がズレると半透明エッジに黒ずみや白縁が発生しやすい。Canvas 2D + `ImageBitmap` であればブラウザ側のコンポジタが透過ウィンドウ仕様と整合しやすい。
- **WebGL コンテキスト数制限**:
  - マルチキャラクター（`\p[0]`, `\p[1]`, `\p[2]...`）ごとに別ウィンドウまたは別 Canvas で WebGL コンテキストを大量生成すると、ブラウザの上限（通常 8〜16 個程度）に達して古いコンテキストが破棄されるリスクがある。導入する場合は共有オフスクリーン合成またはコンテキスト数制御が必須となる。
- **Android オーバーレイでの省電力・熱制約**:
  - 常駐マスコットとしてバックグラウンドに近い形で動作する Android オーバーレイでは、常時 60fps で GPU を回し続けるよりも、静止時は描画を完全に止め、アニメーション発生時のみ `requestAnimationFrame` で差分描画する設計（イベント駆動コアレス）がバッテリー・発熱面で重要になる。

---

## 5. 段階的導入ロードマップ（提案）

### フェーズ 1: GPU コンポジタ阻害要因の解消（短期・高優先度）

1. **描画経路とヒットテスト経路の完全分離**:
   - `alpha-hit-mask.ts` 等が使う `getImageData()` は専用の軽量オフスクリーン経路（または Rust/WASM 側キャッシュ）へ閉じ込め、表示用 Canvas から `getImageData()` / `willReadFrequently: true` を排除する。
2. **デコード・PNA 処理の前倒しと `ImageBitmap` キャッシュ**:
   - PNA マスク適用やクロマキー透過を画像ロード時に 1 度だけ行い、`createImageBitmap()` による GPU テクスチャ化しやすいオブジェクトとして LRU キャッシュする。
3. **補間モード制御（`imageSmoothingEnabled` / `image-rendering: pixelated`）**:
   - `ssp_doom` 等の低解像度ドット拡大表示時に GPU 補間コストとボケを抑える切り替えを標準化する。

### フェーズ 2: WebGL2 合成パスまたは `wgpu` ハイブリッドの検討（中〜長期）

1. **WebView 延長線上の場合（WebGL2 合成パス）**:
   - フェーズ 1 適用後でも高負荷ゴースト（数十レイヤー合成・特殊ブレンド多用）でフレームドロップが確認された場合に、WebGL2 フラグメントシェーダによるオフスクリーン合成パスをオプトイン検証する（`webglcontextlost` 対策と Canvas 2D フォールバック必須）。
2. **ネイティブ描画移行を選択する場合（`wgpu` ハイブリッド構成）**:
   - `crates/nam-surface` のサーフィス合成仕様（PNA・SERIKO レイヤー・補間モード）を共通描画コマンドとして抽象化し、WebView を介さずキャラ窓の `wgpu` Surface（デスクトップ透過ウィンドウ / Android オーバーレイ `ANativeWindow`）へ直接描画する。
   - バルーン・メニュー・設定 UI は引き続き WebView 側で担当し、ヒットテスト用アルファマスクは描画とは独立した軽量キャッシュから参照する。

### SIMD / SIMT の役割分担（CPU データ並列と GPU 並列の併用）

- **SIMD（CPU / WASM 側データ並列）**: `crates/nam-surface` や `crates/nam-wasm` で行う PNA アルファマスク適用・クロマキー透過・RGBA ブレンド・1-bit アルファヒットマスク構築などの前処理・CPU フォールバック経路は、x86（SSE / AVX2）・ARM（NEON）・WASM SIMD128 によるベクトル演算で高速化する。環境差異や GPU コンテキストロストの影響を受けにくく、ロード時前処理や軽量ヒットテスト経路との相性が高い。
- **SIMT（GPU 側並列シェーダ）**: 多層 SERIKO 合成・特殊ブレンド（`interpolate` / `reduce` / `asis` 等）・高頻度フレーム描画は、WebGL2 フラグメントシェーダまたは WebGPU / `wgpu` シェーダによる SIMT 並列処理でオフロードする。
- **非同期処理（`#357`）との連携**: ファイル読込・デコードは I/O 並列（`tokio`）、バッチ単位の前処理はスレッド並列（`spawn_blocking` / `rayon`）＋ SIMD、最終合成・表示は GPU コンポジタ／SIMT へ振り分けることで、UI スレッドおよび非同期ワーカーの詰まりを防ぐ。
- **階層型ハイブリッド多コア指向と PC／スマホ性能差への適応**: 主軸ターゲットは階層型ハイブリッド多コア（Windows の Intel P+E コア／Android の big.LITTLE）を想定した多コア指向とし、省電力コア待ち（straggler）を避けやすいタスク粒度で並列化する。ただし PC とスマホでは単コア性能・GPU 帯域・発熱／バッテリー制約の基本性能が大きく異なり、低性能機や 3D V-Cache のような少数精鋭型も存在するため、特定構成向けに尖らせた最適化自体を制限しない一方、基本の無駄削減（CPU↔GPU リードバック排除・キャッシュ局所性確保）と安全なフォールバック（小規模時の単スレッド＋SIMD 等）を土台にし、並列度上限や SIMT シェーダへの切替閾値は PC／スマホ別に調整可能として共存させる。
