# SSP 推測・暗黙仕様目次 (`doc-ssp-inferred-spec`)

> **位置づけ（非公式ノート）**: 本ドキュメント群は、伺かベースウェア **SSP (Sakura Script Player)** の公式ドキュメントに明記されていない挙動を実機検証・推測により整理した**非公式の互換・暗黙仕様メモ**です。公式仕様の正本は必ず下記の `ukatech/ukadoc-spec` および `ukatech/ukadoc-ssp` を参照してください。

- **公式正本（伺か標準仕様）**: [UKADOC Spec (`ukatech/ukadoc-spec`)](https://ukatech.shillest.net/ukadoc-spec/) — 原著作者クレジット: UKADOC project（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）
- **公式正本（SSP の使い方ヘルプ）**: [ukadoc-ssp (`ukatech/ukadoc-ssp`)](https://ukatech.shillest.net/ukadoc-ssp/) — 原著作者クレジット: UKADOC project（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）
- **SSP 公式配布元・本体扱い**: [SSP BUGTRAQ](https://ssp.shillest.net/) / [SSP の基本情報](https://github.com/ukatech/ukadoc-ssp/blob/main/about/ssp.md) — 著作権: C.Ponapalt / DOIchan!（フリーウェア）

> **スコープ**: 本仕様群は特定の互換ベースウェア実装（コードパス・独自拡張・ローカル開発環境等）に依存せず、**SSP 自身の挙動・互換仕様のみ**を記述します。公式ドキュメントに明記されている項目は一次資料へのリンクを示し、実機検証や暗黙仕様の補足を明確に区別して記録します。

---

## サブディレクトリ一覧

| ディレクトリ | 役割・対象範囲 | 目次 |
| :--- | :--- | :--- |
| `external-specs/` | SSP 機能仕様の補足・実機挙動整理（エクスプローラ、オーナードローメニュー背景・配色、ウィンドウ境界・スナップ・位置リセット） | [external-specs/index.md](./external-specs/index.md) |
| `implicit-specs/` | SSP の暗黙仕様・数値根拠・バイナリ/画像互換規格（96 DPI フォント換算、SHIORI DLL ロード・Mutex、画像形式 ICO/CUR/ANI、仕様全体マップ） | [implicit-specs/index.md](./implicit-specs/index.md) |

---

## 1. 外部仕様・機能補足 ([`external-specs/`](./external-specs/index.md))

| ドキュメント | 概要 |
| :--- | :--- |
| [explorer.md](./external-specs/explorer.md) | エクスプローラの列項目・お気に入り（`Ctrl+D`）・検索フィルタ・前回起動リスト仕様 |
| [menu-bitmap.md](./external-specs/menu-bitmap.md) | オーナードローメニューの背景・前景・サイドバー画像および配色・フォント色仕様 |
| [window-snap.md](./external-specs/window-snap.md) | ワークスペース基準の境界制御・スナップ（`Initial` / `Monitor` / `Character`）・座標ポップアップ・位置初期化ショートカット仕様 |

---

## 2. 暗黙仕様・互換規格 ([`implicit-specs/`](./implicit-specs/index.md))

| ドキュメント | 概要 |
| :--- | :--- |
| [font-and-dpi.md](./implicit-specs/font-and-dpi.md) | Windows GDI 96 DPI 換算根拠・バルーン/メニューフォント高さ・インライン要素サイズ仕様 |
| [shiori-dll-and-mutex.md](./implicit-specs/shiori-dll-and-mutex.md) | SHIORI DLL ロード順序（`multi_loadu` / `loadu` / `load`、`GlobalAlloc`）・名前付き Mutex（`ssp` / `sakura`）仕様 |
| [surface-and-balloon-assets.md](./implicit-specs/surface-and-balloon-assets.md) | サーフェス自己アルファ透過（`seriko.use_self_alpha`）およびスクロール矢印展開（`arrow.filename`）の補足仕様 |
| [image-formats-ico-cur-ani.md](./implicit-specs/image-formats-ico-cur-ani.md) | SSP 全域で扱われる画像・カーソル形式（ICO / CUR / ANI）の互換デコード仕様 |
| [ssp-reference-overview.md](./implicit-specs/ssp-reference-overview.md) | SSP 2.9.x 準拠の仕様体系マップ（右クリックメニュー・機能サブメニュー・本体設定体系・公式参照リンク） |
