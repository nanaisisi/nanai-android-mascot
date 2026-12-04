# 高負荷ゴースト互換・最適化検討書（`CLDSP2+` / `ssp_doom` 目標）

## 1. 目的とベンチマーク対象

近年の SSP 向け高負荷ゴーストである **`CLDSP2+`** および **`ssp_doom`（伺か DOOM）** を長期の互換・性能ベンチマーク目標に据え、SSP の最適化手法を踏まえた `nanai-android-mascot`（Rust + WASM + Tauri WebView）側のボトルネック解消方針を整理する。

また、こうした先端・高負荷ゴーストの登場を機に **SSP 本体側でも描画・サウンド・スクリプト制御の最適化や機能拡張が継続的にアップデートされる** ため、単に現行仕様へ合わせるだけでなく、`docs/ukadoc-spec` / `docs/ukadoc-ssp` の更新追従（`npm run verify:spec` の差分検出を含む）とセットで最新動向を取り込むことを前提とする。

| ベンチマーク対象 | 主な負荷特性 | 重点的に要求されるランタイム能力 |
| :--- | :--- | :--- |
| `CLDSP2+`（FMDSP 風サウンドプレイヤー） | 連続音声再生、イコライザ／スペクトラム高頻度描画、同期タイマー、システムプロパティ連続取得 | サウンド制御・再生位置／スペクトラム取得、軽量サーフィス更新、CPU/メモリ等プロパティ高速応答 |
| `ssp_doom`（YAYA / SHIORI 製 DOOM 移植） | 7〜15+ FPS のゲームループ、低解像度フレーム連続切替、別スコープでのステータスバー描画、連続キー／マウス入力、BGM+SE 多重再生 | 高頻度 SHIORI 往復の低遅延化、画像デコード／描画転送のゼロコピー化、補間なし高速拡大描画 |

---

## 2. SSP の最適化アプローチと NAM への適用方針

### 2.1 描画・サーフィス最適化

SSP では「定義なしサーフィスの読み飛ばし」「SERIKO Move 抑制」「拡大／縮小時の補間処理切り替え」「ゴースト／サーフィスキャッシュ制御」などで描画負荷を抑えている。NAM では WebView / Tauri 境界の転送コストが支配的になりやすいため、以下を段階的に導入する。

1. **画像デコード・転送経路の軽量化**:
   - 毎フレームの `base64` DataURL 生成・文字列 IPC 転送を避け、カスタムプロトコル／`ArrayBuffer`／`ImageBitmap` ベースのバイナリ転送および LRU キャッシュヒット率向上を図る。
   - BMP / PNG / PNA のデコード結果をメモリキャッシュし、同一フレーム・同一パーツの再デコードを抑制する。
2. **差分描画とフレームコアレス**:
   - `requestAnimationFrame` 単位での描画コアレスを徹底し、1 フレーム内の連続 `\s[...]` / `\i[...]` 更新で不要な中間 DOM 書き換え・レイアウト再計算を起こさない。
   - 複数スコープ（`sakura` / `kero` / `\p[2]` 以降のステータスバー等）の更新を独立させ、無関係なウィンドウの再描画を誘発しない。
3. **低解像度ドット表現の補間制御**:
   - `ssp_doom` のような低解像度拡大表示（例: 160×100）向けに、`image-rendering: pixelated`（ニアレストネイバー）切り替えオプションを用意し、負荷軽減と視認性を両立する。

### 2.2 SHIORI / SAORI / IPC 往復の低遅延化

1. **32bit / 64bit SHIORI 呼び出しオーバーヘッド削減**:
   - 64bit ネイティブ DLL 直接呼び出しを優先し、32bit `shiori-host32` 経由の stdin/stdout パイプ通信でも不要な文字列コピー・デバッグログ出力（`NANAI_SHIORI_HOST_DEBUG` 無効時は無出力）を排除する。
2. **高頻度イベントと IPC キュー制御**:
   - `\![timerraise]`・`\![raise]`・`OnKeyPress`・`OnKeyUp`・`OnMouseMove` が毎秒十数回以上連続しても、フロントエンドの IPC キューやイベントループを詰まらせない非ブロッキング実行を維持する。
   - `system.cpu` / `system.memory` 等の動的プロパティは短い TTL キャッシュまたは一括取得で OS 問い合わせコストを抑える。
3. **診断・スクリプトログの負荷分離**:
   - スクリプトログは空応答（`204` 等）を記録せず、ログモーダル非表示時は DOM 更新を行わない。

### 2.3 サウンド拡張・同期機能

1. **`\![sound,...]` 拡張の完全化**:
   - `play` / `stop` / `pause` / `resume` / `seek` / `volume` / ループ指定および BGM＋複数効果音の多重再生、再生終了イベント（`OnSoundStop`）を安定実装する。
2. **音声デコードキャッシュと解析連携**:
   - 繰り返し鳴る効果音（DOOM のショット音・UI クリック音等）は Web Audio API の `AudioBuffer` 等でデコード済みキャッシュを保持し、発音遅延をなくす。
   - `CLDSP2+` のスペクトラムアナライザ／再生時間同期に向けて、`AnalyserNode` 相当の周波数帯域データや精密再生位置の取得経路を検討する。

---

## 3. 計測指標と段階的進め方

- **計測指標**: 1 フレームあたりの SHIORI 応答時間（ms）、サーフィス更新 IPC レイテンシ（ms）、メモリ増加量（GC スパイク有無）、実効 FPS。
- **適用トラック**: [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md) の Phase 6 長期トラックおよびキャッシュ／TS-WASM 境界見直し（[cache-system-reassessment.md](../sensitive/cache-system-reassessment.md), [native-architecture-study.md](../sensitive/native-architecture-study.md)）と連動して段階的に進める。
