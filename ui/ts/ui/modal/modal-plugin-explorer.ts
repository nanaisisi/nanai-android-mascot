import { invoke, isTauriAvailable } from "../../core/tauri-helper.js";
import type {
	AppModalTarget,
	ModalManagerHost,
} from "../templates/modal-types.js";

export interface PluginExplorerEntry {
	id: string;
	name: string;
	kind: string;
	version: string;
	craftman: string;
	enabled: boolean;
	summary: string;
	path?: string;
}

const BUILTIN_WEB_PLUGINS: PluginExplorerEntry[] = [
	{
		id: "sample-clock-plugin",
		name: "sample-clock-plugin",
		kind: "Web (JS/WASM 内蔵)",
		version: "1.0.0",
		craftman: "Nanai Built-in",
		enabled: true,
		summary: "定時トーク・時報通知プラグイン",
	},
	{
		id: "mock-weather-shim",
		name: "mock-weather-shim",
		kind: "Web (JS/WASM 内蔵)",
		version: "1.0.0",
		craftman: "Nanai Built-in",
		enabled: false,
		summary: "お天気取得エミュレーション",
	},
];

export function setupPluginExplorerListeners(
	manager: ModalManagerHost,
	app: AppModalTarget | null,
): void {
	const rowsEl = manager.content?.querySelector("#plugin-explorer-rows");
	const statusEl = manager.content?.querySelector("#plugin-explorer-status");
	const searchEl = manager.content?.querySelector(
		"#plugin-explorer-search",
	) as HTMLInputElement | null;
	const refreshBtn = manager.content?.querySelector(
		"#plugin-explorer-refresh-btn",
	);
	const toggleBtn = manager.content?.querySelector(
		"#toggle-plugin-explorer-btn",
	) as HTMLButtonElement | null;
	const openFolderBtn = manager.content?.querySelector(
		"#open-plugins-explorer-btn",
	);

	if (!rowsEl) return;

	let entries: PluginExplorerEntry[] = BUILTIN_WEB_PLUGINS.map((p) => ({
		...p,
	}));
	let selectedId: string | null = entries[0]?.id ?? null;
	let sortKey: keyof PluginExplorerEntry = "name";
	let sortAsc = true;

	const setStatus = (msg: string) => {
		if (statusEl) statusEl.textContent = msg;
	};

	const render = () => {
		const query = (searchEl?.value ?? "").trim().toLowerCase();
		const filtered = entries.filter((item) => {
			if (!query) return true;
			return (
				item.name.toLowerCase().includes(query) ||
				item.craftman.toLowerCase().includes(query) ||
				item.kind.toLowerCase().includes(query) ||
				item.summary.toLowerCase().includes(query)
			);
		});

		filtered.sort((a, b) => {
			const av = String(a[sortKey] ?? "").toLowerCase();
			const bv = String(b[sortKey] ?? "").toLowerCase();
			return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
		});

		rowsEl.innerHTML = "";
		for (const item of filtered) {
			const tr = document.createElement("tr");
			if (item.id === selectedId) {
				tr.classList?.add("selected");
			}
			const cols: string[] = [
				item.name,
				item.kind,
				item.version,
				item.craftman,
				item.enabled ? "有効" : "無効",
				item.summary,
			];
			for (const text of cols) {
				const td = document.createElement("td");
				td.textContent = text;
				if (typeof tr.appendChild === "function") {
					tr.appendChild(td);
				}
			}
			tr.addEventListener?.("click", () => {
				selectedId = item.id;
				render();
			});
			tr.addEventListener?.("dblclick", () => {
				selectedId = item.id;
				toggleSelected();
			});
			if (typeof rowsEl.appendChild === "function") {
				rowsEl.appendChild(tr);
			}
		}
		if (toggleBtn) toggleBtn.disabled = !selectedId;
	};

	const toggleSelected = () => {
		const target = entries.find((e) => e.id === selectedId);
		if (!target) return;
		target.enabled = !target.enabled;
		render();
		setStatus(
			`${target.name} を${target.enabled ? "有効化" : "無効化"}しました。`,
		);
		app?.showBalloon?.(
			`${target.name} を${target.enabled ? "有効化" : "無効化"}しました。`,
		);
		setTimeout(() => app?.hideBalloon?.(), 1500);
	};

	const loadPlugins = async () => {
		entries = BUILTIN_WEB_PLUGINS.map((p) => ({ ...p }));
		if (isTauriAvailable()) {
			try {
				const scanned =
					await invoke<
						Array<{
							id?: string;
							name?: string;
							version?: string;
							craftman?: string;
							description?: string;
							path?: string;
						}>
					>("scan_plugins");
				for (const p of scanned) {
					const name = p.name || p.id || "plugin";
					entries.push({
						id: p.id || name,
						name,
						kind: "SSP Plugin",
						version: p.version || "—",
						craftman: p.craftman || "—",
						enabled: true,
						summary: p.description || p.path || "—",
						path: p.path,
					});
				}
				setStatus(`${entries.length} 件のプラグインを読み込みました。`);
			} catch (e) {
				setStatus(`外部プラグイン読込エラー: ${String(e)}`);
			}
		} else {
			setStatus(`${entries.length} 件の内蔵 Web プラグインを表示しています。`);
		}
		render();
	};

	manager.content
		?.querySelectorAll<HTMLElement>("#plugin-explorer-table th[data-sort]")
		.forEach((th) => {
			th.addEventListener("click", () => {
				const key = th.dataset.sort as keyof PluginExplorerEntry | undefined;
				if (!key) return;
				if (sortKey === key) {
					sortAsc = !sortAsc;
				} else {
					sortKey = key;
					sortAsc = true;
				}
				render();
			});
		});

	searchEl?.addEventListener("input", render);
	refreshBtn?.addEventListener("click", () => void loadPlugins());
	toggleBtn?.addEventListener("click", toggleSelected);

	openFolderBtn?.addEventListener("click", async () => {
		if (!isTauriAvailable()) {
			setStatus("(Tauri実行時のみプラグインフォルダを開けます)");
			return;
		}
		try {
			const info = await invoke<{ current_root: string }>("get_user_data_root");
			const sep = info.current_root.includes("\\") ? "\\" : "/";
			const pluginDir = `${info.current_root.replace(/[\\/]+$/, "")}${sep}plugin`;
			await invoke("open_path", { path: pluginDir });
			setStatus(`フォルダを開きました: ${pluginDir}`);
		} catch (e) {
			setStatus(`フォルダを開けませんでした: ${String(e)}`);
		}
	});

	void loadPlugins();
}
