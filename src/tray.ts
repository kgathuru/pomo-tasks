import { Platform } from "obsidian";
import {
	ElectronMenuTemplateItem,
	ElectronNativeImageLike,
	ElectronRemoteLike,
	ElectronTrayLike,
	PomoMode,
	PomoTaskItem,
} from "./types";
import { formatTime } from "./utils";

interface WindowWithRequire extends Window {
	require?: (id: string) => unknown;
}

function isElectronRemote(val: unknown): val is ElectronRemoteLike {
	if (!val || typeof val !== "object") return false;
	return "Tray" in val && "Menu" in val && "nativeImage" in val;
}

export function getElectronRemote(): ElectronRemoteLike | null {
	const req = (window as WindowWithRequire).require;
	if (typeof req !== "function") return null;

	try {
		const electronMod = req("electron") as { remote?: unknown } | undefined;
		if (electronMod?.remote && isElectronRemote(electronMod.remote)) {
			return electronMod.remote;
		}
	} catch {
		// electron.remote not exposed on newer Electron versions
	}

	try {
		const remoteMod = req("@electron/remote");
		if (isElectronRemote(remoteMod)) {
			return remoteMod;
		}
	} catch {
		// @electron/remote unavailable
	}

	return null;
}

export function createMenuBarIcon(
	remote: ElectronRemoteLike,
	mode: PomoMode,
): { image: ElectronNativeImageLike; hasCanvasIcon: boolean } {
	const image = remote.nativeImage.createEmpty();
	if (typeof createEl !== "function") {
		return { image, hasCanvasIcon: false };
	}

	let builtAny = false;
	const scales = [1, 2];
	for (const scale of scales) {
		const size = 16 * scale;
		const canvas = createEl("canvas");
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext("2d");
		if (!ctx) continue;

		ctx.clearRect(0, 0, size, size);

		if (mode === "focus") {
			const red = "#EF4444";
			ctx.strokeStyle = red;
			ctx.fillStyle = red;
			ctx.lineCap = "round";

			// Top stopwatch crown
			ctx.lineWidth = 1.8 * scale;
			ctx.beginPath();
			ctx.moveTo(6 * scale, 1.8 * scale);
			ctx.lineTo(10 * scale, 1.8 * scale);
			ctx.moveTo(8 * scale, 1.8 * scale);
			ctx.lineTo(8 * scale, 3.6 * scale);
			ctx.stroke();

			// Side button tick
			ctx.beginPath();
			ctx.moveTo(12.2 * scale, 4.2 * scale);
			ctx.lineTo(13.3 * scale, 3.1 * scale);
			ctx.stroke();

			// Circle dial
			ctx.lineWidth = 1.6 * scale;
			ctx.beginPath();
			ctx.arc(8 * scale, 9.2 * scale, 5.2 * scale, 0, Math.PI * 2);
			ctx.stroke();

			// Clock hands
			ctx.lineWidth = 1.5 * scale;
			ctx.beginPath();
			ctx.moveTo(8 * scale, 9.2 * scale);
			ctx.lineTo(8 * scale, 6.2 * scale);
			ctx.moveTo(8 * scale, 9.2 * scale);
			ctx.lineTo(10.6 * scale, 9.2 * scale);
			ctx.stroke();
		} else {
			ctx.fillStyle = "#10B981";
			const r = 1.2 * scale;
			const drawBar = (x: number, y: number, w: number, h: number): void => {
				ctx.beginPath();
				if (typeof ctx.roundRect === "function") {
					ctx.roundRect(x, y, w, h, r);
				} else {
					ctx.rect(x, y, w, h);
				}
				ctx.fill();
			};
			drawBar(3.6 * scale, 3 * scale, 3.2 * scale, 10 * scale);
			drawBar(9.2 * scale, 3 * scale, 3.2 * scale, 10 * scale);
		}

		if (typeof canvas.toDataURL === "function") {
			image.addRepresentation({
				scaleFactor: scale,
				dataURL: canvas.toDataURL("image/png"),
			});
			builtAny = true;
		}
	}

	if (builtAny && typeof image.setTemplateImage === "function") {
		image.setTemplateImage(false);
	}

	return { image, hasCanvasIcon: builtAny };
}

export interface TrayHandlers {
	getMode: () => PomoMode;
	isRunning: () => boolean;
	getRemainingMs: () => number;
	getSelectedTask: () => PomoTaskItem | null;
	onToggleStartPause: () => void;
	onSkipPhase: () => void;
	onReset: () => void;
	onOpenPanel: () => void;
}

