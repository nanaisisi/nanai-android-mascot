# runonce

- **規格**: [runonce.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfaces/surface-brace/h-animationinterval/runonce/) (ukadoc-spec/descript/shell-surfaces/surface-brace/h-animationinterval/runonce.md)
- **検索語**: runonce
- **対応状況**: ✅ 実装済

## 実装箇所

- `crates/nam-engine/src/animation/tests/timeline.rs:76` `assert!(Interval::parse("runonce").should_fire(0, 0.0));`
- `ui/ts/surface/seriko-animator.ts:116` `if (interval === "runonce") {`
- `tests/surface/seriko-animator.test.ts:13` `it("plays runonce animation frames sequentially and clears on surface -1", () =>`
- `crates/nam-surface/src/types/draw/interval.rs:83` `"runonce" => return Self::RunOnce,`
- `tests/surface/seriko-animator.test.ts:27` `interval: "runonce",`
- `crates/nam-surface/src/types/draw/interval.rs:96` `"runonce" => Self::RunOnce,`
