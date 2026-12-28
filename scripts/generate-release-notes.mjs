import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CATEGORY_ORDER = [
	"Features",
	"Bug Fixes",
	"Performance & Refactor",
	"Tests & Quality",
	"Documentation",
	"CI & Build",
	"Other Changes",
];

const PREFIX_TO_CATEGORY = new Map([
	["feat", "Features"],
	["fix", "Bug Fixes"],
	["perf", "Performance & Refactor"],
	["refactor", "Performance & Refactor"],
	["test", "Tests & Quality"],
	["docs", "Documentation"],
	["ci", "CI & Build"],
	["build", "CI & Build"],
	["chore", "CI & Build"],
]);

const DOMAIN_RULES = [
	{
		category: "CI & Build",
		pattern:
			/\b(ci|workflow|github\s+actions|release|deps?|dependencies|dependabot|submodules?|cargo\.lock|package-lock)\b/i,
	},
	{
		category: "Documentation",
		pattern:
			/\b(docs?|readme|changelog|ukadoc|manual|guide|license|notices?)\b/i,
	},
	{
		category: "Tests & Quality",
		pattern:
			/\b(tests?|testing|lint|linter|fmt|format|clippy|biome|coverage|audit|vitest)\b/i,
	},
];

const VERB_RULES = [
	{
		category: "Bug Fixes",
		pattern: /^(fix|fixes|fixed|resolve|prevent|harden|patch|correct)\b/i,
	},
	{
		category: "Features",
		pattern: /^(feat|add|implement|support|enable|introduce)\b/i,
	},
	{
		category: "Performance & Refactor",
		pattern:
			/^(perf|refactor|improve|optimize|decup|decouple|clean|cleanup|simplify|rename|move|delete|remove|rm|drop|extract)\b/i,
	},
	{
		category: "Tests & Quality",
		pattern: /^(test|tests|lint|fmt|format|verify)\b/i,
	},
	{
		category: "Documentation",
		pattern: /^(docs?|readme)\b/i,
	},
	{
		category: "CI & Build",
		pattern: /^(ci|build|chore|bump|release|sync|ignore)\b/i,
	},
];

/**
 * Categorize a git commit subject line into a release note section title.
 * Supports both Conventional Commits (`feat:`, `fix:`, etc.) and informal
 * verb-first / keyword commit messages.
 *
 * @param {string} subject
 * @returns {string}
 */
export function categorizeCommit(subject) {
	const text = String(subject ?? "").trim();
	if (!text) {
		return "Other Changes";
	}
	const conventional = text.match(/^([a-z]+)(?:\([^)]+\))?!?:/i);
	if (conventional) {
		const prefix = conventional[1].toLowerCase();
		return PREFIX_TO_CATEGORY.get(prefix) ?? "Other Changes";
	}
	if (/^merge\b/i.test(text)) {
		return "Other Changes";
	}
	for (const rule of DOMAIN_RULES) {
		if (rule.pattern.test(text)) {
			return rule.category;
		}
	}
	for (const rule of VERB_RULES) {
		if (rule.pattern.test(text)) {
			return rule.category;
		}
	}
	return "Other Changes";
}

/**
 * Parse `sha256sum` output (`<hash>  <file>` or `<hash> *<file>`).
 *
 * @param {string} content
 * @returns {Array<{ hash: string, file: string }>}
 */
export function parseSha256Sums(content) {
	if (!content) {
		return [];
	}
	const entries = [];
	for (const rawLine of String(content).split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#")) {
			continue;
		}
		const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
		if (!match) {
			continue;
		}
		entries.push({
			hash: match[1].toLowerCase(),
			file: match[2].trim(),
		});
	}
	return entries;
}

/**
 * Parse `npm audit --json` output into a concise summary and detail list.
 *
 * @param {string | object | null | undefined} input
 * @returns {{ summary: string, details: string[] } | null}
 */
export function parseNpmAuditJson(input) {
	if (!input) {
		return null;
	}
	let data = input;
	if (typeof input === "string") {
		const trimmed = input.trim();
		if (!trimmed) {
			return null;
		}
		try {
			data = JSON.parse(trimmed);
		} catch {
			return null;
		}
	}
	if (!data || typeof data !== "object" || data.error) {
		return null;
	}

	const vulns = data.metadata?.vulnerabilities ?? {};
	const totalVulns = Number(vulns.total ?? 0);
	const totalDeps = data.metadata?.dependencies?.total;
	const scopeText =
		typeof totalDeps === "number" && Number.isFinite(totalDeps)
			? `${totalDeps} packages scanned`
			: "";

	if (totalVulns === 0) {
		return {
			summary: scopeText
				? `0 vulnerabilities (${scopeText})`
				: "0 vulnerabilities",
			details: [],
		};
	}

	const severityOrder = ["critical", "high", "moderate", "low", "info"];
	const breakdown = severityOrder
		.filter((sev) => Number(vulns[sev] ?? 0) > 0)
		.map((sev) => `${vulns[sev]} ${sev}`);

	const metaParts = [...breakdown, scopeText].filter(Boolean);
	const summary =
		metaParts.length > 0
			? `${totalVulns} vulnerabilities (${metaParts.join(", ")})`
			: `${totalVulns} vulnerabilities`;

	const details = [];
	const vulnEntries = Object.entries(data.vulnerabilities ?? {});
	for (const [pkgName, info] of vulnEntries.slice(0, 10)) {
		const severity = info?.severity ? String(info.severity) : "unknown";
		const range = info?.range ? ` (${info.range})` : "";
		details.push(`\`${pkgName}\`${range}: ${severity}`);
	}
	if (vulnEntries.length > 10) {
		details.push(`...and ${vulnEntries.length - 10} more`);
	}

	return { summary, details };
}

