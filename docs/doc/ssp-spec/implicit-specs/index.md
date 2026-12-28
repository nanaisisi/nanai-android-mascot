# SSP 暗黙仕様・互換規格目次 (`implicit-specs/`)

SSP (Sakura Script Player) の実装挙動・数値根拠・バイナリ/画像互換規格・仕様全体マップをまとめたディレクトリです。

| ドキュメント | 概要 |
| :--- | :--- |
| [font-and-dpi.md](./font-and-dpi.md) | Windows GDI 96 DPI 換算根拠・バルーン/メニューフォント高さ・インライン要素サイズ仕様 |
| [shiori-dll-and-mutex.md](./shiori-dll-and-mutex.md) | SHIORI DLL ロード順序（`multi_loadu` / `loadu` / `load`、`GlobalAlloc`）・名前付き Mutex（`ssp` / `sakura`）仕様 |
| [surface-and-balloon-assets.md](./surface-and-balloon-assets.md) | サーフェス自己アルファ透過（`seriko.use_self_alpha`）・スクロール矢印展開（`arrow.filename`）の補足仕様 |
| [image-formats-ico-cur-ani.md](./image-formats-ico-cur-ani.md) | SSP 全域で扱われる画像・カーソル形式（ICO / CUR / ANI）の互換デコード仕様 |
| [ssp-reference-overview.md](./ssp-reference-overview.md) | SSP 2.9.x 準拠の仕様体系マップ（右クリックメニュー・機能サブメニュー・本体設定体系・公式参照リンク） |
