# Project Rules (`nanai-android-mascot`)

## 1. Specification-First Workflow (`docs/`)

- ウィンドウ位置制御・スナップ・ショートカット・SSP 互換動作・Android オーバーレイ仕様を変更する場合は、実装前に `docs/doc/ssp-spec/` または `docs/doc/nam-spec/` 配下の該当仕様書を確認・更新する。
- `docs/` 更新時は `npm run verify:spec` を実行し、リンク切れ・未登録仕様・テーブル破損がないことを確認する。
- リポジトリ内の Markdown では相対パスのみを使用し、テーブル内 `<br>` およびインライン HTML タグを使用しない。

## 2. Window Bounds, Snap, and Follow Popup Invariants

### Workspace Basis & HiDPI

- 初期配置・リセット位置・ボーダー判定・モニタースナップの基準領域には、モニター全体（`monitor.position()` / `monitor.size()`）ではなく、OS タスクバー・Dock を除いたワークスペース（`monitor.work_area()`）を使用する。
- 論理座標と物理座標を扱う際は `scale_factor()` / `scaleFactor` を一貫して換算する。

### Balloon Window

- **ボーダーコリジョン**: 縦方向（`Y`）は `[work_y, work_y + work_h - height]` へ厳格にクランプし（高さが `work_h` 以上の場合は `work_y` 固定）、初期表示・リサイズ・キャラ追従同期・ドラッグ後オフセット保存の全経路で適用する。横方向（`X`）は制限しない。
- **タイトルバーレス追随ポップアップ（`#coord-popup`）**: 次の 2 行を表示する。
  - 1行目: `Offset: <x>,<y>`（例: `Offset: -84,80`）
  - 2行目: `Reset: Ctrl+Shift+F10`
- **ショートカット**: `Ctrl+Shift+F10` でバルーン位置初期化（`reset_balloon_positions`）を実行する。

### Shell (Character) Window

- **ボーダー制限**: 縦方向（`Y`）・横方向（`X`）ともに移動・配置の境界クランプは行わない（画面外・タスクバー領域を含む自由配置を許可。初期未設定時およびリセット時のみ `work_area()` 基準で初期座標を算出）。
- **スナップシステム**: `Initial`（初期/リセット座標）・`Monitor`（`work_area` 上下左右端）・`Character`（他キャラクターウィンドウ端）を X/Y 軸独立で判定し、`Ctrl` キー押下中はスナップを一時無効化する。
- **タイトルバーレス追随ポップアップ（`#coord-popup`）**: 次の 2 行を表示し、スナップしていない軸（`None`）は省略する。
  - 1行目: `<x>,<y>` + アクティブ軸のみ（例: `1363,842 (Snap X:Character)` / `1363,842 (Snap X:Monitor, Snap Y:Initial)` / `1363,842`）
  - 2行目: `Press Ctrl to disable`
- **ショートカット**: `Ctrl+Shift+F12` でシェル位置初期化（`reset_character_positions`）、`Ctrl+Shift+F10` でバルーン位置初期化を行う。

## 3. Drag Follow Performance Invariants

- ドラッグ中の `#coord-popup` 更新やキャラ移動に伴うバルーン追従（`sync_character_balloon`）には、固定周期の `setInterval` や未制御の `mousemove` ごとの IPC 送信を使わず、`requestAnimationFrame`（必要時は 16ms フォールバック）によるフレーム単位のコアレスを用いる。
- 前フレームと座標・スナップ・修飾キー状態が変わっていない場合は `#coord-popup` の DOM 書き換えをスキップし、IPC 呼び出しはインフライト制御を行う。ドラッグ終了・`blur`・`touchcancel` 時には必ずフレームループを解放する。

## 4. Verification & Platform Guardrails

- **Rust 検証 (Windows)**: この環境では `cargo test` バイナリ実行時に `0xc0000139`（DLL エントリポイント制約）で起動失敗するため、Rust テストのコンパイル検証には `cargo check --tests --manifest-path src-tauri/Cargo.toml` および `cargo fmt --check --manifest-path src-tauri/Cargo.toml` を用いる。
- **Rust 構造リンター**: Rust のモジュール構成・クレート間依存を変更した場合は `npm run lint:rust`（個別実行は `npm run lint:deslop` / `npm run lint:coupling`）を実行する。`cargo-coupling` は `.coupling.toml` に基づき Grade B+、Critical 0 / High 0 / 循環 0 を品質ゲートとし、`deslop-please` は既存負債を `.deslop-please.allow` で管理する（正当な理由なく `.deslop-please.allow` へ新規項目を追加しない）。
- **TS / CSS / 生成バインディング**: 変更した TS/CSS/テストファイル（生成・更新した `ui/bindings.ts` を含む）に対して `npx @biomejs/biome check` を実行し、整形・import 順エラーを残さない。
- **Android ネイティブ連携**: Rust 側コマンド（`src-tauri/src/commands/window/android.rs` 等）を追加した際、`MainActivity.kt` 等 Kotlin/Java 側のハンドラが未実装（スタブ状態）である場合は、未実装箇所と実機未検証である旨を明確に区別して扱う。

## 5. Design & Extension Principles