/**
 * Parse `cargo audit --json` output into a concise summary and detail list.
 *
 * @param {string | object | null | undefined} input
 * @returns {{ summary: string, details: string[] } | null}
 */
export function parseCargoAuditJson(input) {
	if (!input) {
		return null;
	}
	let data = input;
	if (typeof input === "string") {
		const trimmed = input.trim();
		if (!trimmed) {
			return null;
		}
		try {
			data = JSON.parse(trimmed);
		} catch {
			return null;
		}
	}
	if (!data || typeof data !== "object") {
		return null;
	}

	const vulnList = Array.isArray(data.vulnerabilities?.list)
		? data.vulnerabilities.list
		: [];
	const vulnCount = Number(data.vulnerabilities?.count ?? vulnList.length);
	const depCount = data.lockfile?.["dependency-count"];

	const warningParts = [];
	if (data.warnings && typeof data.warnings === "object") {
		for (const [kind, items] of Object.entries(data.warnings)) {
			if (Array.isArray(items) && items.length > 0) {
				warningParts.push(`${items.length} ${kind}`);
			}
		}
	}

	const metaParts = [];
	if (typeof depCount === "number" && Number.isFinite(depCount)) {
		metaParts.push(`${depCount} crates scanned`);
	}
	if (warningParts.length > 0) {
		metaParts.push(`warnings: ${warningParts.join(", ")}`);
	}

	const summary =
		metaParts.length > 0
			? `${vulnCount} vulnerabilities (${metaParts.join("; ")})`
			: `${vulnCount} vulnerabilities`;

	const details = [];
	for (const item of vulnList.slice(0, 10)) {
		const id = item?.advisory?.id ?? "RUSTSEC-UNKNOWN";
		const pkg = item?.package?.name ?? "unknown";
		const ver = item?.package?.version ? ` ${item.package.version}` : "";
		const title = item?.advisory?.title ? `: ${item.advisory.title}` : "";
		details.push(`\`${id}\` (\`${pkg}\`${ver})${title}`);
	}
	if (vulnList.length > 10) {
		details.push(`...and ${vulnList.length - 10} more`);
	}

	const warningDetails = [];
	if (data.warnings && typeof data.warnings === "object") {
		for (const [kind, items] of Object.entries(data.warnings)) {
			if (!Array.isArray(items) || items.length === 0) {
				continue;
			}
			for (const item of items) {
				if (!item || typeof item !== "object") {
					continue;
				}
				const advId = item.advisory?.id ? String(item.advisory.id) : "";
				const pkg = item.package?.name ? String(item.package.name) : "";
				const ver = item.package?.version ? ` ${item.package.version}` : "";
				const title = item.advisory?.title ? `: ${item.advisory.title}` : "";
				if (advId) {
					const pkgPart = pkg ? ` (\`${pkg}\`${ver})` : "";
					warningDetails.push(`[${kind}] \`${advId}\`${pkgPart}${title}`);
				} else if (pkg) {
					warningDetails.push(`[${kind}] \`${pkg}\`${ver}${title}`);
				}
			}
		}
	}
	for (const detail of warningDetails.slice(0, 15)) {
		details.push(detail);
	}
	if (warningDetails.length > 15) {
		details.push(`...and ${warningDetails.length - 15} more warnings`);
	}

	return { summary, details };
}

/**
 * Parse `cargo deny --format json check ...` NDJSON output into a concise
 * summary and grouped detail list.
 *
 * @param {string | Array<object> | null | undefined} input
 * @returns {{ summary: string, details: string[] } | null}
 */
