import { describe, expect, it, vi } from "vitest";
import { handleSystemMenuAction } from "../../../ui/ts/core/actions/menu-action-system.js";
import {
	filterThirdPartyPackages,
	getThirdPartyLicenseText,
	getThirdPartyPackageCount,
} from "../../../ui/ts/ui/modal/modal-license.js";
import { docTemplates } from "../../../ui/ts/ui/templates/doc-templates.js";

describe("License display UI", () => {
	it("dispatches license action to license-modal-content", () => {
		const show = vi.fn();
		const handled = handleSystemMenuAction(
			{ modalManager: { show } },
			"license",
		);
		expect(handled).toBe(true);
		expect(show).toHaveBeenCalledWith("license-modal-content");
	});

	it("renders both MIT and Apache-2.0 sections and help shortcut without iframe", () => {
		const licenseHtml = docTemplates["license-modal-content"];
		expect(licenseHtml).toContain("MIT License 全文を表示");
		expect(licenseHtml).toContain("Apache License 2.0 全文を表示");
		expect(licenseHtml).not.toContain("<iframe");
		expect(licenseHtml).not.toContain('target="_blank"');

		const helpHtml = docTemplates["help-modal-content"];
		expect(helpHtml).toContain("help-open-license-btn");
	});

	it("filters third-party packages by category and search query and resolves deduplicated text", () => {
		const total = getThirdPartyPackageCount();
		expect(total).toBeGreaterThan(100);

		const frontend = filterThirdPartyPackages("frontend", "");
		expect(frontend.length).toBeGreaterThan(0);
		expect(frontend.length).toBeLessThan(total);

		const tauriApi = filterThirdPartyPackages("frontend", "@tauri-apps/api");
		expect(tauriApi.length).toBe(1);
		expect(
			getThirdPartyLicenseText(tauriApi[0].textIndex).length,
		).toBeGreaterThan(20);

		const rustMatches = filterThirdPartyPackages("rust", "serde");
		expect(rustMatches.length).toBeGreaterThan(0);
		expect(rustMatches.every((p) => p.category === "rust")).toBe(true);

		const androidMatches = filterThirdPartyPackages("android", "androidx");
		expect(androidMatches.length).toBeGreaterThan(0);
		expect(androidMatches.every((p) => p.category === "android")).toBe(true);
	});
});
