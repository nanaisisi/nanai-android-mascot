import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "vitest";

const scriptPath = path.resolve(
	process.cwd(),
	"scripts/fetch-bundled-ghost.mjs",
);

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	}
});

describe("scripts/fetch-bundled-ghost.mjs", () => {
	it("fetches from --local-repo, respects .narignore, and skips shiori with --skip-shiori", () => {
		const workDir = makeTempDir("nam-fetch-ghost-");
		const fakeRepo = path.join(workDir, "fake-ghost-repo");
		const srcGhost = path.join(fakeRepo, "mock_nanai");
		const targetRel = path.relative(
			process.cwd(),
			path.join(workDir, "out", "mock_nanai"),
		);

		fs.mkdirSync(path.join(srcGhost, "ghost", "master", "profile"), {
			recursive: true,
		});
		fs.mkdirSync(path.join(srcGhost, "shell", "master"), { recursive: true });

		fs.writeFileSync(
			path.join(srcGhost, ".narignore"),
			"# dev files\n/AGENTS.md\n*.svg\nprofile/\n.narignore\n",
		);
		fs.writeFileSync(path.join(srcGhost, "AGENTS.md"), "dev doc");
		fs.writeFileSync(
			path.join(srcGhost, "install.txt"),
			"type,ghost\nname,mock_nanai\ndirectory,mock_nanai\n",
		);
		fs.writeFileSync(
			path.join(srcGhost, "ghost", "master", "descript.txt"),
			"name,mock_nanai\n",
		);
		fs.writeFileSync(
			path.join(srcGhost, "ghost", "master", "satori_license.txt"),
			"BSD-2-Clause",
		);
		fs.writeFileSync(
			path.join(srcGhost, "ghost", "master", "profile", "save.json"),
			"{}",
		);
		fs.writeFileSync(
			path.join(srcGhost, "shell", "master", "surface0.png"),
			"png",
		);
		fs.writeFileSync(
			path.join(srcGhost, "shell", "master", "surface0.svg"),
			"<svg/>",
		);

		const manifestPath = path.join(workDir, "bundled-ghosts.json");
		fs.writeFileSync(
			manifestPath,
			JSON.stringify(
				{
					schemaVersion: 1,
					ghosts: [
						{
							id: "mock_nanai_test",
							repository: "nanaisisi/nanai-ghost",
							ref: "deadbeef",
							subpath: "mock_nanai",
							targetDir: targetRel,
							requiredFiles: [
								"install.txt",
								"ghost/master/descript.txt",
								"ghost/master/satori_license.txt",
								"shell/master/surface0.png",
							],
						},
					],
				},
				null,
				2,
			),
		);

		const res = spawnSync(
			process.execPath,
			[
				scriptPath,
				"--local-repo",
				fakeRepo,
				"--skip-shiori",
				"--manifest",
				manifestPath,
			],
			{ encoding: "utf8" },
		);
		assert.equal(res.status, 0, res.stderr || res.stdout);

		const outDir = path.resolve(process.cwd(), targetRel);
		assert.ok(fs.existsSync(path.join(outDir, "install.txt")));
		assert.ok(fs.existsSync(path.join(outDir, "ghost/master/descript.txt")));
		assert.ok(fs.existsSync(path.join(outDir, "shell/master/surface0.png")));
		assert.equal(fs.existsSync(path.join(outDir, "AGENTS.md")), false);
		assert.equal(fs.existsSync(path.join(outDir, ".narignore")), false);
		assert.equal(
			fs.existsSync(path.join(outDir, "shell/master/surface0.svg")),
			false,
		);
		assert.equal(
			fs.existsSync(path.join(outDir, "ghost/master/profile/save.json")),
			false,
		);
	});
});
