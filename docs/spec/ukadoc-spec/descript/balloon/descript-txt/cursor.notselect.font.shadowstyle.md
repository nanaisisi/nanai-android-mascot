# cursor.notselect.font.shadowstyle,形態指定

- **規格**: [cursor.notselect.font.shadowstyle.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.notselect.font.shadowstyle) (ukadoc-spec/descript/balloon/descript-txt/cursor.notselect.font.shadowstyle.md)
- **検索語**: cursor.notselect.font.shadowstyle
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor.notselect", "--balloon-cursor-notselect")` において `props["cursor.notselect.font.shadowstyle"]` を検出し、`--balloon-cursor-notselect-shadow-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:43` `* [cursor.notselect.font.shadowstyle,影の形状]`
