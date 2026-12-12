#!/usr/bin/env node
/**
 * Lightweight pre-commit CI runner.
 * Runs fast checks scoped to staged files (or all checks with `--all`).
 */

import { execFileSync, spawnSync } from "node:child_process";

const runAll = process.argv.includes("--all");
const isWindows = process.platform === "win32";

function getStagedFiles() {
	const out = execFileSync(
		"git",
		["diff", "--cached", "--name-only", "--diff-filter=ACM"],
		{ encoding: "utf8" },
	);
	return out
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
}

function quoteShellArg(arg) {
	if (/^[A-Za-z0-9_./:-]+$/.test(arg)) {
		return arg;
	}
	return `"${arg.replace(/"/g, '\\"')}"`;
}

function runCheck(label, cmd, args) {
	console.log(`\n▶ ${label}`);
	const start = Date.now();
	const needsShell = isWindows && (cmd === "npm" || cmd === "npx");
	const result = needsShell
		? spawnSync([cmd, ...args.map(quoteShellArg)].join(" "), {
				stdio: "inherit",
				shell: true,
			})
		: spawnSync(cmd, args, { stdio: "inherit" });
	const elapsed = ((Date.now() - start) / 1000).toFixed(2);

	if (result.error) {
		console.error(`❌ ${label} failed to start: ${result.error.message}`);
		return false;
	}
	if (result.status !== 0) {
		console.error(`❌ ${label} failed (${elapsed}s)`);
		return false;
	}
	console.log(`✅ ${label} passed (${elapsed}s)`);
	return true;
}

const stagedFiles = runAll ? [] : getStagedFiles();

if (!runAll && stagedFiles.length === 0) {
	console.log("ℹ️ No staged files; skipping pre-commit CI.");
	process.exit(0);
}

const BIOME_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|css|json|jsonc)$/i;
const TS_RE = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$|\.(ts|tsx|mts|cts)$/i;
const FRONTEND_BUILD_RE = /^(?:ui\/|vite\.config\.|index\.html$)/i;
const UI_VERIFY_RE = /^(?:ui\/|tests\/ui\/)/i;
const RS_RE = /\.rs$/i;
const DOCS_RE = /^docs\//;

const biomeTargets = runAll
	? []
	: stagedFiles.filter((file) => BIOME_EXT_RE.test(file));
const hasTsChanges = runAll || stagedFiles.some((file) => TS_RE.test(file));
const hasFrontendBuildChanges =
	runAll || stagedFiles.some((file) => FRONTEND_BUILD_RE.test(file));
const hasUiVerifyChanges =
	runAll || stagedFiles.some((file) => UI_VERIFY_RE.test(file));
const hasRsChanges = runAll || stagedFiles.some((file) => RS_RE.test(file));
const hasDocsChanges = runAll || stagedFiles.some((file) => DOCS_RE.test(file));

const checks = [];

if (runAll) {
	checks.push(() =>
		runCheck("Biome lint (all)", "npx", ["@biomejs/biome", "lint"]),
	);
} else if (biomeTargets.length > 0) {
	// Use `lint` instead of `check` so Windows `core.autocrlf=true` CRLF checkouts
	// do not trigger false-positive line-ending format failures.
	checks.push(() =>
		runCheck("Biome lint (staged)", "npx", [
			"@biomejs/biome",
			"lint",
			"--no-errors-on-unmatched",
			...biomeTargets,
		]),
	);
}

if (hasTsChanges) {
	checks.push(() =>
		runCheck("TypeScript typecheck", "npm", ["run", "typecheck"]),
	);
}

if (hasUiVerifyChanges) {
	checks.push(() =>
		runCheck("UI verification tests", "npm", ["run", "verify:ui"]),
	);
}

if (hasFrontendBuildChanges) {
	checks.push(() => runCheck("Vite build", "npx", ["vite", "build"]));
}

if (hasRsChanges) {
	checks.push(() => runCheck("Rust fmt check", "cargo", ["fmt", "--check"]));
}

if (hasDocsChanges) {
	checks.push(() =>
		runCheck("Spec compliance check", "npm", ["run", "verify:spec"]),
	);
}

if (checks.length === 0) {
	console.log("ℹ️ No relevant staged files for pre-commit CI.");
	process.exit(0);
}

for (const check of checks) {
	if (!check()) {
		process.exit(1);
	}
}

console.log("\n✅ All pre-commit CI checks passed.");