export function parseCargoDenyJson(input) {
	if (!input) {
		return null;
	}
	const records = [];
	if (Array.isArray(input)) {
		for (const item of input) {
			if (item && typeof item === "object") {
				records.push(item);
			}
		}
	} else if (typeof input === "string") {
		for (const rawLine of input.split(/\r?\n/)) {
			const trimmed = rawLine.trim();
			if (!trimmed.startsWith("{")) {
				continue;
			}
			try {
				const parsed = JSON.parse(trimmed);
				if (parsed && typeof parsed === "object") {
					records.push(parsed);
				}
			} catch {
				// Ignore non-JSON lines (e.g., cargo lockfile progress output).
			}
		}
	} else if (typeof input === "object") {
		records.push(input);
	}

	if (records.length === 0) {
		return null;
	}

	let summaryFields = null;
	const diagnostics = [];
	for (const rec of records) {
		if (
			rec.type === "summary" &&
			rec.fields &&
			typeof rec.fields === "object"
		) {
			summaryFields = rec.fields;
		} else if (
			rec.type === "diagnostic" &&
			rec.fields &&
			typeof rec.fields === "object"
		) {
			diagnostics.push(rec.fields);
		}
	}

	if (!summaryFields && diagnostics.length === 0) {
		return null;
	}

	const checkOrder = ["advisories", "bans", "licenses", "sources"];
	const statusParts = [];
	let totalErrors = 0;
	let totalWarnings = 0;

	if (summaryFields) {
		for (const check of checkOrder) {
			const stats = summaryFields[check];
			if (!stats || typeof stats !== "object") {
				continue;
			}
			const errs = Number(stats.errors ?? 0);
			const warns = Number(stats.warnings ?? 0);
			totalErrors += Number.isFinite(errs) ? errs : 0;
			totalWarnings += Number.isFinite(warns) ? warns : 0;
			statusParts.push(`${check} ${errs > 0 ? "FAILED" : "ok"}`);
		}
	} else {
		for (const diag of diagnostics) {
			if (diag.severity === "error" || diag.severity === "bug") {
				totalErrors += 1;
			} else if (diag.severity === "warning") {
				totalWarnings += 1;
			}
		}
	}

	const countText = `${totalErrors} errors, ${totalWarnings} warnings`;
	const summary =
		statusParts.length > 0
			? `${statusParts.join(", ")} (${countText})`
			: countText;

	const errorDetails = [];
	const warningDetails = [];
	const duplicateCrates = [];
	let duplicateCount = 0;
	const configHintCounts = new Map();

	const formatDiag = (severityLabel, diag) => {
		const code = diag.code ? `\`${diag.code}\`: ` : "";
		const message = String(diag.message ?? "").trim() || "(no message)";
		const advId = diag.advisory?.id ? String(diag.advisory.id) : "";
		const advSuffix =
			advId && !message.includes(advId) ? ` (\`${advId}\`)` : "";
		return `[${severityLabel}] ${code}${message}${advSuffix}`;
	};

	for (const diag of diagnostics) {
		const sev = String(diag.severity ?? "").toLowerCase();
		const code = String(diag.code ?? "");
		if (sev === "error" || sev === "bug") {
			errorDetails.push(formatDiag("error", diag));
			continue;
		}
		if (sev !== "warning") {
			continue;
		}
		if (code === "duplicate") {
			duplicateCount += 1;
			const msg = String(diag.message ?? "");
			const match = msg.match(/crate '([^']+)'/);
			if (match?.[1] && !duplicateCrates.includes(match[1])) {
				duplicateCrates.push(match[1]);
			}
			continue;
		}
		if (/(not-detected|not-encountered|^unmatched-|^unused-)/.test(code)) {
			configHintCounts.set(code, (configHintCounts.get(code) ?? 0) + 1);
			continue;
		}
		warningDetails.push(formatDiag("warning", diag));
	}

	const details = [];
	for (const item of errorDetails.slice(0, 10)) {
		details.push(item);
	}
	if (errorDetails.length > 10) {
		details.push(`...and ${errorDetails.length - 10} more errors`);
	}

	for (const item of warningDetails.slice(0, 10)) {
		details.push(item);
	}
	if (warningDetails.length > 10) {
		details.push(`...and ${warningDetails.length - 10} more warnings`);
	}

	if (duplicateCount > 0) {
		const shown = duplicateCrates.slice(0, 10).map((c) => `\`${c}\``);
		const extraCount = duplicateCrates.length - shown.length;
		const crateList =
			shown.length > 0
				? ` (${shown.join(", ")}${extraCount > 0 ? `, ...and ${extraCount} more` : ""})`
				: "";
		details.push(
			`[warning] \`duplicate\`: ${duplicateCount} duplicate crate entries${crateList}`,
		);
	}

	if (configHintCounts.size > 0) {
		const hints = [...configHintCounts.entries()]
			.sort((a, b) => a[0].localeCompare(b[0]))
			.map(([code, count]) => `${count} \`${code}\``);
		details.push(`[warning] config hints: ${hints.join(", ")}`);
	}

	return { summary, details };
}

const ARTIFACT_ORDER = [
	"Windows (NSIS Installer)",
	"Windows (MSI Installer)",
	"Windows (Portable ZIP)",
	"Windows (PowerShell)",
	"Android (APK)",
	"Android (AAB)",
	"Updater / Signature",
	"Other",
];

/**
 * Classify a release artifact filename into a user-facing platform/purpose label.
 *
 * @param {string} name
 * @returns {string}
 */
export function classifyArtifact(name) {
	const lower = String(name ?? "").toLowerCase();
	if (
		lower.endsWith(".sig") ||
		lower.endsWith(".idsig") ||
		lower === "latest.json"
	) {
		return "Updater / Signature";
	}
	if (
		lower.endsWith("-setup.exe") ||
		(lower.endsWith(".exe") && !lower.includes("portable"))
	) {
		return "Windows (NSIS Installer)";
	}
	if (lower.endsWith(".msi")) {
		return "Windows (MSI Installer)";
	}
	if (lower.endsWith("-portable.zip") || lower.endsWith(".zip")) {
		return "Windows (Portable ZIP)";
	}
	if (lower.endsWith(".ps1")) {
		return "Windows (PowerShell)";
	}
	if (lower.endsWith(".apk")) {
		return "Android (APK)";
	}
	if (lower.endsWith(".aab")) {
		return "Android (AAB)";
	}
	return "Other";
}

/**
 * Format a byte count into a human-readable string.
 *
 * @param {number | null | undefined} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
	if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
		return "-";
	}
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	const units = ["KB", "MB", "GB"];
	let value = bytes / 1024;
	let unitIndex = 0;
	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}
	return `${value.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * Format an integer count with thousands separators.
 *
 * @param {number} value
 * @returns {string}
 */
