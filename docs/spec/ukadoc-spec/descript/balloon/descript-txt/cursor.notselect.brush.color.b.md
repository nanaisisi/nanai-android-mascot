# cursor.notselect.brush.color.b,数値

- **規格**: [cursor.notselect.brush.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.notselect.brush.color.b) (ukadoc-spec/descript/balloon/descript-txt/cursor.notselect.brush.color.b.md)
- **検索語**: cursor.notselect.brush.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor.notselect", "--balloon-cursor-notselect")` において `rgbFromComponents(props, "cursor.notselect.brush.color")` をパースし、`--balloon-cursor-notselect-brush-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:45` `* [cursor.notselect.brush.color.r,数値], [cursor.notselect.brush.color.g,数値], [cur`
