# cursor.brush.color.b,数値

- **規格**: [cursor.brush.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.brush.color.b) (ukadoc-spec/descript/balloon/descript-txt/cursor.brush.color.b.md)
- **検索語**: cursor.brush.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor", "--balloon-cursor")` において `rgbFromComponents(props, "cursor.brush.color")` をパースし、`--balloon-cursor-brush-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:38` `* [cursor.brush.color.r,数値], [cursor.brush.color.g,数値], [cursor.brush.color.b,数値`
