# インストールガイド - Nanai Android Mascot

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

> **AI関与について**: このドキュメントはGitHub Copilotの支援により作成されました。

このガイドでは、Nanai Android Mascotをお使いのデバイスにインストールする方法を説明します。

## システム要件

### 最小要件

- **OS**: Windows 10 (64-bit) / Android 8.0 (API 26) 以上
- **RAM**: 4GB以上
- **ストレージ**: 1GB以上の空き容量
- **ネットワーク**: インターネット接続（初回セットアップ時）

### 推奨要件

- **OS**: Windows 11 / Android 11 以上
- **RAM**: 8GB以上
- **ストレージ**: 2GB以上の空き容量
- **CPU**: マルチコア（4コア以上）

## インストール方法

### 🖥️ Windows（デスクトップ版）

#### 方法1: インストーラー / プリビルドバイナリ（推奨）

1. **PowerShell スクリプト（`install.ps1`）を使う場合**:

   ```powershell
   # NSIS インストーラーを自動取得して導入
   irm https://github.com/nanaisisi/nanai-android-mascot/releases/latest/download/install.ps1 | iex

   # ポータブル版（%LOCALAPPDATA%\Programs\nanai-android-mascot へ展開）を使う場合
   $env:NAM_INSTALL_PORTABLE = "1"
   irm https://github.com/nanaisisi/nanai-android-mascot/releases/latest/download/install.ps1 | iex
   ```

2. **Scoop を使う場合（ポータブル版・CLI エイリアス `nam` / `nanai` 付き）**:

   ```powershell
   scoop bucket add nanai https://github.com/nanaisisi/nanai-android-mascot-scoop-bucket
   scoop install nanai-android-mascot
   ```

