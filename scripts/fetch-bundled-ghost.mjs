#!/usr/bin/env node
/**
 * Fetches external bundled ghost assets declared in assets/ghost/bundled-ghosts.json
 * from the upstream ghost repository (nanaisisi/nanai-ghost) and optional SHIORI binary
 * release (ukatech/satoriya-shiori).
 *
 * Usage:
 *   node scripts/fetch-bundled-ghost.mjs [options]
 *
 * Options:
 *   --force              Re-fetch even when local state matches the manifest
 *   --ensure             Only fetch when required ghost files are missing (preserves --local-repo / --skip-shiori)
 *   --check              Verify bundled ghost assets exist and match the manifest
 *   --skip-shiori        Do not download/place SHIORI DLL binaries (e.g. satori.dll)
 *   --include-dev-files  Keep files listed in .narignore (AGENTS.md, *.svg, etc.)
 *   --local-repo <path>  Copy ghost sources from a local nanai-ghost checkout instead of GitHub
 *   --manifest <path>    Override manifest path (default: assets/ghost/bundled-ghosts.json)
 *
 * Environment variables:
 *   NAM_GHOST_REPO_DIR   Default value for --local-repo
 *   NAM_SKIP_SHIORI=1    Same as --skip-shiori
 *   GITHUB_TOKEN / GH_TOKEN  Optional bearer token for GitHub downloads
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const defaultManifestPath = path.join(
	projectRoot,
	"assets",
	"ghost",
	"bundled-ghosts.json",
);

function resolveStatePath(manifestPath) {
	return path.join(path.dirname(manifestPath), ".bundled-ghosts.state.json");
}

function parseArgs(argv) {
	const opts = {
		force: false,
		ensure: false,
		check: false,
		skipShiori:
			process.env.NAM_SKIP_SHIORI === "1" ||
			process.env.NAM_SKIP_SHIORI === "true",
		includeDevFiles: false,
		localRepo: process.env.NAM_GHOST_REPO_DIR?.trim() || null,
		manifestPath: defaultManifestPath,
	};

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--force") {
			opts.force = true;
		} else if (arg === "--ensure") {
			opts.ensure = true;
		} else if (arg === "--check") {
			opts.check = true;
		} else if (arg === "--skip-shiori") {
			opts.skipShiori = true;
		} else if (arg === "--include-dev-files") {
			opts.includeDevFiles = true;
		} else if (arg === "--local-repo") {
			const next = argv[++i];
			if (!next) throw new Error("--local-repo requires a directory path");
			opts.localRepo = next;
		} else if (arg === "--manifest") {
			const next = argv[++i];
			if (!next) throw new Error("--manifest requires a file path");
			opts.manifestPath = path.resolve(projectRoot, next);
		} else if (arg === "-h" || arg === "--help") {
			console.log(
				[
					"Usage: node scripts/fetch-bundled-ghost.mjs [options]",
					"  --force              Re-fetch even if already up to date",
					"  --ensure             Only fetch when required ghost files are missing",
					"  --check              Verify bundled ghost assets match manifest",
					"  --skip-shiori        Skip downloading SHIORI DLL binary",
					"  --include-dev-files  Keep files excluded by .narignore",
					"  --local-repo <dir>   Read ghost sources from local checkout",
					"  --manifest <file>    Path to bundled-ghosts.json",
				].join("\n"),
			);
			process.exit(0);
		} else {
			throw new Error(`Unknown argument: ${arg}`);
		}
	}

	return opts;
}

function normalizePosix(relPath) {
	return relPath.replaceAll("\\", "/").replace(/^\/+/, "");
}

function assertSafeRelativePath(relPath) {
	const normalized = normalizePosix(relPath);
	if (
		!normalized ||
		normalized.includes("\0") ||
		/^[a-zA-Z]:/.test(normalized) ||
		normalized
			.split("/")
			.some((seg) => seg === "" || seg === "." || seg === "..")
	) {
		throw new Error(`Unsafe archive/relative path rejected: ${relPath}`);
	}
	return normalized;
}

/**
 * Minimal pure-Node ZIP parser supporting Stored (0) and Deflate (8) entries.
 */