function formatCount(value) {
	const num = Number(value);
	if (!Number.isFinite(num)) {
		return "0";
	}
	return Math.trunc(num).toLocaleString("en-US");
}

/**
 * Group commits into ordered category buckets.
 *
 * @param {Array<{ sha?: string, subject: string } | string>} commits
 * @returns {Map<string, Array<{ sha: string, subject: string }>>}
 */
function groupCommits(commits) {
	const grouped = new Map(CATEGORY_ORDER.map((cat) => [cat, []]));
	for (const item of commits ?? []) {
		const normalized =
			typeof item === "string"
				? { sha: "", subject: item.trim() }
				: {
						sha: String(item?.sha ?? "").trim(),
						subject: String(item?.subject ?? "").trim(),
					};
		if (!normalized.subject) {
			continue;
		}
		const category = categorizeCommit(normalized.subject);
		grouped.get(category).push(normalized);
	}
	return grouped;
}

/**
 * Build a concise one-line summary suitable for `latest.json` `notes`.
 *
 * @param {object} options
 * @param {string} [options.tag]
 * @param {Array<{ sha?: string, subject: string } | string>} [options.commits]
 * @returns {string}
 */
export function buildConciseSummary(options = {}) {
	const tag = options.tag || "unreleased";
	const grouped = groupCommits(options.commits);
	const total = [...grouped.values()].reduce(
		(acc, list) => acc + list.length,
		0,
	);
	if (total === 0) {
		return `Release ${tag}`;
	}
	const parts = [];
	const featCount = grouped.get("Features").length;
	const fixCount = grouped.get("Bug Fixes").length;
	if (featCount > 0) parts.push(`${featCount} features`);
	if (fixCount > 0) parts.push(`${fixCount} fixes`);
	const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
	return `Release ${tag}: ${total} changes${detail}`;
}

/**
 * Build full Markdown release notes from structured inputs.
 *
 * @param {object} options
 * @param {string} [options.tag]
 * @param {string | null} [options.previousTag]
 * @param {string | null} [options.repo]
 * @param {Array<{ sha?: string, subject: string } | string>} [options.commits]
 * @param {Array<{ name: string, sizeBytes?: number }>} [options.artifacts]
 * @param {Array<{ hash: string, file: string }> | string} [options.sha256Sums]
 * @param {object} [options.audit]
 * @param {string | null} [options.audit.specSummary]
 * @param {string | { summary: string, details?: string[] } | null} [options.audit.npmAudit]
 * @param {string | { summary: string, details?: string[] } | null} [options.audit.cargoAudit]
 * @param {string | { summary: string, details?: string[] } | null} [options.audit.cargoDeny]
 * @param {string | null} [options.audit.cargoCoupling]
 * @param {boolean} [options.audit.hasThirdPartyNotices]
 * @param {boolean} [options.isPrerelease]
 * @param {boolean} [options.hasUpdaterJson]
 * @param {string | null} [options.highlights]
 * @param {boolean} [options.groupCommitsByCategory]
 * @param {{ from?: string | null, to?: string, total: number, nonMerge: number, merge?: number } | null} [options.commitStats]
 * @returns {string}
 */
