import thirdPartyData from "../../generated/third-party-licenses.json" with {
	type: "json",
};

interface ThirdPartyPackage {
	category: string;
	name: string;
	version: string;
	licenseId: string;
	licenseName: string;
	repository: string;
	textIndex: number;
}

interface ThirdPartyLicenseBundle {
	texts: string[];
	packages: ThirdPartyPackage[];
}

const bundle = thirdPartyData as ThirdPartyLicenseBundle;

export function getThirdPartyPackageCount(): number {
	return bundle.packages.length;
}

export function getThirdPartyLicenseText(textIndex: number): string {
	return bundle.texts[textIndex] || "License text unavailable.";
}

export function filterThirdPartyPackages(
	category: string,
	searchQuery: string,
): ThirdPartyPackage[] {
	const q = searchQuery.trim().toLowerCase();
	return bundle.packages.filter((pkg) => {
		if (category !== "all" && pkg.category !== category) {
			return false;
		}
		if (!q) return true;
		return (
			pkg.name.toLowerCase().includes(q) ||
			pkg.licenseName.toLowerCase().includes(q) ||
			pkg.licenseId.toLowerCase().includes(q)
		);
	});
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

export function setupLicenseModalListeners(
	contentRoot: HTMLElement | null,
): void {
	if (!contentRoot) return;

	const searchInput = contentRoot.querySelector(
		"#license-search-input",
	) as HTMLInputElement | null;
	const filterButtons = Array.from(
		contentRoot.querySelectorAll<HTMLButtonElement>(".license-filter-btn"),
	);
	const countBadge = contentRoot.querySelector("#license-count-badge");
	const listContainer = contentRoot.querySelector("#third-party-license-list");

	if (!listContainer) return;

	let activeCategory = "all";
	let searchQuery = "";

	const renderList = () => {
		const filtered = filterThirdPartyPackages(activeCategory, searchQuery);

		if (countBadge) {
			countBadge.textContent = `${filtered.length} / ${getThirdPartyPackageCount()} 件`;
		}

		if (filtered.length === 0) {
			listContainer.innerHTML =
				'<p class="license-empty">該当するサードパーティライブラリはありません。</p>';
			return;
		}

		const fragment = document.createDocumentFragment();
		for (const pkg of filtered) {
			const details = document.createElement("details");
			details.className = "license-details third-party-item";
			details.dataset.textIndex = String(pkg.textIndex);

			const summary = document.createElement("summary");
			summary.className = "third-party-summary";
			const badgeClass =
				pkg.category === "frontend"
					? "badge-frontend"
					: pkg.category === "android"
						? "badge-android"
						: "badge-rust";
			const catLabel =
				pkg.category === "frontend"
					? "JS"
					: pkg.category === "android"
						? "Android"
						: "Rust";
			summary.innerHTML = `
				<span class="license-cat-badge ${badgeClass}">${catLabel}</span>
				<strong>${escapeHtml(pkg.name)}</strong>
				<span class="license-version">v${escapeHtml(pkg.version)}</span>
				<span class="license-spdx">${escapeHtml(pkg.licenseName)}</span>
			`;
			details.appendChild(summary);

			details.addEventListener("toggle", () => {
				if (!details.open) return;
				if (details.querySelector(".third-party-body")) return;

				const body = document.createElement("div");
				body.className = "third-party-body";

				const repoLine = document.createElement("p");
				repoLine.className = "third-party-repo";
				repoLine.textContent = `Repository: ${pkg.repository}`;
				body.appendChild(repoLine);

				const pre = document.createElement("pre");
				pre.className = "license-pre";
				pre.textContent = getThirdPartyLicenseText(pkg.textIndex);
				body.appendChild(pre);

				details.appendChild(body);
			});

			fragment.appendChild(details);
		}

		listContainer.innerHTML = "";
		listContainer.appendChild(fragment);
	};

	searchInput?.addEventListener("input", () => {
		searchQuery = searchInput.value;
		renderList();
	});

	for (const btn of filterButtons) {
		btn.addEventListener("click", () => {
			activeCategory = btn.dataset.category || "all";
			for (const b of filterButtons) {
				b.classList.toggle("active", b === btn);
			}
			renderList();
		});
	}

	renderList();
}