function parseZipEntries(buffer) {
	const eocdSig = 0x06054b50;
	const cdSig = 0x02014b50;
	const lfhSig = 0x04034b50;

	const minEocdOffset = Math.max(0, buffer.length - 65557);
	let eocdOffset = -1;
	for (let i = buffer.length - 22; i >= minEocdOffset; i--) {
		if (buffer.readUInt32LE(i) === eocdSig) {
			eocdOffset = i;
			break;
		}
	}
	if (eocdOffset < 0) {
		throw new Error("Invalid ZIP archive: End of Central Directory not found");
	}

	const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
	const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

	const entries = [];
	let offset = cdOffset;
	for (let idx = 0; idx < totalEntries; idx++) {
		if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== cdSig) {
			throw new Error(`Invalid ZIP central directory entry at index ${idx}`);
		}

		const method = buffer.readUInt16LE(offset + 10);
		const compressedSize = buffer.readUInt32LE(offset + 20);
		const uncompressedSize = buffer.readUInt32LE(offset + 24);
		const nameLen = buffer.readUInt16LE(offset + 28);
		const extraLen = buffer.readUInt16LE(offset + 30);
		const commentLen = buffer.readUInt16LE(offset + 32);
		const localHeaderOffset = buffer.readUInt32LE(offset + 42);

		const name = buffer
			.subarray(offset + 46, offset + 46 + nameLen)
			.toString("utf8");
		offset += 46 + nameLen + extraLen + commentLen;

		if (name.endsWith("/")) {
			continue;
		}

		if (
			localHeaderOffset + 30 > buffer.length ||
			buffer.readUInt32LE(localHeaderOffset) !== lfhSig
		) {
			throw new Error(`Invalid ZIP local file header for ${name}`);
		}
		const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
		const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
		const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
		const dataEnd = dataStart + compressedSize;
		if (dataEnd > buffer.length) {
			throw new Error(`Truncated ZIP entry data for ${name}`);
		}

		entries.push({
			name,
			method,
			compressedSize,
			uncompressedSize,
			readData() {
				const slice = buffer.subarray(dataStart, dataEnd);
				if (method === 0) {
					return Buffer.from(slice);
				}
				if (method === 8) {
					return zlib.inflateRawSync(slice);
				}
				throw new Error(
					`Unsupported ZIP compression method ${method} for ${name}`,
				);
			},
		});
	}

	return entries;
}

function escapeRegex(str) {
	return str.replace(/[.+^${}()|[\]\\*?]/g, "\\$&");
}

function globToRegex(pattern) {
	const escaped = escapeRegex(pattern)
		.replaceAll("\\*", "[^/]*")
		.replaceAll("\\?", "[^/]");
	return new RegExp(`^${escaped}$`);
}

function parseNarIgnore(content) {
	const rules = [];
	for (const rawLine of content.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#") || line.startsWith("!")) {
			continue;
		}
		const anchored = line.startsWith("/");
		const dirOnly = line.endsWith("/");
		const clean = line.replace(/^\/+/, "").replace(/\/+$/, "");
		if (!clean) continue;
		rules.push({
			anchored,
			dirOnly,
			hasSlash: clean.includes("/"),
			regex: globToRegex(clean),
			raw: clean,
		});
	}
	return rules;
}

function isExcludedByNarIgnore(relPosixPath, rules) {
	const segments = relPosixPath.split("/");
	for (const rule of rules) {
		if (rule.dirOnly) {
			if (rule.anchored || rule.hasSlash) {
				if (
					relPosixPath.startsWith(`${rule.raw}/`) ||
					rule.regex.test(segments.slice(0, -1).join("/"))
				) {
					return true;
				}
			} else if (segments.slice(0, -1).some((seg) => rule.regex.test(seg))) {
				return true;
			}
			continue;
		}

		if (rule.anchored || rule.hasSlash) {
			if (rule.regex.test(relPosixPath)) {
				return true;
			}
		} else if (segments.some((seg) => rule.regex.test(seg))) {
			return true;
		}
	}
	return false;
}

async function downloadBuffer(url) {
	const headers = {
		"User-Agent": "nanai-android-mascot-fetch-bundled-ghost",
	};
	const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
	if (token && url.includes("github.com")) {
		headers.Authorization = `Bearer ${token}`;
	}

	const res = await fetch(url, { headers, redirect: "follow" });
	if (!res.ok) {
		throw new Error(
			`HTTP ${res.status} ${res.statusText} while fetching ${url}`,
		);
	}
	return Buffer.from(await res.arrayBuffer());
}

function sha256Hex(buffer) {
	return crypto.createHash("sha256").update(buffer).digest("hex");
}

function collectFilesFromLocalDir(rootDir, currentDir = rootDir, acc = []) {
	for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
		if (entry.name === ".git") continue;
		const fullPath = path.join(currentDir, entry.name);
		if (entry.isDirectory()) {
			collectFilesFromLocalDir(rootDir, fullPath, acc);
		} else if (entry.isFile()) {
			const rel = normalizePosix(path.relative(rootDir, fullPath));
			acc.push({
				relPath: rel,
				readData: () => fs.readFileSync(fullPath),
			});
		}
	}
	return acc;
}

