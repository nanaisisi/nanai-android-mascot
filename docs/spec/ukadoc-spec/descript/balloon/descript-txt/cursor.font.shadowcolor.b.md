# cursor.font.shadowcolor.b,数値

- **規格**: [cursor.font.shadowcolor.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.font.shadowcolor.b) (ukadoc-spec/descript/balloon/descript-txt/cursor.font.shadowcolor.b.md)
- **検索語**: cursor.font.shadowcolor.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor", "--balloon-cursor")` において `rgbFromComponents(props, "cursor.font.shadowcolor")` をパースし、`--balloon-cursor-shadow-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:35` `* [cursor.font.shadowcolor.r,数値], [cursor.font.shadowcolor.g,数値], [cursor.font.s`
