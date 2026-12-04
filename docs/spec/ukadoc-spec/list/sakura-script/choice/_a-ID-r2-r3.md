# \_a[ID,r2,r3...]

- **規格**: [_a-ID-r2-r3.md](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/choice/_a-ID-r2-r3/) (ukadoc-spec/list/sakura-script/choice/_a-ID-r2-r3.md)
- **検索語**: \_a
- **対応状況**: ✅ 実装済

## 突合結果

`\_a[ID,r2,r3...]` 形式の拡張アンカータグのパース処理および `SakuraCommand::Anchor { id, text, args }` へのマッピングを実装 (`crates/ui/src/script/parser/brackets/handlers/underscore.rs`)。

## 実装箇所

- `crates/nanai-core/src/sakura/sakura_player.rs:36` `/// アンカー (\_a[id]title\_a)`
- `ui/ts/ghost/balloon-choice-dispatch.ts:2` `* バルーン内の選択肢 (\q) およびアンカー (\_a) 選択時の SHIORI ディスパッチ・応答スクリプト再生`
- `ui/css/mascot.css:493` `/* バルーン内のアンカーリンク (\_a) */`
- `tests/ghost/conformance-ghost.test.ts:109` `"\\0\\s[0]おはよう\\w5\\1\\s[10]こんにちは\\_w[100]\\0\\q[メニュー,OnMenu]\\_a[link1]案内\\_a\\`
- `crates/nanai-core/src/sakura/sakura_script/tests.rs:20` `let script = "\\q[選択肢,id1]\\_a[anchor_id]リンク文字\\_a\\b[0]\\i[10]";`
- `ui/ts/ghost/balloon-window/interactive.ts:8` `* 選択肢ボタン (\q) およびアンカーリンク (\_a) のクリックイベントを設定`
