import { execFileSync } from "node:child_process";
import fs from "node:fs";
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

	// Generate THIRD-PARTY-NOTICES.md
	const noticeLines = [
		"# Third-Party Notices",
		"",
		"Nanai Android Mascot incorporates third-party open-source software components.",
		"The following notices and license texts are provided for the included dependencies.",
		"",
		"## Embedded SHIORI Engines (C++)",
		"",
		"- **YAYA (`yaya-shiori`)**: BSD 3-Clause License — Copyright (c) 2007-, 整備班 (SEIBIHAN)",
		"- **里々 (`satoriya-shiori`)**: BSD 2-Clause License — Copyright (c) 2001-2005, Kusigahama Yagi / Copyright (c) 2006-, SEIBIHAN",
		"- **華和梨 (`kawari`)**: BSD 2-Clause License — Copyright (c) 2001-2015, KAWARI Development Team",
		"",
		"## Rust & Frontend Dependencies",
		"",
		"| Package | Version | Category | License | Repository |",
		"| :--- | :--- | :--- | :--- | :--- |",
	];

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
