# エディタの設定

- **規格**: [extprog.md](../../../../ukadoc-ssp/config/extprog.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/config-extprog.html))
- **検索語**: extprog, editor
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Desktop専用（外部ファイラー・メーラ起動設定。AndroidはOS標準Intentへ代替）

## 突合結果

外部エディタの指定設定は未実装。


## 実装箇所

- `ui/css/menu-modal.css:1349` `.calendar-editor-form[hidden] {`
- `ui/css/menu-modal.css:1629` `.calendar-editor-form {`
- `ui/css/menu-modal.css:1645` `.calendar-editor-actions {`
- `ui/ts/ui/modal/modal-calendar-handlers.ts:173` `"#calendar-editor-form",`
- `ui/ts/ui/templates/calendar-template.ts:32` `<form class="calendar-editor-form" id="calendar-editor-form" hidden>`
