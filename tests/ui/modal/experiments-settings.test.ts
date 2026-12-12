import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
	countModifiedExperiments,
	EXPERIMENT_CATEGORY_LABELS,
	EXPERIMENT_FLAGS,
	filterExperimentFlags,
	getExperimentFlagState,
	isExperimentEnabled,
	normalizeExperimentalFlags,
} from "../../../ui/ts/core/experiments.js";
import { settingsTemplates } from "../../../ui/ts/ui/templates/settings-templates.js";

describe("Experiments / Flags settings registry and template", () => {
	it("defines unique flag IDs with valid categories", () => {
		const ids = new Set<string>();
		for (const flag of EXPERIMENT_FLAGS) {
			assert.equal(ids.has(flag.id), false, `Duplicate flag id: ${flag.id}`);
			ids.add(flag.id);
			assert.ok(flag.category in EXPERIMENT_CATEGORY_LABELS);
			assert.ok(flag.title.length > 0);
			assert.ok(flag.description.length > 0);
		}
		assert.ok(EXPERIMENT_FLAGS.length >= 6);
	});

	it("normalizes experimentalFlags by dropping default and unknown entries", () => {
		const normalized = normalizeExperimentalFlags({
			"balloon-hrule-rendering": "disabled",
			"shiori-verbose-trace": "enabled",
			"drag-raf-coalescing": "default",
			"unknown-flag": "enabled",
			"alpha-hit-mask-strict": "invalid",
		});
		assert.deepEqual(normalized, {
			"balloon-hrule-rendering": "disabled",
			"shiori-verbose-trace": "enabled",
		});
		assert.equal(countModifiedExperiments(normalized), 2);
		assert.deepEqual(normalizeExperimentalFlags(null), {});
		assert.deepEqual(normalizeExperimentalFlags([]), {});
	});

	it("resolves default and overridden flag states via getExperimentFlagState and isExperimentEnabled", () => {
		const settings = {
			experimentalFlags: {
				"balloon-hrule-rendering": "disabled",
				"shiori-verbose-trace": "enabled",
			},
		};
		assert.equal(
			getExperimentFlagState("balloon-hrule-rendering", settings),
			"disabled",
		);
		assert.equal(
			isExperimentEnabled("balloon-hrule-rendering", settings),
			false,
		);

		assert.equal(
			getExperimentFlagState("shiori-verbose-trace", settings),
			"enabled",
		);
		assert.equal(isExperimentEnabled("shiori-verbose-trace", settings), true);

		assert.equal(
			getExperimentFlagState("wasm-layout-acceleration", settings),
			"default",
		);
		assert.equal(
			isExperimentEnabled("wasm-layout-acceleration", settings),
			true,
		);

		assert.equal(isExperimentEnabled("nonexistent-flag", settings), false);
	});

	it("filters flags by keyword and category", () => {
		const byId = filterExperimentFlags("balloon-hrule", "all");
		assert.equal(byId.length, 1);
		assert.equal(byId[0].id, "balloon-hrule-rendering");

		const byCat = filterExperimentFlags("", "android");
		assert.ok(byCat.length >= 1);
		assert.ok(byCat.every((f) => f.category === "android"));

		const none = filterExperimentFlags("no-such-experiment-xyz", "all");
		assert.equal(none.length, 0);
	});

	it("includes Experiments tab button and panel in settings-modal-content template", () => {
		const html = settingsTemplates["settings-modal-content"];
		assert.ok(html.includes('id="ssp-tab-btn-experiments"'));
		assert.ok(html.includes('data-tab="experiments"'));
		assert.ok(html.includes('id="ssp-tab-experiments"'));
		assert.ok(html.includes('id="experiments-search-input"'));
		assert.ok(html.includes('id="experiments-category-filter"'));
		assert.ok(html.includes('id="experiments-flags-list"'));
		assert.ok(html.includes('id="experiments-reset-all-btn"'));
	});
});
