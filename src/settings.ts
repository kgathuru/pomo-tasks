import {
	App,
	Platform,
	PluginSettingTab,
	requireApiVersion,
	Setting,
	SettingDefinitionItem,
} from "obsidian";
import type PomoTasksPlugin from "./main";
import { clampMinutes } from "./utils";

export class PomoTasksSettingTab extends PluginSettingTab {
	private plugin: PomoTasksPlugin;

	constructor(app: App, plugin: PomoTasksPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const validateMinutes = (value: number): string | undefined =>
			!Number.isFinite(value) || value < 1 || value > 240
				? "Enter a number between 1 and 240."
				: undefined;

		return [
			{
				name: "Show in macOS system menu bar",
				desc: "On macOS, show the countdown and focus/break icon in the top menu bar.",
				visible: () => Platform.isDesktopApp && Platform.isMacOS,
				control: {
					type: "toggle",
					key: "showInSystemMenu",
					defaultValue: true,
				},
			},
			{
				name: "Show in status bar",
				desc: "Display the countdown in Obsidian's bottom status bar.",
				visible: () => !Platform.isMobile,
				control: {
					type: "toggle",
					key: "showInStatusBar",
					defaultValue: true,
				},
			},
			{
				name: "Show mode tabs",
				desc: "Display the focus and break mode tabs above the timer.",
				control: {
					type: "toggle",
					key: "showModeTabs",
					defaultValue: true,
				},
			},
			{
				name: "Show current task details",
				desc: "Display the selected task below the task selector dropdown.",
				control: {
					type: "toggle",
					key: "showCurrentTaskDetails",
					defaultValue: true,
				},
			},
			{
				name: "Show task list",
				desc: "Display the filtered list of open tasks in the timer panel.",
				control: {
					type: "toggle",
					key: "showTaskList",
					defaultValue: false,
				},
			},
			{
				name: "Enable sounds",
				desc: "Play a chime when a focus or break timer finishes.",
				control: {
					type: "toggle",
					key: "enableSounds",
					defaultValue: true,
				},
			},
			{
				name: "Append tomatoes to task",
				desc: "Append a 🍅 to the selected task each time a focus session completes.",
				control: {
					type: "toggle",
					key: "appendTomatoesToTask",
					defaultValue: true,
				},
			},
			{
				name: "Auto pause after focus",
				desc: "Pause the timer when a focus session completes instead of starting the break automatically.",
				control: {
					type: "toggle",
					key: "autoPauseAfterFocus",
					defaultValue: false,
				},
			},
			{
				name: "Timer style",
				desc: "Choose between the circular dial with tick marks or digital progress bar.",
				control: {
					type: "dropdown",
					key: "timerStyle",
					defaultValue: "circular",
					options: {
						circular: "Circular",
						digital: "Digital",
					},
				},
			},
			{
				name: "Use Obsidian tasks queries",
				desc: "Interpret the task filter as an Obsidian tasks query instead of simple tag/keyword tokens.",
				control: {
					type: "toggle",
					key: "useObsidianTasksQuery",
					defaultValue: false,
				},
			},
			{
				id: "taskFilterText",
				name: "Task filter",
				desc: "Optional tag or keyword filter (for example #task or #now). Leave blank to list all open tasks.",
				visible: () => !this.plugin.settings.useObsidianTasksQuery,
				control: {
					type: "text",
					key: "taskFilter",
					defaultValue: "#task",
					placeholder: "Example: #task",
				},
			},
			{
				id: "taskFilterQuery",
				name: "Task query",
				desc: "Obsidian tasks query (one instruction per line, for example: not done, due before tomorrow, sort by due).",
				visible: () => this.plugin.settings.useObsidianTasksQuery,
				control: {
					type: "textarea",
					key: "taskFilter",
					defaultValue: "not done",
					placeholder: "not done\ndue before tomorrow\nlimit 100\nsort by due",
					rows: 6,
				},
			},
			{
				name: "Focus period length (minutes)",
				desc: "Duration of each pomodoro focus session (default: 25).",
				control: {
					type: "number",
					key: "focusMinutes",
					defaultValue: 25,
					placeholder: "25",
					min: 1,
					max: 240,
					step: 1,
					validate: validateMinutes,
				},
			},
			{
				name: "Break period length (minutes)",
				desc: "Duration of each break period (default: 5).",
				control: {
					type: "number",
					key: "breakMinutes",
					defaultValue: 5,
					placeholder: "5",
					min: 1,
					max: 240,
					step: 1,
					validate: validateMinutes,
				},
			},
		];
	}