async function loadGhostSourceFiles(ghost, opts) {
	if (opts.localRepo) {
		const localSourceDir = path.resolve(opts.localRepo, ghost.subpath);
		if (!fs.existsSync(localSourceDir)) {
			throw new Error(`Local ghost source not found: ${localSourceDir}`);
		}
		return {
			source: `local:${localSourceDir}`,
			files: collectFilesFromLocalDir(localSourceDir),
		};
	}

	const zipUrl = `https://codeload.github.com/${ghost.repository}/zip/${ghost.ref}`;
	console.log(`Downloading ${ghost.id} from ${zipUrl} ...`);
	const zipBuf = await downloadBuffer(zipUrl);
	const entries = parseZipEntries(zipBuf);

	const subpathPrefix = `${normalizePosix(ghost.subpath)}/`;
	const files = [];
	for (const entry of entries) {
		const normalized = normalizePosix(entry.name);
		const slashIdx = normalized.indexOf("/");
		if (slashIdx < 0) continue;
		const withinRepo = normalized.slice(slashIdx + 1);
		if (!withinRepo.startsWith(subpathPrefix)) continue;
		const relPath = withinRepo.slice(subpathPrefix.length);
		if (!relPath) continue;
		files.push({
			relPath: assertSafeRelativePath(relPath),
			readData: () => entry.readData(),
		});
	}

	if (files.length === 0) {
		throw new Error(
			`No files found under '${ghost.subpath}' in ${ghost.repository}@${ghost.ref}`,
		);
	}

	return {
		source: `github:${ghost.repository}@${ghost.ref}`,
		files,
	};
}

async function fetchShioriBinary(shioriSpec) {
	const url = `https://github.com/${shioriSpec.repository}/releases/download/${shioriSpec.tag}/${shioriSpec.assetName}`;
	console.log(
		`Downloading ${shioriSpec.binaryName} (${shioriSpec.repository}@${shioriSpec.tag}) ...`,
	);
	const zipBuf = await downloadBuffer(url);
	const actualSha = sha256Hex(zipBuf);
	if (
		shioriSpec.sha256 &&
		actualSha.toLowerCase() !== shioriSpec.sha256.toLowerCase()
	) {
		throw new Error(
			`SHA-256 mismatch for ${shioriSpec.assetName}: expected ${shioriSpec.sha256}, got ${actualSha}`,
		);
	}

	const entries = parseZipEntries(zipBuf);
	const targetLower = shioriSpec.binaryName.toLowerCase();
	const match = entries.find(
		(e) =>
			path.posix.basename(normalizePosix(e.name)).toLowerCase() === targetLower,
	);
	if (!match) {
		const sample = entries
			.slice(0, 10)
			.map((e) => e.name)
			.join(", ");
		throw new Error(
			`${shioriSpec.binaryName} not found inside ${shioriSpec.assetName} (sample entries: ${sample})`,
		);
	}
	return match.readData();
}

function readState(statePath) {
	if (!fs.existsSync(statePath)) return null;
	try {
		return JSON.parse(fs.readFileSync(statePath, "utf8"));
	} catch {
		return null;
	}
}

function expectedGhostState(ghost, opts) {
	return {
		repository: ghost.repository,
		ref: opts.localRepo ? "local" : ghost.ref,
		subpath: ghost.subpath,
		includeDevFiles: opts.includeDevFiles,
		includeShiori: Boolean(ghost.shiori && !opts.skipShiori),
		shioriTag: ghost.shiori && !opts.skipShiori ? ghost.shiori.tag : null,
		shioriSha256: ghost.shiori && !opts.skipShiori ? ghost.shiori.sha256 : null,
	};
}

function verifyGhostFiles(ghost, opts) {
	const targetDir = path.resolve(projectRoot, ghost.targetDir);
	const missing = [];
	for (const rel of ghost.requiredFiles ?? []) {
		if (!fs.existsSync(path.join(targetDir, rel))) {
			missing.push(rel);
		}
	}
	if (ghost.shiori && !opts.skipShiori) {
		if (!fs.existsSync(path.join(targetDir, ghost.shiori.targetRelativePath))) {
			missing.push(ghost.shiori.targetRelativePath);
		}
		if (
			ghost.shiori.licenseRelativePath &&
			!fs.existsSync(path.join(targetDir, ghost.shiori.licenseRelativePath))
		) {
			missing.push(ghost.shiori.licenseRelativePath);
		}
	}
	return missing;
}

function isGhostUpToDate(ghost, prevState, opts) {
	if (opts.force || opts.localRepo) return false;
	const expected = expectedGhostState(ghost, opts);
	const current = prevState?.ghosts?.[ghost.id];
	if (!current) return false;
	for (const [key, val] of Object.entries(expected)) {
		if (current[key] !== val) return false;
	}
	return verifyGhostFiles(ghost, opts).length === 0;
}

