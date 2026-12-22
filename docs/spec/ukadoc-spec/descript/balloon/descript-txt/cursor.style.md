# cursor.style,形状

- **規格**: [cursor.style.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.style) (ukadoc-spec/descript/balloon/descript-txt/cursor.style.md)
- **検索語**: cursor.style
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyAnchorGroup("cursor", "--balloon-cursor")` において `props["cursor.style"]` を検出し、`--balloon-cursor-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:39` `// [anchor.style / cursor.style / *.style]:`
- `ui/js/core/actions/balloon-descript/font/group.js:32` `* [cursor.style,形状]`
- `ui/js/core/actions/balloon-descript/font/group.js:79` `// [anchor.style / cursor.style / *.style]:`
