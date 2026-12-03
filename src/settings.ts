import { App, PluginSettingTab, Setting } from "obsidian";
import type PomoTasksPlugin from "./main";
import { clampMinutes } from "./utils";

export class PomoTasksSettingTab extends PluginSettingTab {
	private plugin: PomoTasksPlugin;

	constructor(app: App, plugin: PomoTasksPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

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
					}),
			);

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