export class TrayController {
	private tray: ElectronTrayLike | null = null;
	private hasCanvasTrayIcon = false;
	private lastTrayMode: PomoMode | null = null;
	private handlers: TrayHandlers;

	constructor(handlers: TrayHandlers) {
		this.handlers = handlers;
	}

	private isSupported(): boolean {
		return Platform.isDesktopApp && Platform.isMacOS;
	}

	syncVisibility(showInSystemMenu: boolean): void {
		if (!this.isSupported() || !showInSystemMenu) {
			this.destroy();
			return;
		}
		if (!this.tray) {
			this.ensureTray(showInSystemMenu);
		}
		this.update(showInSystemMenu);
	}

	resetModeCache(): void {
		this.lastTrayMode = null;
	}

	rebuildMenu(showInSystemMenu: boolean): void {
		if (!this.tray || !this.isSupported() || !showInSystemMenu) return;
		const remote = getElectronRemote();
		if (!remote) return;

		const selected = this.handlers.getSelectedTask();
		const taskLabel = selected
			? "Task: " + selected.text.slice(0, 48)
			: "No task selected";

		const mode = this.handlers.getMode();
		const running = this.handlers.isRunning();

		const template: ElectronMenuTemplateItem[] = [
			{ label: taskLabel, enabled: false },
			{ type: "separator" },
			{
				label: running ? "Pause" : "Start",
				click: () => this.handlers.onToggleStartPause(),
			},
			{
				label: mode === "focus" ? "Switch to break" : "Switch to focus",
				click: () => this.handlers.onSkipPhase(),
			},
			{
				label: "Reset",
				click: () => this.handlers.onReset(),
			},
			{ type: "separator" },
			{
				label: "Open timer panel",
				click: () => this.handlers.onOpenPanel(),
			},
		];

		try {
			const menu = remote.Menu.buildFromTemplate(template);
			this.tray.setContextMenu(menu);
		} catch {
			// Ignore tray menu errors if Electron remote is restricted
		}
	}

	update(showInSystemMenu: boolean): void {
		if (!this.tray || !this.isSupported() || !showInSystemMenu) return;
		const remote = getElectronRemote();
		const mode = this.handlers.getMode();
		const timeStr = formatTime(this.handlers.getRemainingMs());

		if (remote && this.lastTrayMode !== mode) {
			try {
				const iconInfo = createMenuBarIcon(remote, mode);
				this.tray.setImage(iconInfo.image);
				this.hasCanvasTrayIcon = iconInfo.hasCanvasIcon;
				this.lastTrayMode = mode;
			} catch {
				// Ignore tray icon update errors
			}
		}

		let prefix = "";
		if (mode === "break") {
			prefix = this.hasCanvasTrayIcon ? "" : "⏸️ ";
		} else if (!this.hasCanvasTrayIcon) {
			prefix = "⏱️ ";
		}

		const titleText = prefix + timeStr;
		try {
			if (typeof this.tray.setTitle === "function") {
				this.tray.setTitle(titleText);
			}
			if (typeof this.tray.setToolTip === "function") {
				const running = this.handlers.isRunning();
				const stateText =
					(mode === "focus" ? "Focus" : "Break") +
					(running ? "" : " (Paused)");
				const selected = this.handlers.getSelectedTask();
				this.tray.setToolTip(
					"Pomo Tasks · " +
					stateText +
					" " +
					timeStr +
					(selected ? " · " + selected.displayLabel : ""),
				);
			}
		} catch {
			// Ignore tray title/tooltip errors
		}
	}

	destroy(): void {
		if (this.tray) {
			try {
				this.tray.destroy();
			} catch {
				// Ignore tray destroy errors
			}
			this.tray = null;
			this.lastTrayMode = null;
		}
	}

	private ensureTray(showInSystemMenu: boolean): void {
		if (this.tray || !this.isSupported() || !showInSystemMenu) return;
		const remote = getElectronRemote();
		if (!remote) return;

		const mode = this.handlers.getMode();
		try {
			const iconInfo = createMenuBarIcon(remote, mode);
			this.tray = new remote.Tray(iconInfo.image);
			this.hasCanvasTrayIcon = iconInfo.hasCanvasIcon;
			this.lastTrayMode = mode;
			this.rebuildMenu(showInSystemMenu);
			this.update(showInSystemMenu);
		} catch {
			this.tray = null;
		}
	}
}
