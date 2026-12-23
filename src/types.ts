export const VIEW_TYPE_POMO_TASKS = "pomo-tasks-view";

export type PomoMode = "focus" | "break";
export type TimerStyle = "circular" | "digital";

export interface PomoTaskItem {
	id: string;
	kind: "checkbox" | "note";
	path: string;
	fileName: string;
	line: number;
	text: string;
	displayLabel: string;
	completed?: boolean;
	group?: string;
}

export interface PomoTasksSettings {
	showInSystemMenu: boolean;
	showInStatusBar: boolean;
	showModeTabs: boolean;
	showCurrentTaskDetails: boolean;
	showTaskList: boolean;
	enableSounds: boolean;
	appendTomatoesToTask: boolean;
	autoPauseAfterFocus: boolean;
	timerStyle: TimerStyle;
	useObsidianTasksQuery: boolean;
	taskFilter: string;
	focusMinutes: number;
	breakMinutes: number;
	selectedTaskId: string;
}

export const DEFAULT_SETTINGS: PomoTasksSettings = {
	showInSystemMenu: true,
	showInStatusBar: true,
	showModeTabs: true,
	showCurrentTaskDetails: true,
	showTaskList: false,
	enableSounds: true,
	appendTomatoesToTask: true,
	autoPauseAfterFocus: false,
	timerStyle: "circular",
	useObsidianTasksQuery: false,
	taskFilter: "#task",
	focusMinutes: 25,
	breakMinutes: 5,
	selectedTaskId: "",
};

export interface ElectronNativeImageLike {
	addRepresentation(opts: { scaleFactor: number; dataURL: string }): void;
	setTemplateImage?(option: boolean): void;
}

export interface ElectronMenuTemplateItem {
	label?: string;
	enabled?: boolean;
	type?: "normal" | "separator" | "submenu" | "checkbox" | "radio";
	click?: () => void;
}

export interface ElectronMenuLike {
	// opaque menu instance
	readonly __brand?: unique symbol;
}

export interface ElectronTrayLike {
	setImage(image: ElectronNativeImageLike): void;
	setTitle?(title: string): void;
	setToolTip?(toolTip: string): void;
	setContextMenu(menu: ElectronMenuLike): void;
	destroy(): void;
}

export interface ElectronRemoteLike {
	Tray: new (image: ElectronNativeImageLike) => ElectronTrayLike;
	Menu: {
		buildFromTemplate(template: ElectronMenuTemplateItem[]): ElectronMenuLike;
	};
	nativeImage: {
		createEmpty(): ElectronNativeImageLike;
	};
}

export interface ObsidianTasksApiV1 {
	executeToggleTaskDoneCommand(line: string, path: string): string;
}
