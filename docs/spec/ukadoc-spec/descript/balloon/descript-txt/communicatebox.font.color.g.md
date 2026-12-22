# communicatebox.font.color.g,数値

- **規格**: [communicatebox.font.color.g.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#communicatebox.font.color.g) (ukadoc-spec/descript/balloon/descript-txt/communicatebox.font.color.g.md)
- **検索語**: communicatebox.font.color.g
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/layout.js` の `applyLayoutProperties()` において `rgbFromComponents(props, "communicatebox.font.color")` を通じて `communicatebox.font.color.r/g/b` を抽出し、`.communicate-box` DOM の `color` へバインドする実装が行われている。

## 実装箇所

- `ui/ts/core/actions/balloon-descript/layout/communicate-box.ts:20` `props["communicatebox.font.color.g"] ||`
- `tests/balloon-descript/all-properties/mock-props.ts:10` `"communicatebox.font.color.g": "0",`