export function buildReleaseNotesMarkdown(options = {}) {
	const tag = options.tag || "unreleased";
	const previousTag = options.previousTag || null;
	const repo = options.repo || null;
	const isPrerelease =
		typeof options.isPrerelease === "boolean"
			? options.isPrerelease
			: tag.includes("-");
	const isDevelopmentRelease = /^v?0\./i.test(tag);
	const hasUpdaterJson = Boolean(options.hasUpdaterJson);
	const highlights =
		typeof options.highlights === "string" ? options.highlights.trim() : "";
	const groupCommitsByCategory = Boolean(options.groupCommitsByCategory);
	const lines = [];

	lines.push(`## Release ${tag}`);
	lines.push("");
	lines.push(
		"デスクトップマスコット規格「**伺か（UKAGAKA）**」の Android 向け互換環境を目指す、Tauri v2 + Rust 製アプリケーション **Nanai Android Mascot** のリリースです。",
	);
	lines.push("");

	if (isPrerelease) {
		lines.push("> [!WARNING]");
		lines.push(
			"> **Pre-release**: 本ビルドはプレリリース版です。実験的な変更や未検証の不具合が含まれる場合があります。",
		);
		lines.push("");
	} else if (isDevelopmentRelease) {
		lines.push("> [!WARNING]");
		lines.push(
			"> **開発版に関するご注意**: 本バージョンは開発段階のビルドです。未実装・未検証の仕様が残っており、Windows 版は未署名のため SmartScreen 警告が表示される場合があります。",
		);
		lines.push("");
	}

	if (isPrerelease || isDevelopmentRelease) {
		lines.push("> [!IMPORTANT]");
		lines.push(
			"> **フィードバック募集**: 著作権・ライセンス表記や管理体制、不具合報告は Issues / Discussions へお寄せください（個人開発のため対応可否はお約束できません）。",
		);
		lines.push("");
	}

	if (previousTag && repo) {
		lines.push(
			`Full Changelog: https://github.com/${repo}/compare/${previousTag}...${tag}`,
		);
		lines.push("");
	} else if (previousTag) {
		lines.push(`Changes since \`${previousTag}\`:`);
		lines.push("");
	}

	if (highlights) {
		lines.push("### 主な変更点 (Highlights)");
		lines.push("");
		lines.push(highlights);
		lines.push("");
	}

	if (isPrerelease || isDevelopmentRelease) {
		lines.push("### 既知の制限・注意点 (Known Limitations)");
		lines.push("");
		lines.push(
			"- **Windows 版**: 商用コード署名未導入のため、起動時に SmartScreen 警告が表示される場合があります。",
		);
		lines.push(
			"- **Android 版**: 実機・Release APK（R8 最適化有効）環境での継続 QA を進めている段階です。",
		);
		lines.push(
			"- **伺か / SSP 互換性**: 一部仕様は未実装・部分実装です。詳細はリポジトリ内の `docs/spec/SUMMARY.md` を参照してください。",
		);
		lines.push("");
	}

	// Artifacts & Checksums (reference section after prose)
	const parsedSums =
		typeof options.sha256Sums === "string"
			? parseSha256Sums(options.sha256Sums)
			: (options.sha256Sums ?? []);
	const sumByFile = new Map(parsedSums.map((s) => [s.file, s.hash]));
	const artifactMap = new Map();

	for (const artifact of options.artifacts ?? []) {
		if (!artifact?.name) continue;
		artifactMap.set(artifact.name, {
			name: artifact.name,
			category: classifyArtifact(artifact.name),
			sizeBytes: artifact.sizeBytes,
			hash: sumByFile.get(artifact.name) ?? null,
		});
	}
	for (const sum of parsedSums) {
		if (!artifactMap.has(sum.file)) {
			artifactMap.set(sum.file, {
				name: sum.file,
				category: classifyArtifact(sum.file),
				sizeBytes: undefined,
				hash: sum.hash,
			});
		}
	}

	const mergedArtifacts = [...artifactMap.values()].sort((a, b) => {
		const orderA = ARTIFACT_ORDER.indexOf(a.category);
		const orderB = ARTIFACT_ORDER.indexOf(b.category);
		if (orderA !== orderB) {
			return orderA - orderB;
		}
		return a.name.localeCompare(b.name);
	});
	lines.push("### 配布物とチェックサム (Artifacts & Checksums)");
	lines.push("");
	if (mergedArtifacts.length === 0) {
		lines.push("No release artifacts found.");
		lines.push("");
	} else {
		lines.push("| Type | Artifact | Size | SHA-256 |");
		lines.push("| --- | --- | ---: | --- |");
		for (const item of mergedArtifacts) {
			const hashCell = item.hash ? `\`${item.hash}\`` : "-";
			lines.push(
				`| ${item.category} | \`${item.name}\` | ${formatBytes(item.sizeBytes)} | ${hashCell} |`,
			);
		}
		lines.push("");
	}

	// Commit Log (collapsible by default because manual commits are concise)
	const normalizedCommits = (options.commits ?? [])
		.map((item) =>
			typeof item === "string"
				? { sha: "", subject: item.trim() }
				: {
						sha: String(item?.sha ?? "").trim(),
						subject: String(item?.subject ?? "").trim(),
					},
		)
		.filter((c) => c.subject.length > 0);

	lines.push("### 変更履歴 (Commit Log)");
	lines.push("");
	if (
		options.commitStats &&
		typeof options.commitStats === "object" &&
		Number.isFinite(Number(options.commitStats.total))
	) {
		const total = Math.max(0, Math.trunc(Number(options.commitStats.total)));
		const nonMerge = Math.max(
			0,
			Math.trunc(
				Number.isFinite(Number(options.commitStats.nonMerge))
					? Number(options.commitStats.nonMerge)
					: normalizedCommits.length,
			),
		);
		const merge =
			typeof options.commitStats.merge === "number" &&
			Number.isFinite(options.commitStats.merge)
				? Math.max(0, Math.trunc(options.commitStats.merge))
				: Math.max(0, total - nonMerge);
		const sinceTag = options.commitStats.from ?? previousTag;
		const scopeLabel = sinceTag ? `（\`${sinceTag}\` 以降）` : "";
		lines.push(
			`- **コミット数${scopeLabel}**: 全 ${formatCount(total)} 件（マージ除く ${formatCount(nonMerge)} 件 / マージ ${formatCount(merge)} 件）`,
		);
		lines.push("");
	}
	if (normalizedCommits.length === 0) {
		lines.push("No commits found since the previous release.");
		lines.push("");
	} else if (groupCommitsByCategory) {
		const grouped = groupCommits(normalizedCommits);
		for (const category of CATEGORY_ORDER) {
			const entries = grouped.get(category);
			if (!entries || entries.length === 0) {
				continue;
			}
			lines.push(`#### ${category}`);
			lines.push("");
			for (const entry of entries) {
				const shaPrefix = entry.sha ? `\`${entry.sha}\` ` : "";
				lines.push(`- ${shaPrefix}${entry.subject}`);
			}
			lines.push("");
		}
	} else {
		const summaryLabel = previousTag
			? `コミット一覧（${normalizedCommits.length} 件 / ${previousTag} 以降・マージ除く）`
			: `コミット一覧（${normalizedCommits.length} 件・マージ除く）`;
		lines.push("<details>");
		lines.push(`<summary>${summaryLabel}</summary>`);
		lines.push("");
		for (const entry of normalizedCommits) {
			const shaPrefix = entry.sha ? `\`${entry.sha}\` ` : "";
			lines.push(`- ${shaPrefix}${entry.subject}`);
		}
		lines.push("");
		lines.push("</details>");
		lines.push("");
	}

	// Release Audit
	const audit = options.audit ?? {};
	lines.push("### Release Audit");
	lines.push("");
	lines.push(
		`- **Spec Compliance**: ${audit.specSummary || "See `docs/spec/SUMMARY.md` (`npm run verify:spec`)."}`,
	);
	const normalizeAuditEntry = (entry) => {
		if (!entry) return null;
		if (typeof entry === "string") {
			return { summary: entry, details: [] };
		}
		if (typeof entry === "object" && entry.summary) {
			return {
				summary: entry.summary,
				details: Array.isArray(entry.details) ? entry.details : [],
			};
		}
		return null;
	};
	const npmAuditEntry = normalizeAuditEntry(audit.npmAudit);
	const cargoAuditEntry = normalizeAuditEntry(audit.cargoAudit);
	const cargoDenyEntry = normalizeAuditEntry(audit.cargoDeny);
	const hasStructuredDependencyAudit =
		cargoAuditEntry !== null ||
		cargoDenyEntry !== null ||
		(npmAuditEntry !== null && typeof audit.npmAudit === "object");

	if (hasStructuredDependencyAudit) {
		lines.push("- **Dependency Audit**:");
		if (npmAuditEntry) {
			lines.push(`  - **npm (\`npm audit\`)**: ${npmAuditEntry.summary}`);
			for (const detail of npmAuditEntry.details) {
				lines.push(`    - ${detail}`);
			}
		}
		if (cargoAuditEntry) {
			lines.push(`  - **Cargo (\`cargo audit\`)**: ${cargoAuditEntry.summary}`);
			for (const detail of cargoAuditEntry.details) {
				lines.push(`    - ${detail}`);
			}
		}
		if (cargoDenyEntry) {
			lines.push(
				`  - **Cargo Deny (\`cargo deny\`)**: ${cargoDenyEntry.summary}`,
			);
			for (const detail of cargoDenyEntry.details) {
				lines.push(`    - ${detail}`);
			}
		}
	} else {
		lines.push(
			`- **Dependency Audit**: ${npmAuditEntry?.summary || "Run `npm audit`, `cargo audit`, and `cargo deny` to review dependency advisories before promotion."}`,
		);
	}
	lines.push(
		`- **Architecture / Coupling**: ${audit.cargoCoupling || "Verified via `npm run lint:rust` (`cargo-coupling` / `deslop-please`)."}`,
	);
	lines.push(
		`- **Third-Party Notices**: ${audit.hasThirdPartyNotices !== false ? "`THIRD-PARTY-NOTICES.md` included in repository." : "`THIRD-PARTY-NOTICES.md` not found."}`,
	);
	lines.push(
		`- **Updater & Signing**: ${hasUpdaterJson ? "`latest.json` updater manifest generated for signed Windows artifacts." : "No `latest.json` updater manifest generated (unsigned or missing `.sig` artifact)."}`,
	);
	lines.push("");
	lines.push(
		"> **AI 関与について**: 本リリースノートは自動生成スクリプト（`scripts/generate-release-notes.mjs`）および AI の支援により構成されています。",
	);
	lines.push("");

	return `${lines.join("\n").trimEnd()}\n`;
}