function writeFilesToDir(dir, fileList) {
	fs.mkdirSync(dir, { recursive: true });
	for (const item of fileList) {
		const safeRel = assertSafeRelativePath(item.relPath);
		const dest = path.join(dir, ...safeRel.split("/"));
		fs.mkdirSync(path.dirname(dest), { recursive: true });
		fs.writeFileSync(dest, item.readData());
	}
}

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	const manifest = JSON.parse(fs.readFileSync(opts.manifestPath, "utf8"));
	if (!Array.isArray(manifest.ghosts) || manifest.ghosts.length === 0) {
		throw new Error(`No ghosts defined in ${opts.manifestPath}`);
	}

	const statePath = resolveStatePath(opts.manifestPath);
	const prevState = readState(statePath);

	if (opts.check) {
		let ok = true;
		for (const ghost of manifest.ghosts) {
			const missing = verifyGhostFiles(ghost, opts);
			const stateMatches = isGhostUpToDate(ghost, prevState, {
				...opts,
				force: false,
				localRepo: null,
			});
			if (missing.length > 0) {
				console.error(
					`[missing] ${ghost.id}: missing files: ${missing.join(", ")}`,
				);
				ok = false;
			} else if (!stateMatches) {
				console.error(
					`[stale] ${ghost.id}: local state does not match ${path.relative(projectRoot, opts.manifestPath)}`,
				);
				ok = false;
			} else {
				console.log(
					`[ok] ${ghost.id} (${ghost.repository}@${ghost.ref.slice(0, 7)})`,
				);
			}
		}
		if (!ok) {
			console.error(
				"Run 'npm run fetch:bundled-ghost' to fetch external bundled ghosts.",
			);
			process.exit(1);
		}
		return;
	}

	const nextState = {
		schemaVersion: manifest.schemaVersion,
		updatedAt: new Date().toISOString(),
		ghosts: { ...(prevState?.ghosts ?? {}) },
	};

	for (const ghost of manifest.ghosts) {
		const targetDir = path.resolve(projectRoot, ghost.targetDir);

		if (opts.ensure && !opts.force) {
			const missingCore = verifyGhostFiles(ghost, {
				...opts,
				skipShiori: true,
			});
			if (missingCore.length === 0) {
				console.log(`[skip] ${ghost.id} already present (--ensure)`);
				continue;
			}
		}

		if (isGhostUpToDate(ghost, prevState, opts)) {
			console.log(
				`[skip] ${ghost.id} is already up to date (${ghost.repository}@${ghost.ref.slice(0, 7)})`,
			);
			continue;
		}

		const { source, files } = await loadGhostSourceFiles(ghost, opts);

		let filteredFiles = files;
		if (!opts.includeDevFiles) {
			const narIgnoreEntry = files.find((f) => f.relPath === ".narignore");
			const rules = narIgnoreEntry
				? parseNarIgnore(narIgnoreEntry.readData().toString("utf8"))
				: [];
			filteredFiles = files.filter(
				(f) => !isExcludedByNarIgnore(f.relPath, rules),
			);
		}

		const stagingDir = path.join(
			path.dirname(targetDir),
			`.${ghost.id}.staging-${process.pid}`,
		);
		fs.rmSync(stagingDir, { recursive: true, force: true });

		try {
			writeFilesToDir(stagingDir, filteredFiles);

			if (ghost.shiori && !opts.skipShiori) {
				const shioriBuf = await fetchShioriBinary(ghost.shiori);
				const shioriDest = path.join(
					stagingDir,
					...assertSafeRelativePath(ghost.shiori.targetRelativePath).split("/"),
				);
				fs.mkdirSync(path.dirname(shioriDest), { recursive: true });
				fs.writeFileSync(shioriDest, shioriBuf);
			}

			// Validate required files before swapping into place
			for (const rel of ghost.requiredFiles ?? []) {
				const checkPath = path.join(stagingDir, ...rel.split("/"));
				if (!fs.existsSync(checkPath)) {
					throw new Error(
						`Required file missing in fetched ghost '${ghost.id}': ${rel}`,
					);
				}
			}

			fs.rmSync(targetDir, { recursive: true, force: true });
			fs.renameSync(stagingDir, targetDir);
		} catch (err) {
			fs.rmSync(stagingDir, { recursive: true, force: true });
			throw err;
		}

		nextState.ghosts[ghost.id] = {
			...expectedGhostState(ghost, opts),
			source,
			fileCount:
				filteredFiles.length + (ghost.shiori && !opts.skipShiori ? 1 : 0),
		};

		console.log(
			`[ok] Fetched ${ghost.id} -> ${ghost.targetDir} (${nextState.ghosts[ghost.id].fileCount} files, source=${source})`,
		);
	}

	fs.mkdirSync(path.dirname(statePath), { recursive: true });
	fs.writeFileSync(statePath, `${JSON.stringify(nextState, null, "\t")}\n`);
}

main().catch((err) => {
	console.error(`fetch-bundled-ghost failed: ${err.message}`);
	process.exit(1);
});
