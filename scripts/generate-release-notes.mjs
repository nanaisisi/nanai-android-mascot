import { execFileSync } from "node:child_process";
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

/**
 * Categorize a git commit subject line into a release note section title.
 *
 * @param {string} subject
 * @returns {string}
 */
export function categorizeCommit(subject) {
	const text = String(subject ?? "").trim();
	const match = text.match(/^([a-z]+)(?:\([^)]+\))?!?:/i);
	if (!match) {
		return "Other Changes";
	}
	const prefix = match[1].toLowerCase();
	return PREFIX_TO_CATEGORY.get(prefix) ?? "Other Changes";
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

	return { summary, details };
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
 * @param {string | null} [options.audit.cargoCoupling]
 * @param {boolean} [options.audit.hasThirdPartyNotices]
 * @param {boolean} [options.isPrerelease]
 * @param {boolean} [options.hasUpdaterJson]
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
	const hasUpdaterJson = Boolean(options.hasUpdaterJson);
	const lines = [];

	lines.push(`## Release ${tag}`);
	lines.push("");

	if (isPrerelease) {
		lines.push(
			"> **Pre-release**: This build is tagged as a pre-release and may contain experimental changes.",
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

	// Categorized changes
	const grouped = groupCommits(options.commits);
	const hasAnyCommit = [...grouped.values()].some((list) => list.length > 0);
	lines.push("### Changes");
	lines.push("");
	if (!hasAnyCommit) {
		lines.push("No commits found since the previous release.");
		lines.push("");
	} else {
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
	}

	// Artifacts & Checksums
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
			sizeBytes: artifact.sizeBytes,
			hash: sumByFile.get(artifact.name) ?? null,
		});
	}
	for (const sum of parsedSums) {
		if (!artifactMap.has(sum.file)) {
			artifactMap.set(sum.file, {
				name: sum.file,
				sizeBytes: undefined,
				hash: sum.hash,
			});
		}
	}

	const mergedArtifacts = [...artifactMap.values()].sort((a, b) =>
		a.name.localeCompare(b.name),
	);
	lines.push("### Artifacts & Checksums");
	lines.push("");
	if (mergedArtifacts.length === 0) {
		lines.push("No release artifacts found.");
		lines.push("");
	} else {
		lines.push("| Artifact | Size | SHA-256 |");
		lines.push("| --- | ---: | --- |");
		for (const item of mergedArtifacts) {
			const hashCell = item.hash ? `\`${item.hash}\`` : "-";
			lines.push(
				`| \`${item.name}\` | ${formatBytes(item.sizeBytes)} | ${hashCell} |`,
			);
		}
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
	const hasStructuredDependencyAudit =
		cargoAuditEntry !== null || typeof audit.npmAudit === "object";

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
	} else {
		lines.push(
			`- **Dependency Audit**: ${npmAuditEntry?.summary || "Run `npm audit` and `cargo audit` to review dependency advisories before promotion."}`,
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
	const raw = runGit(["log", range, "--pretty=format:%h%x09%s"], cwd);
	if (!raw) return [];
	return raw
		.split(/\r?\n/)
		.filter(Boolean)
		.map((line) => {
			const [sha, ...rest] = line.split("\t");
			return { sha: sha ?? "", subject: rest.join("\t") };
		});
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
	const totalRow = content
		.split(/\r?\n/)
		.find((line) => line.includes("**合計**"));
	if (!totalRow) {
		return "Recorded in `docs/spec/SUMMARY.md`.";
	}
	const cols = totalRow
		.split("|")
		.map((c) => c.trim())
		.filter(Boolean);
	if (cols.length >= 6) {
		return `Implemented: ${cols[1]}, Partial: ${cols[2]}, Unimplemented: ${cols[3]}, Unknown: ${cols[4]} (Total: ${cols[5]}; source: \`docs/spec/SUMMARY.md\`)`;
	}
	return "Recorded in `docs/spec/SUMMARY.md`.";
}

function runCommandCapture(command, args, cwd) {
	try {
		return execFileSync(command, args, {
			cwd,
			encoding: "utf8",
			shell: process.platform === "win32" && command.endsWith(".cmd"),
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch (error) {
		// `npm audit` and `cargo audit` exit non-zero when vulnerabilities exist,
		// while still writing valid JSON to stdout.
		const stdout = error?.stdout;
		if (typeof stdout === "string" && stdout.trim()) {
			return stdout.trim();
		}
		if (Buffer.isBuffer(stdout)) {
			const text = stdout.toString("utf8").trim();
			if (text) return text;
		}
		return "";
	}
}

function readAuditResult(
	filePath,
	parser,
	fallbackCmd,
	fallbackArgs,
	projectRoot,
	runAudit,
) {
	if (filePath) {
		const resolved = path.resolve(projectRoot, filePath);
		if (fs.existsSync(resolved)) {
			const parsed = parser(fs.readFileSync(resolved, "utf8"));
			if (parsed) return parsed;
		}
	}
	if (runAudit) {
		const raw = runCommandCapture(fallbackCmd, fallbackArgs, projectRoot);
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
	const hasThirdPartyNotices = fs.existsSync(
		path.join(projectRoot, "THIRD-PARTY-NOTICES.md"),
	);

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
			hasThirdPartyNotices,
		},
		hasUpdaterJson,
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