3. **GitHub Releases から手動ダウンロードする場合**:
   - [Releases](https://github.com/nanaisisi/nanai-android-mascot/releases) から最新リリースのアセットを取得します。
   - 通常インストール: `nanai-android-mascot_<version>_x64-setup.exe`（NSIS インストーラー・`currentUser` モード）または `*.msi` を実行します。
   - ポータブル利用: `nanai-android-mascot-<version>-windows-x86_64-portable.zip` を任意のフォルダへ展開し、`nanai-android-mascot.exe` を起動します（同階層に `.portable` または `userData/` を置くとデータもポータブル化できます）。

4. **アプリケーションの起動**:
   - スタートメニューから「nanai-android-mascot」を検索、またはターミナルから `nam` / `nanai` / `nanai-android-mascot` を実行します。

#### 方法2: ソースからビルド（Windows）

1. **開発環境のセットアップ**:
   - [Rust](https://www.rust-lang.org/)（stable、ターゲット `wasm32-unknown-unknown`、32bit SHIORI DLL 対応時は `i686-pc-windows-msvc`）
   - [wasm-pack](https://rustwasm.github.io/wasm-pack/)
   - [Node.js](https://nodejs.org/)（LTS 版）
   - [Git](https://git-scm.com/)

2. **ソースコードの取得と依存関係インストール**:

   ```bash
   git clone https://github.com/nanaisisi/nanai-android-mascot.git
   cd nanai-android-mascot
   git submodule update --init --recursive
   npm install
   ```

3. **ビルドと実行**:

   ```bash
   # 開発版の実行
   cargo tauri dev
   # リリース版のビルド
   cargo tauri build
   ```

### 📱 Android版

#### 方法1: APKファイル（推奨）

1. **APKファイルの取得**
   - [Releases](https://github.com/nanaisisi/nanai-android-mascot/releases)
   - 最新の `nanai-android-mascot-<version>-android.apk`（または対象 ABI 向け APK。未署名環境では `-android-unsigned.apk`）をダウンロード

2. **不明なソースの許可**

   ```text
   設定 → セキュリティ → 不明なソースを許可
   または
   設定 → アプリと通知 → 特別なアプリアクセス → 不明なアプリのインストール
   ```

3. **APKのインストール**
   - ダウンロードした `.apk` ファイルをタップ
   - インストール確認ダイアログで「インストール」をタップ

> [!TIP]
> **コミュニティ・既存互換ベースウェア**:  
>
> - 伺かの主要 SHIORI や技術仕様については、公式的な開発コミュニティ **[Ukagaka Tech Team (ukatech)](https://ukatech.shillest.net/)** を参照してください。
> - Android 環境で既存の互換ベースウェアを利用する場合は **[pono-droid](https://github.com/ukagaka-irono/pono-droid)** が推奨されるほか、Google Play にて提供されている **[Ukadroid（伺か for Android）](https://play.google.com/store/apps/details?id=com.hiro.ukadroid)** や、先行する Android 向け互換アプリとして **[Nanidroid](https://play.google.com/store/apps/details?id=com.cattailsw.nanidroid)**（[GitHub](https://github.com/xCatG/Nanidroid) / CatTail Software、2012/05/16 リリース）もあります。

#### 方法2: ソースからビルド（Android）

1. **開発環境のセットアップ**

   ```bash
   # Android Studio のインストール
   # https://developer.android.com/studio
      # SDK の設定
   export ANDROID_HOME=$HOME/Android/Sdk
   export PATH=$PATH:$ANDROID_HOME/tools
   export PATH=$PATH:$ANDROID_HOME/platform-tools
      # Rust Android ターゲットの追加
   rustup target add aarch64-linux-android
   rustup target add armv7-linux-androideabi
   rustup target add i686-linux-android
   rustup target add x86_64-linux-android
   ```

2. **ソースコードの取得と依存関係インストール**

   ```bash
   git clone https://github.com/nanaisisi/nanai-android-mascot.git
   cd nanai-android-mascot
   git submodule update --init --recursive
   npm install
   ```

3. **Android用ビルド**

   ```bash
   # リリースビルド（環境変数・--cfg reqwest_unstable 自動設定）
   npm run android:build
   # またはターゲット指定でデバッグ／リリースビルド
   cargo tauri android build -d -t aarch64
   cargo tauri android build -t aarch64
   ```

   `reqwest` の `http3` feature を有効にしているため、直接 `cargo tauri android build` を実行して `reqwest_unstable` エラーや `sccache` 干渉が出る場合は、`RUSTFLAGS="--cfg reqwest_unstable"`（Nushell なら `with-env { RUSTC_WRAPPER: "", CARGO_UNSTABLE_CODEGEN_BACKEND: "true", CARGO_PROFILE_DEV_CODEGEN_BACKEND: "llvm", RUSTFLAGS: "--cfg reqwest_unstable" } { cargo tauri android build }`）を指定してください（詳細は [dev-troubleshooting.md](../developer/release-and-ops/dev-troubleshooting.md) を参照）。

## 初回セットアップ

### 1. アプリケーションの起動

- Windows: スタートメニューから起動
- Android: アプリドロワーから起動

### 2. 初期設定

#### 基本設定

1. **言語設定**
   - `auto`（OS 言語に自動追従・デフォルト）
   - 日本語（`ja`） / English（`en`）を設定画面「国際化」タブから切り替え可能

2. **データディレクトリ（`UserDataRoot`）とゴースト配置先**
   - Windows（通常版）: 新規利用時は `%LOCALAPPDATA%\nanai-android-mascot`（既存データがある環境では `%APPDATA%\com.nanai-android-mascot.mascot`）。環境変数 `NAM_DATA_DIR` または設定画面「フォルダ」タブの `data_root.txt` で任意のパスへ変更・データ移行が可能です。
   - Windows（Scoop 版 / ポータブル版）: `<実行ファイルフォルダ>\userData`（Scoop では `persist\nanai-android-mascot\userData` に永続化。設定画面からの任意フォルダ変更にも対応）。
   - Android: `/storage/emulated/0/Android/data/com.nanai_android_mascot.mascot/files`（SAF 経由での `.nar` 取り込みにも対応）
   - 詳細は [保存ディレクトリ仕様 (`UserDataRoot`)](../developer/release-and-ops/user-data-directory.md) を参照してください。

3. **権限の確認**
   - Android: オーバーレイ表示権限（`SYSTEM_ALERT_WINDOW`）・通知権限・ストレージアクセス権限の許可
   - Windows: ファイアウォールの設定確認（ネットワーク更新や SSTP 連携を行う場合）

### 3. サンプルゴーストの確認

初回起動時に、テスト用のゴーストが自動的に読み込まれます：

```text
assets/ghost/mock_nanai/
├── ghost/master/
│   ├── descript.txt      # ゴースト基本情報
│   ├── dic_*.txt         # 会話辞書
│   └── satori_*.txt      # SATORI設定
└── shell/master/
    ├── descript.txt      # シェル情報
    ├── surface*.png      # キャラクター画像
    └── surfaces.txt      # 表面設定
```

## 動作確認

### 基本動作のテスト

1. **ゴーストの表示**
   - キャラクターが画面に表示される
   - 透過背景が正しく動作する

2. **メニューの動作**
   - 右上のメニューボタンをクリック
   - メニューが表示される
   - 各項目が正しく動作する

3. **ゴースト管理**
   - ゴースト管理画面の表示
   - ゴーストの切り替え
   - 設定の保存・読み込み

### トラブルシューティング

#### よくある問題

##### 1. アプリが起動しない

**症状**: アプリケーションが起動せず、すぐに終了する

**原因と対処法**:

- **Windows**:
  - Microsoft Visual C++ 再頒布可能パッケージのインストール
  - Windows Defender の除外設定
- **Android**:
  - Android バージョンの確認（8.0以上）
  - ストレージ容量の確認

##### 2. ゴーストが表示されない

**症状**: アプリは起動するが、キャラクターが表示されない

**原因と対処法**:

- ゴーストファイルの存在確認
- ファイルパスの確認
- 権限設定の確認

##### 3. メニューが動作しない

**症状**: メニューボタンを押しても反応しない

**原因と対処法**:

- ブラウザコンポーネントの確認
- JavaScript の有効化
- セキュリティ設定の確認

## サポート

### 公式サポート

- **GitHub Issues**: <https://github.com/nanaisisi/nanai-android-mascot/issues>
- **Discussions**: <https://github.com/nanaisisi/nanai-android-mascot/discussions>

### コミュニティサポート

- **Wiki**: プロジェクトWikiページ
- **FAQ**: よくある質問集

### 問題報告時の情報

- OS バージョン
- アプリバージョン
- エラーメッセージ
- 再現手順

---

このガイドは継続的に更新されます。問題や改善提案があれば、Issue でお知らせください。

最終更新: 2026年10月24日
