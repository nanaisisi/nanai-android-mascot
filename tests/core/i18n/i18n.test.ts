import assert from "node:assert/strict";
import { test } from "vitest";
import { I18N_DICTIONARIES } from "../../../ui/ts/i18n/dictionaries.js";
import {
	applyI18nToDom,
	getUiLanguageSetting,
	resolveLocale,
	setUiLanguageSetting,
	t,
} from "../../../ui/ts/i18n/index.js";

test("ja and en dictionaries have identical key sets", () => {
	const jaKeys = Object.keys(I18N_DICTIONARIES.ja).sort();
	const enKeys = Object.keys(I18N_DICTIONARIES.en).sort();
	assert.deepEqual(enKeys, jaKeys);
});

test("setUiLanguageSetting and t switch between ja and en", () => {
	setUiLanguageSetting("en");
	assert.equal(getUiLanguageSetting(), "en");
	assert.equal(resolveLocale(), "en");
	assert.equal(t("settings.title"), "Preferences");
	assert.equal(t("android.menu.license"), "📜 Licenses & Notices");

	setUiLanguageSetting("ja");
	assert.equal(resolveLocale(), "ja");
	assert.equal(t("settings.title"), "本体設定");
	assert.equal(t("android.menu.license"), "📜 著作権・ライセンス");

	setUiLanguageSetting("auto");
});

test("applyI18nToDom updates textContent, placeholder, and title", () => {
	setUiLanguageSetting("en");
	const textEl = {
		dataset: { i18n: "settings.tab.folder" },
		textContent: "",
	};
	const inputEl = {
		dataset: { i18nPlaceholder: "cmd.placeholder" },
		placeholder: "",
	};
	const titleEl = {
		dataset: { i18nTitle: "android.menu.title" },
		title: "",
	};
	const mockRoot = {
		querySelectorAll: (selector: string) => {
			if (selector === "[data-i18n]") return [textEl];
			if (selector === "[data-i18n-placeholder]") return [inputEl];
			if (selector === "[data-i18n-title]") return [titleEl];
			return [];
		},
	} as unknown as ParentNode;

	applyI18nToDom(mockRoot);
	assert.equal(textEl.textContent, "Folder");
	assert.equal(inputEl.placeholder, I18N_DICTIONARIES.en["cmd.placeholder"]);
	assert.equal(titleEl.title, "Android Menu");

	setUiLanguageSetting("auto");
});
