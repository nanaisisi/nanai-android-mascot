# cursor.pen.color.b,数値

- **規格**: [cursor.pen.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.pen.color.b) (ukadoc-spec/descript/balloon/descript-txt/cursor.pen.color.b.md)
- **検索語**: cursor.pen.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor", "--balloon-cursor")` において `rgbFromComponents(props, "cursor.pen.color")` をパースし、`--balloon-cursor-pen-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:37` `* [cursor.pen.color.r,数値], [cursor.pen.color.g,数値], [cursor.pen.color.b,数値]`
