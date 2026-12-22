# ネットワーク失敗理由

- **規格**: [caption_updateresultfailure.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#caption_updateresultfailure) (ukadoc-spec/list/shiori-event/network-update/caption_updateresultfailure/)
- **検索語**: ネットワーク失敗理由
- **対応状況**: ➖ 対象外
- **除外理由**: 非実装ドキュメント（仕様書式・定数一覧・補足解説ページのためランタイム実装対象外）

## 突合結果

OnUpdateFailure / OnUpdateCheckFailure の Reference0 に失敗理由として timeout / 404 (ステータスコード) / "md5 miss" / fileio を使用している。SSP固有の artificial (ユーザ中断) / readonly 等は未使用。

## 実装箇所

実装コード内に「ネットワーク失敗理由」は検出されませんでした。