	getControlValue(key: string): unknown {
		switch (key) {
			case "showInSystemMenu":
				return this.plugin.settings.showInSystemMenu;
			case "showInStatusBar":
				return this.plugin.settings.showInStatusBar;
			case "showModeTabs":
				return this.plugin.settings.showModeTabs;
			case "showCurrentTaskDetails":
				return this.plugin.settings.showCurrentTaskDetails;
			case "showTaskList":
				return this.plugin.settings.showTaskList;
			case "enableSounds":
				return this.plugin.settings.enableSounds;
			case "appendTomatoesToTask":
				return this.plugin.settings.appendTomatoesToTask;
			case "autoPauseAfterFocus":
				return this.plugin.settings.autoPauseAfterFocus;
			case "timerStyle":
				return this.plugin.settings.timerStyle || "circular";
			case "useObsidianTasksQuery":
				return this.plugin.settings.useObsidianTasksQuery;
			case "taskFilter":
				return this.plugin.settings.taskFilter;
			case "focusMinutes":
				return this.plugin.settings.focusMinutes;
			case "breakMinutes":
				return this.plugin.settings.breakMinutes;
			default:
				return undefined;
		}
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		switch (key) {
			case "showInSystemMenu":
				this.plugin.settings.showInSystemMenu = Boolean(value);
				await this.plugin.saveSettings();
				this.plugin.syncSystemMenuVisibility();
				break;
			case "showInStatusBar":
				this.plugin.settings.showInStatusBar = Boolean(value);
				await this.plugin.saveSettings();
				this.plugin.updateIndicators();
				break;
			case "showModeTabs":
				this.plugin.settings.showModeTabs = Boolean(value);
				await this.plugin.saveSettings();
				this.plugin.refreshViews();
				break;
			case "showCurrentTaskDetails":
				this.plugin.settings.showCurrentTaskDetails = Boolean(value);
				await this.plugin.saveSettings();
				this.plugin.refreshViews();
				break;
			case "showTaskList":
				this.plugin.settings.showTaskList = Boolean(value);
				await this.plugin.saveSettings();
				this.plugin.refreshViews();
				break;
			case "enableSounds":
				this.plugin.settings.enableSounds = Boolean(value);
				await this.plugin.saveSettings();
				break;
			case "appendTomatoesToTask":
				this.plugin.settings.appendTomatoesToTask = Boolean(value);
				await this.plugin.saveSettings();
				break;
			case "autoPauseAfterFocus":
				this.plugin.settings.autoPauseAfterFocus = Boolean(value);
				await this.plugin.saveSettings();
				break;
			case "timerStyle":
				this.plugin.settings.timerStyle =
					value === "digital" ? "digital" : "circular";
				await this.plugin.saveSettings();
				this.plugin.refreshViews();
				break;
			case "useObsidianTasksQuery":
				this.plugin.settings.useObsidianTasksQuery = Boolean(value);
				await this.plugin.saveSettings();
				if (requireApiVersion("1.13.0")) {
					this.refreshDomState();
				}
				await this.plugin.loadTasks();
				this.plugin.refreshViews();
				this.plugin.updateIndicators();
				break;
			case "taskFilter":
				this.plugin.settings.taskFilter =
					typeof value === "string" ? value.trim() : "";
				await this.plugin.saveSettings();
				await this.plugin.loadTasks();
				this.plugin.refreshViews();
				this.plugin.updateIndicators();
				break;
			case "focusMinutes": {
				const parsed = Number(value);
				if (!Number.isFinite(parsed) || parsed <= 0) return;
				this.plugin.settings.focusMinutes = clampMinutes(parsed, 25);
				await this.plugin.saveSettings();
				this.plugin.applyDurationChange("focus");
				this.plugin.refreshViews();
				break;
			}
			case "breakMinutes": {
				const parsed = Number(value);
				if (!Number.isFinite(parsed) || parsed <= 0) return;
				this.plugin.settings.breakMinutes = clampMinutes(parsed, 5);
				await this.plugin.saveSettings();
				this.plugin.applyDurationChange("break");
				this.plugin.refreshViews();
				break;
			}
		}
	}

	display(): void {
		this.renderLegacySettings();
	}

