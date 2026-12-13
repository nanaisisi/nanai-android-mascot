#!/usr/bin/env node
/**
 * Unified QA runner for nanai-android-mascot.
 *
 * Modes:
 *   node scripts/qa.mjs             # Standard full automated QA gate
 *   node scripts/qa.mjs --quick     # Scoped checks based on git working tree / staged changes
 *   node scripts/qa.mjs --live      # Also run live MCP smoke QA against a running desktop app
 *   node scripts/qa.mjs --skip-lint # Skip Rust structural linters (cargo-coupling / deslop-please)
 *   node scripts/qa.mjs --help      # Show usage
 */

import { execFileSync, spawnSync } from "node:child_process";

const args = new Set(process.argv.slice(2));
const isWindows = process.platform === "win32";

if (args.has("--help") || args.has("-h")) {
	console.log(`Usage: node scripts/qa.mjs [options]

Options:
  --quick      Run only checks relevant to changed files (working tree + staged)
  --live       Run live MCP smoke QA (scripts/qa-live.mjs) after automated checks
  --skip-lint  Skip Rust structural linters (npm run lint:rust)
  --help, -h   Show this help message
`);
	process.exit(0);
}

const isQuick = args.has("--quick");
const runLive = args.has("--live");
const skipLint = args.has("--skip-lint");

function quoteShellArg(arg) {
	if (/^[A-Za-z0-9_./:-]+$/.test(arg)) {
		return arg;
	}
	return `"${arg.replace(/"/g, '\\"')}"`;
}

function getChangedFiles() {
	try {
		const out = execFileSync("git", ["status", "--porcelain"], {
			encoding: "utf8",
		});
		return out
			.split(/\r?\n/)
			.map((line) => {
				if (line.length < 4) return "";
				const rawPath = line.slice(3).trim();
				const arrowIdx = rawPath.indexOf(" -> ");
				return (arrowIdx >= 0 ? rawPath.slice(arrowIdx + 4) : rawPath).replace(
					/\\/g,
					"/",
				);
			})
			.filter(Boolean);
	} catch {
		return [];
	}
}

function runStep(label, cmd, cmdArgs) {
	console.log(`\n=== [QA] ${label} ===`);
	const start = Date.now();
	const needsShell = isWindows && (cmd === "npm" || cmd === "npx");
	const result = needsShell
		? spawnSync([cmd, ...cmdArgs.map(quoteShellArg)].join(" "), {
				stdio: "inherit",
				shell: true,
			})
		: spawnSync(cmd, cmdArgs, { stdio: "inherit" });
	const elapsedSec = ((Date.now() - start) / 1000).toFixed(1);

	if (result.error) {
		console.error(`❌ ${label} failed to start: ${result.error.message}`);
		return { label, status: "FAIL", elapsedSec };
	}
	if (result.status !== 0) {
		console.error(`❌ ${label} failed (${elapsedSec}s)`);
		return { label, status: "FAIL", elapsedSec };
	}
	console.log(`✅ ${label} passed (${elapsedSec}s)`);
	return { label, status: "PASS", elapsedSec };
}

const changedFiles = getChangedFiles();
const BIOME_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|css|json|jsonc)$/i;
const TS_RE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|css|html|json)$/i;
const RS_RE = /\.(rs|toml)$/i;
const DOCS_RE = /^docs\//i;
const WINDOW_RE =
	/(commands\/window|window-snap|balloon|character|alignment|layout)/i;
const ANDROID_RE =
	/(android|AndroidManifest|\.kt$|\.java$|tauri-plugin-android)/i;
const GHOST_RE = /(shiori|ghost|sakura|surface|crates\/nam-)/i;

const steps = [];

if (isQuick) {
	console.log(
		changedFiles.length > 0
			? `🔍 Quick QA mode (${changedFiles.length} changed file(s) detected)`
			: "🔍 Quick QA mode (no local git changes; running baseline checks)",
	);

	const biomeTargets = changedFiles.filter((f) => BIOME_EXT_RE.test(f));
	const hasTs =
		changedFiles.length === 0 || changedFiles.some((f) => TS_RE.test(f));
	const hasRs = changedFiles.some((f) => RS_RE.test(f));
	const hasDocs = changedFiles.some((f) => DOCS_RE.test(f));

	if (biomeTargets.length > 0) {
		steps.push([
			"Biome lint (changed)",
			"npx",
			["@biomejs/biome", "lint", "--no-errors-on-unmatched", ...biomeTargets],
		]);
	}
	if (hasTs) {
		steps.push(["TypeScript typecheck", "npm", ["run", "typecheck"]]);
		steps.push(["Vitest (WASM + UI/Core)", "npm", ["test"]]);
	}
	if (hasRs) {
		steps.push(["Rust tests & src-tauri check", "npm", ["run", "test:rust"]]);
		if (!skipLint) {
			steps.push(["Rust linters", "npm", ["run", "lint:rust"]]);
		}
	}
	if (hasDocs) {
		steps.push(["Spec compliance check", "npm", ["run", "verify:spec"]]);
	}
} else {
	console.log("🔍 Full automated QA mode");
	steps.push(["Biome lint", "npx", ["@biomejs/biome", "lint"]]);
	steps.push(["TypeScript typecheck", "npm", ["run", "typecheck"]]);
	steps.push(["Vitest (WASM + UI/Core)", "npm", ["test"]]);
	steps.push(["Rust tests & src-tauri check", "npm", ["run", "test:rust"]]);
	steps.push(["Spec compliance check", "npm", ["run", "verify:spec"]]);
	if (!skipLint) {
		steps.push(["Rust linters", "npm", ["run", "lint:rust"]]);
	}
}

if (runLive) {
	steps.push(["Live MCP smoke QA", "node", ["scripts/qa-live.mjs"]]);
}

const results = [];
let hasFailure = false;

for (const [label, cmd, cmdArgs] of steps) {
	const res = runStep(label, cmd, cmdArgs);
	results.push(res);
	if (res.status !== "PASS") {
		hasFailure = true;
	}
}

console.log("\n================ QA SUMMARY ================");
for (const r of results) {
	const icon = r.status === "PASS" ? "✅" : "❌";
	console.log(
		`${icon} ${r.label.padEnd(32, " ")} ${r.status} (${r.elapsedSec}s)`,
	);
}

console.log("\n📋 Manual / Next-Step QA Guide:");
if (!runLive) {
	console.log("  - Desktop live check (with app running): npm run qa:live");
}
if (changedFiles.some((f) => WINDOW_RE.test(f))) {
	console.log(
		"  - [Window/Balloon changed] Verify Ctrl drag snap, #coord-popup, Ctrl+Shift+F10/F12 reset, and work_area bounds (or run npm run qa:live).",
	);
}
if (changedFiles.some((f) => GHOST_RE.test(f))) {
	console.log(
		"  - [Ghost/SHIORI changed] Verify ghost switch, SakuraScript playback, and choice click on mock_nanai.",
	);
}
if (changedFiles.some((f) => ANDROID_RE.test(f))) {
	console.log(
		"  - [Android changed] Check device & overlay permission: npm run qa:android",
	);
}
console.log(
	"  - Full checklist: docs/doc/developer/release-and-ops/qa-guide.md",
);

process.exit(hasFailure ? 1 : 0);
