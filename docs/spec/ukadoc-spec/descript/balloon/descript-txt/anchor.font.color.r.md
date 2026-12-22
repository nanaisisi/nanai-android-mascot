# anchor.font.color.r,数値

- **規格**: [anchor.font.color.r.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.font.color.r) (ukadoc-spec/descript/balloon/descript-txt/anchor.font.color.r.md)
- **検索語**: anchor.font.color.r
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` において `rgbFromComponents(props, "anchor.font.color")` を通じて `anchor.font.color.r/g/b` を抽出・バインドする実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:5` `* UKADOC仕様 (anchor.style, anchor.blendmethod, anchor.font.color.r/g/b, anchor.fo`
- `ui/js/core/actions/balloon-descript/font/group.js:12` `* [anchor.font.color.r,数値], [anchor.font.color.g,数値], [anchor.font.color.b,数値]`
