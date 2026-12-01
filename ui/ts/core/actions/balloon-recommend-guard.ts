import { invoke } from "../tauri-helper.js";

export interface BalloonPolicy {
	effective?: string | null;
	recommended?: string | null;
}

export async function fetchBalloonPolicy(
	ghostName: string | undefined,
	shellName?: string,
): Promise<BalloonPolicy | null> {
	if (!ghostName || typeof invoke !== "function") return null;
	try {
		return (await invoke("get_balloon_policy", {
			ghostName,
			shellName: shellName || null,
		})) as BalloonPolicy;
	} catch {
		return null;
	}
}

/**
 * [標準と推奨の使い分け]: ゴーストが「推奨」バルーンを指定している場合、
 * 他のバルーンへ切り替える前にユーザーへ警告する。続行してよければ true。
 */
export async function confirmBalloonSwitch(
	ghostName: string | undefined,
	targetBalloon: string,
): Promise<boolean> {
	const policy = await fetchBalloonPolicy(ghostName);
	const recommended = policy?.recommended;
	if (!recommended || recommended === targetBalloon) return true;
	if (typeof window === "undefined" || typeof window.confirm !== "function") {
		return true;
	}
	return window.confirm(
		`このゴーストは推奨バルーン「${recommended}」を指定しています。\n「${targetBalloon}」に切り替えますか？`,
	);
}
