# cursor.notselect.style,形状

- **規格**: [cursor.notselect.style.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.notselect.style) (ukadoc-spec/descript/balloon/descript-txt/cursor.notselect.style.md)
- **検索語**: cursor.notselect.style
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor.notselect", "--balloon-cursor-notselect")` において `props["cursor.notselect.style"]` を検出し、`--balloon-cursor-notselect-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:40` `* [cursor.notselect.style,形状]`
