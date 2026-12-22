# ある着せ替えが他の着せ替えの前後にまたがる三次元構造の場合

- **規格**: [bind.md](../../../../ukadoc-spec/dev/bind.md) ([公式版](https://ukatech.shillest.net/ukadoc-spec/dev_bind.html))
- **検索語**: bindgroup
- **対応状況**: ⚠️ 一部対応

## 突合結果

複数レイヤー・描画順序による前後関係のある着せ替え合成に対応。

## 実装箇所

- `crates/ui/src/descript/parser/queries.rs:131` `let prefix = format!("{target}.bindgroup");`
