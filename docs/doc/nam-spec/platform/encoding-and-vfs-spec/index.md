# 文字コードおよび仮想ファイルシステム(VFS)仕様

- **規格**: `encoding-and-vfs-spec` ([index.md](./index.md))
- **検索語**: resolve_vfs_path
- **対応状況**: ✅ 実装済

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

本仕様書は、**nanai-android-mascot** において、歴史的な伺かゴースト資産（Shift_JIS/CP932）をモダンな UTF-8 環境（Rust / Tauri / Web / Android）で文字化けなく読み込み、また OS ごとのファイルパス差異（大文字・小文字、区切り文字）を吸収する **仮想ファイルシステム（Virtual File System: VFS）** の仕様を定義します。

---

## ドキュメント一覧

| ファイル                                                                       | セクション / タイトル                  |
| :----------------------------------------------------------------------------- | :------------------------------------- |
| [wasm-インメモリ展開（memory-vfs）.md](./wasm-インメモリ展開（memory-vfs）.md) | 4. WASM / インメモリ展開（Memory VFS） |
| [仮想ファイルシステム（vfs）仕様.md](./仮想ファイルシステム（vfs）仕様.md)     | 3. 仮想ファイルシステム（VFS）仕様     |
| [文字コード変換アーキテクチャ.md](./文字コード変換アーキテクチャ.md)           | 2. 文字コード変換アーキテクチャ        |
| [背景と課題.md](./背景と課題.md)                                               | 1. 背景と課題                          |
