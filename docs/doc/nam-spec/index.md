# NAM 独自仕様・検討書目次 (`doc/nam-spec/`)

`docs/doc/nam-spec/` 配下の NAM 独自仕様およびプラットフォーム・運用検討書のディレクトリ目次です。テーマ別の横断目次は [topics/index.md](../topics/index.md) を参照してください。

---

## 1. 仕様・検討書一覧

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [android-unified-overlay.md](./android-unified-overlay.md) | 機能仕様 | Android 全キャラ単一ウインドウ統合表示（opt-in） |
| [windows-install-and-data-directory-study.md](./windows-install-and-data-directory-study.md) | 検討案（未決定） | Windows 配置先・`UserDataRoot` 分離・マルチドライブ・`install.ps1` 検討 |

---

## 2. 要慎重検討（一部に破壊的変更・互換判断の論調を含む検討案）

以下の文書には **UI 仕様・SSP 互換性・Android OS 制約** に関わる論調が含まれます（未決定）。通常の段階的改善と切り分け、着手前に方針合意や実機検証を行う前提で参照してください。

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [ssp-extension-triage.md](./ssp-extension-triage.md) | 仕様判断（未決定） | SSP 拡張機能（`ukadoc-ssp/functions`）の仕分け・取捨選択方針 |
| [custom-operation-system-study.md](./custom-operation-system-study.md) | UI 仕様改変（未決定） | NAM 独自操作システムおよびメニュー・サブメニュー拡張検討 |
| [android-window-architecture.md](./android-window-architecture.md) | アーキテクチャ検討（未決定） | Android ウィンドウ／オーバーレイ提供方式の全 5 案比較 |
| [android-native-overlay-study.md](./android-native-overlay-study.md) | ネイティブ化検討（未決定） | Android オーバーレイのネイティブ View 化案（案 3〜4） |
| [android-overlay-return-to-app-study.md](./android-overlay-return-to-app-study.md) | OS 制約検討（未決定） | Android オーバーレイからアプリ画面へ戻る導線の検討（BAL 制約等） |
