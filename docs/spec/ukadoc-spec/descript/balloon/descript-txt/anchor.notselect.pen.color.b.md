# anchor.notselect.pen.color.b,数値

- **規格**: [anchor.notselect.pen.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.notselect.pen.color.b) (ukadoc-spec/descript/balloon/descript-txt/anchor.notselect.pen.color.b.md)
- **検索語**: anchor.notselect.pen.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("anchor.notselect", "--balloon-anchor-notselect")` において `rgbFromComponents(props, "anchor.notselect.pen.color")` をパースし、`--balloon-anchor-notselect-pen-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:29` `* [anchor.notselect.pen.color.r,数値], [anchor.notselect.pen.color.g,数値], [anchor.`
