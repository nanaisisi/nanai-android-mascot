/**
 * @file types.ts
 * @brief VirtualWindow and InternalWindowManager type definitions
 */

export interface VirtualWindowOptions {
	scopeId: number | string;
	title?: string;
	x?: number;
	y?: number;
	width?: number;
	height?: number;
	minWidth?: number;
	minHeight?: number;
	className?: string;
	resizable?: boolean;
	closable?: boolean;
	minimizable?: boolean;
	maximizable?: boolean;
	pinnable?: boolean;
	titleBar?: boolean;
}

export type VirtualWindowResizeDirection =
	| "n"
	| "s"
	| "e"
	| "w"
	| "ne"
	| "nw"
	| "se"
	| "sw";

export interface WindowGeometry {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface InternalWindowManagerHost {
	container: HTMLElement;
	bringToFront(win: VirtualWindowContext): void;
	removeWindow(scopeId: number | string): void;
}

export interface VirtualWindowContext {
	id: string;
	scopeId: number | string;
	element: HTMLElement;
	contentElement: HTMLElement;
	titleBarElement: HTMLElement | null;
	titleElement: HTMLElement | null;
	controlsElement: HTMLElement | null;
	resizeHandles: HTMLElement[];
	isDragging: boolean;
	isResizing: boolean;
	startX: number;
	startY: number;
	initialX: number;
	initialY: number;
	initialWidth: number;
	initialHeight: number;
	minWidth: number;
	minHeight: number;
	zIndex: number;
	isMinimized: boolean;
	isMaximized: boolean;
	isPinned: boolean;
	isVisible: boolean;
	savedGeometry: WindowGeometry | null;
	currentResizeDir: VirtualWindowResizeDirection | null;
	options: VirtualWindowOptions;
	manager: InternalWindowManagerHost;
	togglePin(): void;
	toggleMinimize(): void;
	toggleMaximize(): void;
	close(): void;
	restore(): void;
	minimize(): void;
	maximize(): void;
	clampToViewport(): void;
	setupResizing(handle: HTMLElement, dir: VirtualWindowResizeDirection): void;
}