function runGit(args, cwd) {
	try {
		return execFileSync("git", args, {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return "";
	}
}

function findPreviousTag(tag, cwd) {
	if (tag) {
		const prev = runGit(["describe", "--tags", "--abbrev=0", `${tag}^`], cwd);
		if (prev) return prev;
	}
	const tagsRaw = runGit(["tag", "--sort=-v:refname"], cwd);
	if (!tagsRaw) return null;
	const tags = tagsRaw.split(/\r?\n/).filter(Boolean);
	if (!tag) {
		return tags[0] ?? null;
	}
	const idx = tags.indexOf(tag);
	if (idx >= 0 && idx + 1 < tags.length) {
		return tags[idx + 1];
	}
	return tags.find((t) => t !== tag) ?? null;
}

function resolveGitRef(tag, cwd) {
	if (!tag) return "HEAD";
	const resolved = runGit(["rev-parse", "--verify", "--quiet", tag], cwd);
	return resolved ? tag : "HEAD";
}

function collectCommits(tag, previousTag, cwd) {
	const targetRef = resolveGitRef(tag, cwd);
	const range = previousTag ? `${previousTag}..${targetRef}` : targetRef;
	const raw = runGit(
		["log", "--no-merges", range, "--pretty=format:%h%x09%s"],
		cwd,
	);
	if (!raw) return [];
	return raw
		.split(/\r?\n/)
		.filter(Boolean)
		.map((line) => {
			const [sha, ...rest] = line.split("\t");
			return { sha: sha ?? "", subject: rest.join("\t") };
		});
}

function countCommitsInRange(range, cwd, noMerges = false) {
	const args = ["rev-list", "--count"];
	if (noMerges) {
		args.push("--no-merges");
	}
	args.push(range);
	const raw = runGit(args, cwd);
	const parsed = Number.parseInt(raw, 10);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Collect commit counts since the previous tag up to the target tag (or HEAD).
 *
 * @param {string} tag
 * @param {string | null} previousTag
 * @param {string} cwd
 * @returns {{ from: string | null, to: string, total: number, nonMerge: number, merge: number } | null}
 */
export function collectReleaseCommitStats(tag, previousTag, cwd) {
	const targetRef = resolveGitRef(tag, cwd);
	const targetSha = runGit(["rev-parse", `${targetRef}^{commit}`], cwd);
	if (!targetSha) {
		return null;
	}
	const range = previousTag ? `${previousTag}..${targetRef}` : targetRef;
	const total = countCommitsInRange(range, cwd, false);
	const nonMerge = countCommitsInRange(range, cwd, true);
	const merge = Math.max(0, total - nonMerge);
	return {
		from: previousTag || null,
		to: tag || "HEAD",
		total,
		nonMerge,
		merge,
	};
}

/**
 * Parse the `**合計**` row from `docs/spec/SUMMARY.md` into a concise one-line
 * spec compliance summary. Supports both the current 9-column format (with
 * `対象外` / `対象合計` / `合計`) and the legacy 6-column format.
 *
 * @param {string | null | undefined} content
 * @returns {string | null}
 */
export function parseSpecSummaryMarkdown(content) {
	if (!content) {
		return null;
	}
	const totalRow = String(content)
		.split(/\r?\n/)
		.find((line) => line.includes("**合計**"));
	if (!totalRow) {
		return "Recorded in `docs/spec/SUMMARY.md`.";
	}
	const cols = totalRow
		.split("|")
		.map((c) => c.trim())
		.filter(Boolean);
	if (cols.length >= 8) {
		const implNum = Number(cols[1].replace(/,/g, ""));
		const targetTotalNum = Number(cols[6].replace(/,/g, ""));
		const rate =
			Number.isFinite(implNum) &&
			Number.isFinite(targetTotalNum) &&
			targetTotalNum > 0
				? ` (${((implNum / targetTotalNum) * 100).toFixed(1)}%)`
				: "";
		return `Implemented: ${cols[1]} / ${cols[6]}${rate}, Partial: ${cols[2]}, Unimplemented: ${cols[3]}, Unknown: ${cols[4]}, Excluded: ${cols[5]} (Total: ${cols[7]}; source: \`docs/spec/SUMMARY.md\`)`;
	}
	if (cols.length >= 6) {
		const implNum = Number(cols[1].replace(/,/g, ""));
		const totalNum = Number(cols[5].replace(/,/g, ""));
		const rate =
			Number.isFinite(implNum) && Number.isFinite(totalNum) && totalNum > 0
				? ` (${((implNum / totalNum) * 100).toFixed(1)}%)`
				: "";
		return `Implemented: ${cols[1]} / ${cols[5]}${rate}, Partial: ${cols[2]}, Unimplemented: ${cols[3]}, Unknown: ${cols[4]} (source: \`docs/spec/SUMMARY.md\`)`;
	}
	return "Recorded in `docs/spec/SUMMARY.md`.";
}

function readSpecSummary(projectRoot, runSpecCheck) {
	if (runSpecCheck) {
		try {
			const out = execFileSync(
				"python",
				["scripts/verify_spec_compliance.py", "--dry-run", "--check-lists"],
				{
					cwd: projectRoot,
					encoding: "utf8",
					stdio: ["ignore", "pipe", "ignore"],
				},
			).trim();
			if (out) {
				const lastLine = out.split(/\r?\n/).filter(Boolean).pop();
				if (lastLine) {
					return `${lastLine} (\`verify_spec_compliance.py --dry-run --check-lists\`)`;
				}
			}
		} catch {
			// Fall back to SUMMARY.md below.
		}
	}

	const summaryPath = path.join(projectRoot, "docs", "spec", "SUMMARY.md");
	if (!fs.existsSync(summaryPath)) {
		return null;
	}
	const content = fs.readFileSync(summaryPath, "utf8");
	return parseSpecSummaryMarkdown(content);
}

function runCommandCapture(command, args, cwd, stream = "stdout") {
	const result = spawnSync(command, args, {
		cwd,
		encoding: "utf8",
		shell: process.platform === "win32" && command.endsWith(".cmd"),
		stdio: ["ignore", "pipe", "pipe"],
	});
	if (result.error) {
		return "";
	}
	const output = stream === "stderr" ? result.stderr : result.stdout;
	if (typeof output === "string" && output.trim()) {
		return output.trim();
	}
	if (Buffer.isBuffer(output)) {
		const text = output.toString("utf8").trim();
		if (text) return text;
	}
	return "";
}

function readAuditResult(
	filePath,
	parser,
	fallbackCmd,
	fallbackArgs,
	projectRoot,
	runAudit,
	stream = "stdout",
) {
	if (filePath) {
		const resolved = path.resolve(projectRoot, filePath);
		if (fs.existsSync(resolved)) {
			const parsed = parser(fs.readFileSync(resolved, "utf8"));
			if (parsed) return parsed;
		}
	}
	if (runAudit) {
		const raw = runCommandCapture(
			fallbackCmd,
			fallbackArgs,
			projectRoot,
			stream,
		);
		const parsed = parser(raw);
		if (parsed) return parsed;
	}
	return null;
}

function parseArgs(argv) {
	const parsed = {
		tag: process.env.GITHUB_REF_NAME || "",
		prevTag: "",
		assetsDir: "release_assets",
		out: "release_notes.md",
		repo: process.env.GITHUB_REPOSITORY || "",
		npmAuditJson: "",
		cargoAuditJson: "",
		cargoDenyJson: "",
		highlightsFile: "",
		runSpecCheck: false,
		runAudit: false,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		const next = argv[i + 1];
		if (arg === "--tag" && next) {
			parsed.tag = next;
			i += 1;
		} else if (arg === "--prev-tag" && next) {
			parsed.prevTag = next;
			i += 1;
		} else if (arg === "--assets-dir" && next) {
			parsed.assetsDir = next;
			i += 1;
		} else if (arg === "--out" && next) {
			parsed.out = next;
			i += 1;
		} else if (arg === "--repo" && next) {
			parsed.repo = next;
			i += 1;
		} else if (arg === "--npm-audit-json" && next) {
			parsed.npmAuditJson = next;
			i += 1;
		} else if (arg === "--cargo-audit-json" && next) {
			parsed.cargoAuditJson = next;
			i += 1;
		} else if (arg === "--cargo-deny-json" && next) {
			parsed.cargoDenyJson = next;
			i += 1;
		} else if (arg === "--highlights-file" && next) {
			parsed.highlightsFile = next;
			i += 1;
		} else if (arg === "--run-spec-check") {
			parsed.runSpecCheck = true;
		} else if (arg === "--run-audit") {
			parsed.runAudit = true;
		}
	}
	return parsed;
}

function main() {
	const __dirname = path.dirname(fileURLToPath(import.meta.url));
	const projectRoot = path.resolve(__dirname, "..");
	const args = parseArgs(process.argv.slice(2));

	const tag =
		args.tag ||
		runGit(["describe", "--tags", "--exact-match"], projectRoot) ||
		"HEAD";
	const previousTag =
		args.prevTag || findPreviousTag(tag === "HEAD" ? "" : tag, projectRoot);
	const commits = collectCommits(
		tag === "HEAD" ? "" : tag,
		previousTag,
		projectRoot,
	);
	const commitStats = collectReleaseCommitStats(
		tag === "HEAD" ? "" : tag,
		previousTag,
		projectRoot,
	);

	const assetsPath = path.resolve(projectRoot, args.assetsDir);
	let artifacts = [];
	let sha256Sums = [];
	let hasUpdaterJson = false;

	if (fs.existsSync(assetsPath) && fs.statSync(assetsPath).isDirectory()) {
		const entries = fs.readdirSync(assetsPath);
		hasUpdaterJson = entries.includes("latest.json");
		const sumsPath = path.join(assetsPath, "SHA256SUMS.txt");
		if (fs.existsSync(sumsPath)) {
			sha256Sums = parseSha256Sums(fs.readFileSync(sumsPath, "utf8"));
		}
		artifacts = entries
			.filter((name) => name !== "SHA256SUMS.txt")
			.map((name) => {
				const full = path.join(assetsPath, name);
				const stat = fs.statSync(full);
				return stat.isFile() ? { name, sizeBytes: stat.size } : null;
			})
			.filter(Boolean);
	}

	const specSummary = readSpecSummary(projectRoot, args.runSpecCheck);
	const npmAudit = readAuditResult(
		args.npmAuditJson,
		parseNpmAuditJson,
		process.platform === "win32" ? "npm.cmd" : "npm",
		["audit", "--package-lock-only", "--json"],
		projectRoot,
		args.runAudit,
	);
	const cargoAudit = readAuditResult(
		args.cargoAuditJson,
		parseCargoAuditJson,
		"cargo",
		["audit", "--json"],
		projectRoot,
		args.runAudit,
	);
	const cargoDeny = readAuditResult(
		args.cargoDenyJson,
		parseCargoDenyJson,
		"cargo",
		[
			"deny",
			"--log-level",
			"warn",
			"--format",
			"json",
			"--manifest-path",
			"./Cargo.toml",
			"--all-features",
			"check",
			"advisories",
			"bans",
			"licenses",
			"sources",
		],
		projectRoot,
		args.runAudit,
		"stderr",
	);
	const hasThirdPartyNotices = fs.existsSync(
		path.join(projectRoot, "THIRD-PARTY-NOTICES.md"),
	);
	let highlights = null;
	if (args.highlightsFile) {
		const resolvedHighlights = path.resolve(projectRoot, args.highlightsFile);
		if (fs.existsSync(resolvedHighlights)) {
			highlights = fs.readFileSync(resolvedHighlights, "utf8");
		}
	}

	const markdown = buildReleaseNotesMarkdown({
		tag,
		previousTag,
		repo: args.repo || null,
		commits,
		artifacts,
		sha256Sums,
		audit: {
			specSummary,
			npmAudit,
			cargoAudit,
			cargoDeny,
			hasThirdPartyNotices,
		},
		hasUpdaterJson,
		highlights,
		commitStats,
	});

	const outPath = path.resolve(projectRoot, args.out);
	fs.writeFileSync(outPath, markdown, "utf8");
	console.log(
		`Generated ${args.out} (${commits.length} commits, ${artifacts.length} artifacts)`,
	);
}

const isMain =
	process.argv[1] &&
	pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url;

if (isMain) {
	main();
}
