import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const outJsonPath = path.join(
	projectRoot,
	"ui",
	"ts",
	"generated",
	"third-party-licenses.json",
);
const outNoticePath = path.join(projectRoot, "THIRD-PARTY-NOTICES.md");
const tempCargoAboutJson = path.join(
	projectRoot,
	"ui",
	"ts",
	"generated",
	".cargo-about-raw.json",
);

function readPackageJsonDeps() {
	const pkgPath = path.join(projectRoot, "package.json");
	const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
	const deps = pkg.dependencies || {};
	const items = [];

	for (const [name, versionRange] of Object.entries(deps)) {
		const modPkgPath = path.join(
			projectRoot,
			"node_modules",
			...name.split("/"),
			"package.json",
		);
		let version = String(versionRange);
		let license = "Apache-2.0 OR MIT";
		let repository = `https://www.npmjs.com/package/${name}`;
		let licenseText = "";

		if (fs.existsSync(modPkgPath)) {
			const modPkg = JSON.parse(fs.readFileSync(modPkgPath, "utf8"));
			if (modPkg.version) version = modPkg.version;
			if (typeof modPkg.license === "string") license = modPkg.license;
			if (typeof modPkg.repository === "string") {
				repository = modPkg.repository;
			} else if (modPkg.repository?.url) {
				repository = modPkg.repository.url
					.replace(/^git\+/, "")
					.replace(/\.git$/, "");
			}
			const modDir = path.dirname(modPkgPath);
			for (const candidate of [
				"LICENSE",
				"LICENSE.md",
				"LICENSE-MIT",
				"LICENSE-APACHE",
				"license",
			]) {
				const p = path.join(modDir, candidate);
				if (fs.existsSync(p)) {
					licenseText = fs.readFileSync(p, "utf8").trim();
					break;
				}
			}
		}

		items.push({
			category: "frontend",
			name,
			version,
			licenseId: license,
			licenseName: license,
			repository,
			text: licenseText || `${name} (${version}) is licensed under ${license}.`,
		});
	}

	return items;
}

function normalizeGradleLicenseName(rawName) {
	const text = String(rawName || "").trim();
	if (!text) return "";
	if (/apache[- ]2\.0|the apache software license, version 2\.0/i.test(text)) {
		return "Apache-2.0";
	}
	if (/mit license|^mit$/i.test(text)) {
		return "MIT";
	}
	return text;
}

function readGradlePomMetadata(group, artifact, version) {
	const gradleHome =
		process.env.GRADLE_USER_HOME || path.join(os.homedir(), ".gradle");
	const artifactDir = path.join(
		gradleHome,
		"caches",
		"modules-2",
		"files-2.1",
		group,
		artifact,
		version,
	);
	if (!fs.existsSync(artifactDir)) {
		return null;
	}
	for (const hashDir of fs.readdirSync(artifactDir)) {
		const candidate = path.join(
			artifactDir,
			hashDir,
			`${artifact}-${version}.pom`,
		);
		if (!fs.existsSync(candidate)) continue;
		const xml = fs.readFileSync(candidate, "utf8");
		const licMatch = xml.match(
			/<licenses>[\s\S]*?<license>[\s\S]*?<name>([^<]+)<\/name>/i,
		);
		const scmMatch = xml.match(/<scm>[\s\S]*?<url>([^<]+)<\/url>/i);
		const urlMatch = xml.match(/<url>([^<]+)<\/url>/i);
		return {
			license: licMatch ? normalizeGradleLicenseName(licMatch[1]) : "",
			repository: (scmMatch?.[1] || urlMatch?.[1] || "").trim(),
		};
	}
	return null;
}

function defaultAndroidRepo(group, artifact) {
	if (group.startsWith("androidx.")) {
		return `https://developer.android.com/jetpack/androidx/releases/${group.replace("androidx.", "").split(".")[0]}`;
	}
	if (group === "com.google.android.material") {
		return "https://github.com/material-components/material-components-android";
	}
	if (group.startsWith("org.jetbrains.kotlin")) {
		return "https://github.com/JetBrains/kotlin";
	}
	return `https://mvnrepository.com/artifact/${group}/${artifact}`;
}

