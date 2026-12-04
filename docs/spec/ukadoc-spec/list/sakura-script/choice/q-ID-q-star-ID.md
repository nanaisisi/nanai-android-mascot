# \q[ID][タイトル]または\q*[ID][タイトル]

- **規格**: [q-ID-q-star-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/choice/q-ID-q-star-ID/) (ukadoc-spec/list/sakura-script/choice/q-ID-q-star-ID.md)
- **検索語**: \q
- **対応状況**: ✅ 実装済

## 突合結果

拡張形式 (複数ID / OnID / script: / 追加参照) を含む選択肢タグのパースおよび SakuraCommand::Choice { label, id, args } へのマッピングを実装 (crates/ui/src/script/parser/brackets/handlers/basic.rs)。

## 実装箇所

- `crates/nanai-core/src/sakura/sakura_player.rs:30` `/// 選択肢 (\q[title,id])`
- `src-tauri/src/shiori/headline.rs:130` `script.push_str(&format!("\\q[{},{}]\n", item.title(), item.url()));`
- `ui/ts/ghost/balloon-choice-dispatch.ts:2` `* バルーン内の選択肢 (\q) およびアンカー (\_a) 選択時の SHIORI ディスパッチ・応答スクリプト再生`
- `tests/ghost/conformance-ghost.test.ts:109` `"\\0\\s[0]おはよう\\w5\\1\\s[10]こんにちは\\_w[100]\\0\\q[メニュー,OnMenu]\\_a[link1]案内\\_a\\`
- `crates/nanai-core/src/sakura/sakura_script/tests.rs:20` `let script = "\\q[選択肢,id1]\\_a[anchor_id]リンク文字\\_a\\b[0]\\i[10]";`
- `ui/ts/ghost/balloon-window/interactive.ts:8` `* 選択肢ボタン (\q) およびアンカーリンク (\_a) のクリックイベントを設定`
