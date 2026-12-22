# anchor.notselect.font.shadowstyle,形態指定

- **規格**: [anchor.notselect.font.shadowstyle.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.notselect.font.shadowstyle) (ukadoc-spec/descript/balloon/descript-txt/anchor.notselect.font.shadowstyle.md)
- **検索語**: anchor.notselect.font.shadowstyle
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("anchor.notselect", "--balloon-anchor-notselect")` において `props["anchor.notselect.font.shadowstyle"]` を検出し、`--balloon-anchor-notselect-shadow-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:28` `* [anchor.notselect.font.shadowstyle,影の形状]`