function readAndroidGradleDeps() {
	const gradleFiles = [
		path.join(
			projectRoot,
			"src-tauri",
			"gen",
			"android",
			"app",
			"build.gradle.kts",
		),
		path.join(
			projectRoot,
			"src-tauri",
			"gen",
			"android",
			"app",
			"tauri.build.gradle.kts",
		),
		path.join(
			projectRoot,
			"crates",
			"tauri-plugin-android-overlay",
			"android",
			"build.gradle.kts",
		),
	];

	const apachePath = path.join(projectRoot, "LICENSE-APACHE");
	const apacheText = fs.existsSync(apachePath)
		? fs.readFileSync(apachePath, "utf8").trim()
		: "";

	const seen = new Map();
	const depPattern =
		/^\s*(?:implementation|api)\(\s*["']([^:"']+):([^:"']+):([^"']+)["']\s*\)/;

	for (const filePath of gradleFiles) {
		if (!fs.existsSync(filePath)) continue;
		const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
		for (const line of lines) {
			const match = line.match(depPattern);
			if (!match) continue;
			const [, group, artifact, version] = match;
			const coord = `${group}:${artifact}`;
			if (seen.has(coord)) continue;

			const pom = readGradlePomMetadata(group, artifact, version);
			const license =
				pom?.license ||
				(group.startsWith("androidx.") ||
				group === "com.google.android.material" ||
				group.startsWith("org.jetbrains.kotlin")
					? "Apache-2.0"
					: "Apache-2.0");
			const repository = pom?.repository || defaultAndroidRepo(group, artifact);
			const licenseText =
				license === "Apache-2.0" && apacheText
					? apacheText
					: `${coord} (${version}) is licensed under ${license}.`;

			seen.set(coord, {
				category: "android",
				name: coord,
				version,
				licenseId: license,
				licenseName: license,
				repository,
				text: licenseText,
			});
		}
	}

	return [...seen.values()];
}

function warnStaleAboutClarifications(raw) {
	const aboutPath = path.join(projectRoot, "about.toml");
	if (!fs.existsSync(aboutPath)) return;

	const aboutText = fs.readFileSync(aboutPath, "utf8");
	const clarifiedCrates = [];
	for (const match of aboutText.matchAll(/^\[([^\].]+)\.clarify\]\s*$/gm)) {
		clarifiedCrates.push(match[1].trim());
	}
	if (clarifiedCrates.length === 0) return;

	const crateMap = new Map();
	for (const lic of raw.licenses || []) {
		for (const usage of lic.used_by || []) {
			const crate = usage.crate;
			if (!crate) continue;
			if (!crateMap.has(crate.name)) {
				crateMap.set(crate.name, []);
			}
			crateMap.get(crate.name).push(crate);
		}
	}

	for (const crateName of clarifiedCrates) {
		const crates = crateMap.get(crateName);
		if (!crates || crates.length === 0) {
			console.warn(
				`[WARN] about.toml の [${crateName}.clarify] 対象クレートが依存関係にありません。不要なら削除してください。`,
			);
			continue;
		}
		for (const crate of crates) {
			if (typeof crate.license === "string" && crate.license.trim() !== "") {
				console.warn(
					`[WARN] about.toml の [${crateName}.clarify] 対象クレート '${crate.name} ${crate.version}' に license フィールド (${crate.license}) が設定されています。修正済みなら削除を検討してください。`,
				);
			}
		}
	}
}

function generate() {
	fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });

	console.log("Generating Rust dependency licenses via cargo-about...");
	execFileSync(
		"cargo",
		[
			"about",
			"generate",
			"--format",
			"json",
			"--offline",
			"-o",
			tempCargoAboutJson,
		],
		{ cwd: projectRoot, stdio: "inherit" },
	);

	const raw = JSON.parse(fs.readFileSync(tempCargoAboutJson, "utf8"));
	if (fs.existsSync(tempCargoAboutJson)) {
		fs.unlinkSync(tempCargoAboutJson);
	}
	warnStaleAboutClarifications(raw);

	// Remove old uncompacted licenses.json if present
	const legacyRawPath = path.join(
		projectRoot,
		"ui",
		"ts",
		"generated",
		"licenses.json",
	);
	if (fs.existsSync(legacyRawPath)) {
		fs.unlinkSync(legacyRawPath);
	}

	const textPool = [];
	const textIndexMap = new Map();
	function internText(text) {
		const normalized = (text || "").replace(/\r\n/g, "\n").trim();
		const existing = textIndexMap.get(normalized);
		if (existing !== undefined) return existing;
		const idx = textPool.length;
		textPool.push(normalized);
		textIndexMap.set(normalized, idx);
		return idx;
	}

	const packages = [];
	const seenRust = new Set();

	for (const lic of raw.licenses || []) {
		const textIdx = internText(lic.text);
		for (const usage of lic.used_by || []) {
			const crate = usage.crate;
			if (!crate) continue;
			const key = `${crate.name}@${crate.version}`;
			if (seenRust.has(key)) continue;
			seenRust.add(key);

			packages.push({
				category: "rust",
				name: crate.name,
				version: crate.version,
				licenseId: lic.id || lic.name,
				licenseName: lic.name || lic.id,
				repository:
					crate.repository || `https://crates.io/crates/${crate.name}`,
				textIndex: textIdx,
			});
		}
	}

	for (const dep of readPackageJsonDeps()) {
		packages.push({
			category: dep.category,
			name: dep.name,
			version: dep.version,
			licenseId: dep.licenseId,
			licenseName: dep.licenseName,
			repository: dep.repository,
			textIndex: internText(dep.text),
		});
	}

	for (const dep of readAndroidGradleDeps()) {
		packages.push({
			category: dep.category,
			name: dep.name,
			version: dep.version,
			licenseId: dep.licenseId,
			licenseName: dep.licenseName,
			repository: dep.repository,
			textIndex: internText(dep.text),
		});
	}

	packages.sort((a, b) => a.name.localeCompare(b.name));

	const compactData = {
		texts: textPool,
		packages,
	};

	fs.writeFileSync(outJsonPath, JSON.stringify(compactData), "utf8");
	const sizeKb = (fs.statSync(outJsonPath).size / 1024).toFixed(1);
	console.log(
		`Generated ${path.relative(projectRoot, outJsonPath)} (${packages.length} packages, ${textPool.length} unique license texts, ${sizeKb} KB)`,
	);

	const shioriEngines = [
		{
			name: "YAYA (`yaya-shiori`)",
			license: "BSD 3-Clause License",
			copyright: "Copyright (c) 2007-, 整備班 (SEIBIHAN)",
			licensePath: path.join(projectRoot, "cpp", "yaya-shiori", "LICENSE"),
		},
		{
			name: "里々 (`satoriya-shiori`)",
			license: "BSD 2-Clause License",
			copyright: "Copyright (c) 2001-2005, Kusigahama Yagi. / Copyright (c) 2006-, SEIBIHAN.",
			licensePath: path.join(projectRoot, "cpp", "satoriya-shiori", "LICENSE"),
		},
		{
			name: "華和梨 (`kawari`)",
			license: "BSD 2-Clause License",
			copyright: "Copyright (c) 2001-2015, KAWARI Development Team",
			licensePath: path.join(projectRoot, "cpp", "kawari", "LICENSE"),
		},
	];

	// Generate THIRD-PARTY-NOTICES.md
	const noticeLines = [
		"# Third-Party Notices",
		"",
		"Nanai Android Mascot incorporates third-party open-source software components.",
		"The following notices and license texts are provided for the included dependencies.",
		"",
		"## Embedded SHIORI Engines (C++) & Bundled SHIORI Binary",
		"",
		"- **YAYA (`yaya-shiori`)**: BSD 3-Clause License — Copyright (c) 2007-, 整備班 (SEIBIHAN)",
		"- **里々 (`satoriya-shiori` / `satori.dll`)**: BSD 2-Clause License — Copyright (c) 2001-2005, Kusigahama Yagi. / Copyright (c) 2006-, SEIBIHAN.",
		"- **華和梨 (`kawari`)**: BSD 2-Clause License — Copyright (c) 2001-2015, KAWARI Development Team",
		"",
	];

	for (const engine of shioriEngines) {
		noticeLines.push(`### ${engine.name} — ${engine.license}`, "");
		if (fs.existsSync(engine.licensePath)) {
			noticeLines.push(
				"```text",
				fs.readFileSync(engine.licensePath, "utf8").trim(),
				"```",
				"",
			);
		} else {
			noticeLines.push(`- ${engine.copyright} (${engine.license})`, "");
		}
	}

	noticeLines.push(
		"## Specification & Documentation Attributions",
		"",
		"- **UKADOC (`ukadoc-spec` / `ukadoc-ssp`)**:",
		"  - Credit: **UKADOC project** (https://ukatech.shillest.net/ukadoc-spec/ / https://ukatech.shillest.net/ukadoc-ssp/)",
		"  - Repositories: https://github.com/ukatech/ukadoc-spec / https://github.com/ukatech/ukadoc-ssp",
		"  - License: Creative Commons Attribution 4.0 International (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/deed.ja",
		"  - SSP Baseware Notice: SSP itself is freeware copyrighted by C.Ponapalt / DOIchan! (https://github.com/ukatech/ukadoc-ssp/blob/main/about/ssp.md). Character illustrations in SSP Help (Emily & Teddy, shell FA-X) are copyrighted by Emily/Phase4.5 Project under CC BY-NC 4.0 and are NOT bundled in this application.",
		"- **YAYA Official Documentation (`YAYA-shiori/yaya-docs`)**: The Unlicense (https://yaya-shiori.github.io/yaya-docs/)",
		"- **SATORI Official Documentation (`ukatech/satori-docs`)**: BSD 2-Clause License — Copyright (c) 2001-2005, Kusigahama Yagi. / Copyright (c) 2006-, SEIBIHAN.",
		"- **KAWARI Official Documentation (`ukatech/kawari-docs`)**: BSD 2-Clause License — Copyright (c) 2001-2015, KAWARI Development Team",
		"",
		"## Rust, Frontend & Android Dependencies",
		"",
		"| Package | Version | Category | License | Repository |",
		"| :--- | :--- | :--- | :--- | :--- |",
	);

	for (const pkg of packages) {
		noticeLines.push(
			`| ${pkg.name} | ${pkg.version} | ${pkg.category} | ${pkg.licenseName} | ${pkg.repository} |`,
		);
	}

	noticeLines.push("", "## License Texts", "");
	textPool.forEach((text, idx) => {
		const usedBy = packages
			.filter((p) => p.textIndex === idx)
			.map((p) => `${p.name} ${p.version}`)
			.join(", ");
		noticeLines.push(
			`### [${idx + 1}] ${usedBy}`,
			"",
			"```text",
			text,
			"```",
			"",
		);
	});

	fs.writeFileSync(outNoticePath, noticeLines.join("\n"), "utf8");
	console.log(`Generated ${path.relative(projectRoot, outNoticePath)}`);
}

generate();