	private renderLegacySettings(): void {
		const { containerEl } = this;
		containerEl.empty();

		if (Platform.isDesktopApp && Platform.isMacOS) {
			new Setting(containerEl)
				.setName("Show in macOS system menu bar")
				.setDesc(
					"On macOS, show the countdown and focus/break icon in the top menu bar.",
				)
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.showInSystemMenu)
						.onChange(async (value) => {
							this.plugin.settings.showInSystemMenu = value;
							await this.plugin.saveSettings();
							this.plugin.syncSystemMenuVisibility();
						}),
				);
		}

		if (!Platform.isMobile) {
			new Setting(containerEl)
				.setName("Show in status bar")
				.setDesc("Display the countdown in Obsidian's bottom status bar.")
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.showInStatusBar)
						.onChange(async (value) => {
							this.plugin.settings.showInStatusBar = value;
							await this.plugin.saveSettings();
							this.plugin.updateIndicators();
						}),
				);
		}

		new Setting(containerEl)
			.setName("Show mode tabs")
			.setDesc("Display the focus and break mode tabs above the timer.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showModeTabs)
					.onChange(async (value) => {
						this.plugin.settings.showModeTabs = value;
						await this.plugin.saveSettings();
						this.plugin.refreshViews();
					}),
			);

		new Setting(containerEl)
			.setName("Show current task details")
			.setDesc("Display the selected task below the task selector dropdown.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showCurrentTaskDetails)
					.onChange(async (value) => {
						this.plugin.settings.showCurrentTaskDetails = value;
						await this.plugin.saveSettings();
						this.plugin.refreshViews();
					}),
			);

		new Setting(containerEl)
			.setName("Show task list")
			.setDesc("Display the filtered list of open tasks in the timer panel.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showTaskList)
					.onChange(async (value) => {
						this.plugin.settings.showTaskList = value;
						await this.plugin.saveSettings();
						this.plugin.refreshViews();
					}),
			);

		new Setting(containerEl)
			.setName("Enable sounds")
			.setDesc("Play a chime when a focus or break timer finishes.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableSounds)
					.onChange(async (value) => {
						this.plugin.settings.enableSounds = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Append tomatoes to task")
			.setDesc(
				"Append a 🍅 to the selected task each time a focus session completes.",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.appendTomatoesToTask)
					.onChange(async (value) => {
						this.plugin.settings.appendTomatoesToTask = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Auto pause after focus")
			.setDesc(
				"Pause the timer when a focus session completes instead of starting the break automatically.",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoPauseAfterFocus)
					.onChange(async (value) => {
						this.plugin.settings.autoPauseAfterFocus = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Timer style")
			.setDesc(
				"Choose between the circular dial with tick marks or digital progress bar.",
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("circular", "Circular")
					.addOption("digital", "Digital")
					.setValue(this.plugin.settings.timerStyle || "circular")
					.onChange(async (value) => {
						this.plugin.settings.timerStyle =
							value === "digital" ? "digital" : "circular";
						await this.plugin.saveSettings();
						this.plugin.refreshViews();
					}),
			);

		new Setting(containerEl)
			.setName("Use Obsidian tasks queries")
			.setDesc(
				"Interpret the task filter as an Obsidian tasks query instead of simple tag/keyword tokens.",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.useObsidianTasksQuery)
					.onChange(async (value) => {
						this.plugin.settings.useObsidianTasksQuery = value;
						await this.plugin.saveSettings();
						await this.plugin.loadTasks();
						this.plugin.refreshViews();
						this.plugin.updateIndicators();
						this.renderLegacySettings();
					}),
			);

		if (this.plugin.settings.useObsidianTasksQuery) {
			new Setting(containerEl)
				.setName("Task query")
				.setDesc(
					"Obsidian tasks query (one instruction per line, for example: not done, due before tomorrow, sort by due).",
				)
				.addTextArea((text) => {
					text
						.setPlaceholder(
							"not done\ndue before tomorrow\nlimit 100\nsort by due",
						)
						.setValue(this.plugin.settings.taskFilter)
						.onChange(async (value) => {
							this.plugin.settings.taskFilter = value.trim();
							await this.plugin.saveSettings();
							await this.plugin.loadTasks();
							this.plugin.refreshViews();
							this.plugin.updateIndicators();
						});
					text.inputEl.rows = 6;
				});
		} else {
			new Setting(containerEl)
				.setName("Task filter")
				.setDesc(
					"Optional tag or keyword filter (for example #task or #now). Leave blank to list all open tasks.",
				)
				.addText((text) =>
					text
						.setPlaceholder("Example: #task")
						.setValue(this.plugin.settings.taskFilter)
						.onChange(async (value) => {
							this.plugin.settings.taskFilter = value.trim();
							await this.plugin.saveSettings();
							await this.plugin.loadTasks();
							this.plugin.refreshViews();
							this.plugin.updateIndicators();
						}),
				);
		}

		new Setting(containerEl)
			.setName("Focus period length (minutes)")
			.setDesc("Duration of each pomodoro focus session (default: 25).")
			.addText((text) =>
				text
					.setPlaceholder("25")
					.setValue(String(this.plugin.settings.focusMinutes))
					.onChange(async (value) => {
						const parsed = Number(value);
						if (!Number.isFinite(parsed) || parsed <= 0) return;
						this.plugin.settings.focusMinutes = clampMinutes(parsed, 25);
						await this.plugin.saveSettings();
						this.plugin.applyDurationChange("focus");
						this.plugin.refreshViews();
					}),
			);

		new Setting(containerEl)
			.setName("Break period length (minutes)")
			.setDesc("Duration of each break period (default: 5).")
			.addText((text) =>
				text
					.setPlaceholder("5")
					.setValue(String(this.plugin.settings.breakMinutes))
					.onChange(async (value) => {
						const parsed = Number(value);
						if (!Number.isFinite(parsed) || parsed <= 0) return;
						this.plugin.settings.breakMinutes = clampMinutes(parsed, 5);
						await this.plugin.saveSettings();
						this.plugin.applyDurationChange("break");
						this.plugin.refreshViews();
					}),
			);
	}
}
