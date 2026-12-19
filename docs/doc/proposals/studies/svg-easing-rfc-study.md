# SVG Easing / キーフレーム仕様（areka 案）対応検討書（`#347`）

> **ステータス**: 長期待機（`#347` — `v0.3.0` 対象外。`surfaces.txt` パーサ・描画方式・台本仕様の整理後に段階的検討）

## 1. 概要

本検討書では、SVG アニメーションにおけるイージング表現（W3C SVG Animations / SMIL の `calcMode="spline"`・`keySplines`、CSS Easing、SVG `offset-path`、および `#350`・`#346` と連なる Qwen-SVG `CodeVideo` 等のアニメーション SVG）と、ekicyou 氏による areka 向けアニメーション（イージング・キーフレーム）仕様案「キーフレームの文法」について、`nanai-android-mascot` での対応方針・技術的論点・長期タスクとしての位置づけを整理します。

---

## 2. 参照規格・RFC / 提案リンク

- **areka アニメーション（イージング・キーフレーム）仕様関連投稿**: [ukadon.shillest.net/@ekicyou/117772286302134911](https://ukadon.shillest.net/@ekicyou/117772286302134911)
- **キーフレームの文法（第 19 版・2026-12-12）**: [Claude Artifact](https://claude.ai/artifact/6SEKXjNJijp8SbxhVwTHgy)
- **W3C SVG Animations Level 2（`svgwg.org`）**: [SVG Animations Level 2](https://svgwg.org/specs/animations/)
- **CSS Easing Functions（`cubic-bezier()` / `linear()` 等）**: [CSS Easing Functions Level 1 / 2 (W3C)](https://www.w3.org/TR/css-easing-1/)

---

## 3. 「キーフレームの文法（第 19 版）」の要点

同仕様は `surfaces.txt` に名前付きの値の動きを定義し、シェル要素・サーフェス・アニメーション・台本（さくらスクリプト）から適用する拡張仕様案です。

### 3.1 `surfaces.txt` 定義と対象ターゲット

- **定義ブロック (`keyframe.<名前> { ... }`)**: 1 定義につき 1 つの値（`target`）を動かし、合成ブロック（`keyframe,跳ねる,傾く`）で複数動作をまとめられます。
- **主な制御項目**: `target`, `composition`（既定 `add` / `replace`）, `time`, `rate`, `delay`, `iteration-count`, `iteration-delay`（範囲指定で無作為待ち）, `fill-mode`, `easing`, `frame,時刻,値,形`, `offset-path`（SVG パス文字列 `M ... C ...`）。
- **15 種類のターゲット**: `translate` / `translate-x` / `translate-y` / `scaling` / `scaling-x` / `scaling-y` / `alpha` / `rotate` / `skew` / `skew-x` / `skew-y` / `clipping` / `image` / `offset-distance` / `offset-distance-rotate`。
- **イージング関数**: CSS のイージング関数のみを採用（`linear`, `ease`, `ease-in`, `ease-out`, `ease-in-out`, `step-end`, `steps(N)`, `cubic-bezier(...)`, `linear(...)`）。

### 3.2 適用経路とさくらスクリプト拡張

- **シェル側指定**: `element*` 行の `--name` / `--transform-origin` / `--keyframe`、サーフェス直下の `keyframe,名前`、`animation*.keyframe`。
- **台本側指定**: `\![keyframe,start,...]`、`\![keyframe,stop,...]`、`\![transition,...]`（現在値から目標値への片道遷移）、正典タグ（`\![move]`・`\![set,alpha]`・`\![set,scaling]`）への `--easing` 追加、組み込み `hop` / `swing`、`--wait` による終了待機。
- **互換性・安全規則**: 未知の行・ブロックを読み飛ばすことで SSP 2.9.44 等の既存環境でも絵と台詞を壊さない設計。クリック送り時は台本起点の有限アニメのみ完了へ飛ばし、`infinite` やシェル側動作は継続します。

---

## 4. `nanai-android-mascot` における技術的論点

| 対象レイヤー | 現状 | 対応時に必要な拡張 |
| :--- | :--- | :--- |
| **`surfaces.txt` パーサ（`nam-surface`）** | SERIKO コマ送り・`element*` 基本構文中心 | `keyframe.<名前>` ブロック、合成参照、`element*` 追加オプション（`--name`, `--transform-origin`, `--keyframe`）の解析 |
| **描画・補間エンジン（[surface-render.ts](../../../../ui/ts/surface/surface-render.ts) / [seriko-animator.ts](../../../../ui/ts/surface/seriko-animator.ts)）** | RGBA 合成済みビットマップの Canvas 描画が中心 | `element` 単位の変形・透過・`clipping`・`offset-path` 追従。WebView の CSS / WAAPI へ委譲するか Canvas 側で毎フレーム補間するかの設計選択 |
| **台本・ウィンドウ制御（`ghost` / `balloon`）** | 既存の `\![move]`・`\![set,...]` を処理 | `\![keyframe]` / `\![transition]` / `--easing` / `--wait` のコマンドハンドラ追加、バルーン窓・シェル全体への適用 |

### WebView ベース実装との相性

- 本アプリは WebView 上で描画を行うため、CSS Easing（`cubic-bezier()`, `linear()`, `steps()`）や SVG `offset-path`、Web Animations API（`Element.animate()`）をそのまま活用できる余地があります。
- 一方、既存の PNA・クロマキー・RGBA 合成キャッシュ（`nam-surface`）と `element` 単位の独立 DOM/Canvas 描画をどう両立させるかが最大の設計課題であり、GPU アクセラレーション改善（`#356`）とも関係します。

---

## 5. 長期待機とする理由・今後の進め方

- `surfaces.txt` パーサ、サーフェス描画パイプライン、さくらスクリプト命令系、バルーン制御のすべてにまたがる大規模な横断機能であり、仕様自体も改訂中（第 19 版）のため、`v0.3.0` スコープ外（長期待機）とします。
- 着手時は、まず `#350`（Qwen-SVG 等を含む SVG 等の内容ベース種別識別）・`#346`（SVG サウンド対応）や描画基盤（`#356`）を固めたうえで、アニメーション付き SVG の再生経路および既存 SERIKO と共存可能な `keyframe` パーサ／CSS・WAAPI ベースのプロトタイプから段階的に検証します。
