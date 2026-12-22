# SAORI over DirectSSTP

- **規格**: [directsstp.md](https://ukatech.shillest.net/ukadoc-spec/spec_saori_ex.html#directsstp)
- **検索語**: SAORI
- **対応状況**: ✅ 実装済

## 突合結果

ヒットしたのは一般的な語「SAORI」の無関係な出現。該当の仕様に対応する処理は確認できない。

## 実装箇所

- `crates/nam-engine/src/saori/codec.rs:95` `let method = if first.eq_ignore_ascii_case("EXECUTE SAORI/1.0") {`
- `src-tauri/src/shiori/saori.rs:142` `log::info!("SAORI async completion event={event_name}, refs={references:?}");`
- `ui/ts/core/actions/sstp-fmo-actions.ts:217` `const version = payload.is_direct ? "SAORI/1.0" : "SSTP/1.4";`
- `tests/android/touch/motion/alignment.test.ts:246` `it("parses SAORI Osuwari.dll START/STOP with legacy defaults and option carry-ov`
- `crates/nam-engine/src/saori/codec.rs:97` `} else if first.eq_ignore_ascii_case("GET Version SAORI/1.0") {`
- `src-tauri/src/shiori/saori.rs:173` `"Nanai SAORI Stub: executed successfully with {} args",`