- **既存標準・先行ソフトウェアの踏襲**: 代替実装のインターフェイス設計、独自機能・拡張機能の追加、または仕様外の創造的な設計判断を行う際は、原則として既存の標準や先行ソフトウェア（伺か標準・SSP 等のベースウェア、Web 標準、C/Rust 等の言語イディオム・標準流儀）を踏襲する。
- **独自仕様の抑制と遊び心の許容**: 既存標準から意図的に逸脱した独自設計を採用するのは、破綻なく一貫し明確に優位であると判断できる場合、または「多少変でも面白みがある」と意図して採用する場合に限定し、無自覚・安易な独自仕様や独自インターフェイスの乱立を避ける。

# Agentic SDLC and Spec-Driven Development

Kiro-style Spec-Driven Development on an agentic SDLC

## Project Memory

Project memory keeps persistent guidance (steering, specs notes, component docs) so Antigravity honors your standards each run. Treat it as the long-lived source of truth for patterns, conventions, and decisions.

- Use `.kiro/steering/` for project-wide policies: architecture principles, naming schemes, security constraints, tech stack decisions, api standards, etc.
- Use local `AGENTS.md` files for feature or library context (e.g. `src/lib/payments/AGENTS.md`): describe domain assumptions, API contracts, or testing conventions specific to that folder.
- Specs notes stay with each spec (under `.kiro/specs/`) to guide specification-level workflows.

## Project Context

### Paths

- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`

### Steering vs Specification

**Steering** (`.kiro/steering/`) - Guide AI with project-wide rules and context
**Specs** (`.kiro/specs/`) - Formalize development process for individual features

### Active Specifications

- Check `.kiro/specs/` for active specifications
- Use `/kiro-spec-status [feature-name]` to check progress

## Development Guidelines
<!-- DEV_GUIDELINES: injected at install time with language-specific guidelines (npx cc-sdd@latest --lang <code>) -->
- Think in English, generate responses in English. All Markdown content written to project files (e.g., requirements.md, design.md, tasks.md, research.md, validation reports) MUST be written in the target language configured for this specification (see spec.json.language).

## Minimal Workflow

- Phase 0 (optional): `/kiro-steering`, `/kiro-steering-custom`
- Discovery: `/kiro-discovery "idea"` — determines action path, writes brief.md + roadmap.md for multi-spec projects
- Phase 1 (Specification):
  - Single spec: `/kiro-spec-quick {feature} [--auto]` or step by step:
    - `/kiro-spec-init "description"`
    - `/kiro-spec-requirements {feature}`
    - `/kiro-validate-gap {feature}` (optional: for existing codebase)
    - `/kiro-spec-design {feature} [-y]`
    - `/kiro-validate-design {feature}` (optional: design review)
    - `/kiro-spec-tasks {feature} [-y]`
  - Multi-spec: `/kiro-spec-batch` — creates all specs from roadmap.md in parallel by dependency wave
- Phase 2 (Implementation): `/kiro-impl {feature} [tasks] [--review required|inline|off]`
  - Without task numbers: autonomous mode (subagent per task + independent review + final validation)
  - With task numbers: manual mode (selected tasks in main context, still reviewer-gated before completion)
  - `--review off` skips task-local review; use it intentionally and keep `/kiro-validate-impl {feature}` as the final quality gate
  - `/kiro-validate-impl {feature}` (standalone re-validation)
- Progress check: `/kiro-spec-status {feature}` (use anytime)

## Skills Structure

Skills are located in `.agents/skills/kiro-*/SKILL.md`

- Each skill is a directory with a `SKILL.md` file
- Use `/skills` to inspect currently available skills
- Invoke a skill directly with `/kiro-<skill-name>`
- Use skills explicitly requested by the user and skills relevant to the task's domain, including design, accessibility, and UX.
- Select skills from their descriptions or metadata first, then read only the selected skills and the references needed for the task.
- Follow explicit host and project rules and retain required workflow checks. Do not skip relevant skills just because the task is small.
- `kiro-review` — task-local adversarial review protocol used by reviewer subagents
- `kiro-debug` — root-cause-first debug protocol used by debugger subagents
- `kiro-verify-completion` — fresh-evidence gate before success or completion claims

Antigravity supports native subagents on documented 2.0 / CLI surfaces. Use the subagent tools available in the current session to give implementers, reviewers, and debuggers fresh contexts. If those tools are unavailable or disabled, run sequentially in the main context and report that the review was inline. Do not claim an independent review without a separate reviewer context.

New cc-sdd installs use `.agents/skills`. Existing `.agent/skills` installations remain supported by Antigravity. Before upgrading, reconcile customized skills and any same-named skills used by other agents; the installer does not move or remove the old directory.

## Development Rules

- 3-phase approval workflow: Requirements → Design → Tasks → Implementation
- Human review required each phase; use `-y` only for intentional fast-track
- Keep steering current and verify alignment with `/kiro-spec-status`
- Follow the user's instructions precisely, and within that scope act autonomously: gather the necessary context and complete the requested work end-to-end in this run, asking questions only when essential information is missing or the instructions are critically ambiguous.

## Steering Configuration

- For spec and implementation work, load the core steering files below from `.kiro/steering/`. Reuse current context rather than rereading unchanged files.
- Load additional steering only when required by project rules or relevant to the task.
- Default files: `product.md`, `tech.md`, `structure.md`
- Custom files are supported (managed via `/kiro-steering-custom`)
