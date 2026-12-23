import { Notice, OpenViewState, PaneType, Platform, Plugin, TFile } from "obsidian";
import { PomoTasksSettingTab } from "./settings";
import {
	executeTasksQuery,
	extractTasksFromMarkdown,
	ParsedObsidianTask,
} from "./tasks-query";
import { TrayController } from "./tray";
import {
	DEFAULT_SETTINGS,
	ObsidianTasksApiV1,
	PomoMode,
	PomoTaskItem,
	PomoTasksSettings,
	VIEW_TYPE_POMO_TASKS,
} from "./types";
import {
	appendTomatoToLine,
	clampMinutes,
	cleanTaskTitle,
	closeAudio,
	extractFrontmatterTags,
	findOpenCheckboxLineIndex,
	formatTime,
	matchesFilter,
	normalizeFilterTokens,
	playChime,
	processTasksApiToggleResult,
	todayIsoLocal,
	unlockAudio,
} from "./utils";
import { PomoTasksView } from "./view";

interface AppWithPlugins {
	plugins?: {
		enabledPlugins?: Set<string>;
		plugins?: Record<
			string,
			{ apiV1?: Partial<ObsidianTasksApiV1> } | undefined
		>;
	};
}

export default class PomoTasksPlugin extends Plugin {
	settings!: PomoTasksSettings;
	mode: PomoMode = "focus";
	running = false;
	totalMs = 25 * 60 * 1000;
	remainingMs = 25 * 60 * 1000;
	endTime = 0;
	completedCount = 0;
	tasks: PomoTaskItem[] = [];
	taskQueryExplanation = "";

	private views = new Set<PomoTasksView>();
	private tickIntervalId: number | null = null;
	private refreshDebounceId: number | null = null;
	private statusBarEl: HTMLElement | null = null;
	private trayController!: TrayController;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.mode = "focus";
		this.running = false;
		this.totalMs = this.settings.focusMinutes * 60 * 1000;
		this.remainingMs = this.totalMs;
		this.endTime = 0;
		this.completedCount = 0;
		this.tasks = [];

		this.trayController = new TrayController({
			getMode: () => this.mode,
			isRunning: () => this.running,
			getRemainingMs: () => this.remainingMs,
			getSelectedTask: () => this.getSelectedTask(),
			onToggleStartPause: () => this.toggleStartPause(),
			onSkipPhase: () => this.skipPhase(),
			onReset: () => this.reset(),
			onOpenPanel: () => {
				void this.activateView();
			},
		});

		this.registerView(VIEW_TYPE_POMO_TASKS, (leaf) => {
			return new PomoTasksView(leaf, this);
		});

		this.addSettingTab(new PomoTasksSettingTab(this.app, this));

		this.addRibbonIcon("timer", "Open pomo tasks", () => {
			void this.activateView();
		});

		if (!Platform.isMobile) {
			this.statusBarEl = this.addStatusBarItem();
			this.statusBarEl.addClass("mod-clickable");
			this.registerDomEvent(this.statusBarEl, "click", () => {
				void this.activateView();
			});
		}

		this.addCommand({
			id: "open-panel",
			name: "Open timer panel",
			callback: () => {
				void this.activateView();
			},
		});
		this.addCommand({
			id: "toggle-timer",
			name: "Start or pause timer",
			callback: () => this.toggleStartPause(),
		});
		this.addCommand({
			id: "reset-timer",
			name: "Reset timer",
			callback: () => this.reset(),
		});
		this.addCommand({
			id: "skip-phase",
			name: "Skip to next phase",
			callback: () => this.skipPhase(),
		});

		const scheduleTaskReload = (): void => {
			if (this.refreshDebounceId !== null) {
				window.clearTimeout(this.refreshDebounceId);
			}
			this.refreshDebounceId = window.setTimeout(() => {
				void (async () => {
					await this.loadTasks();
					this.refreshViews();
					this.trayController.update(this.settings.showInSystemMenu);
				})();
			}, 500);
		};

		this.registerEvent(this.app.vault.on("modify", scheduleTaskReload));
		this.registerEvent(this.app.vault.on("create", scheduleTaskReload));
		this.registerEvent(this.app.vault.on("delete", scheduleTaskReload));
		this.registerEvent(this.app.vault.on("rename", scheduleTaskReload));

		this.registerDomEvent(activeDocument, "visibilitychange", () => {
			if (!activeDocument.hidden && this.running) {
				this.tick();
			}
		});

		this.app.workspace.onLayoutReady(() => {
			void (async () => {
				await this.loadTasks();
				this.refreshViews();
				this.updateIndicators();
			})();
		});

		this.syncSystemMenuVisibility();
		this.updateIndicators();
	}

	onunload(): void {
		this.clearTick();
		if (this.refreshDebounceId !== null) {
			window.clearTimeout(this.refreshDebounceId);
			this.refreshDebounceId = null;
		}
		this.trayController.destroy();
		closeAudio();
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<PomoTasksSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
		this.settings.focusMinutes = clampMinutes(this.settings.focusMinutes, 25);
		this.settings.breakMinutes = clampMinutes(this.settings.breakMinutes, 5);
		if (typeof this.settings.taskFilter !== "string") {
			this.settings.taskFilter = "#task";
		}
		if (this.settings.timerStyle !== "digital") {
			this.settings.timerStyle = "circular";
		}
		this.settings.showModeTabs = this.settings.showModeTabs !== false;
		this.settings.showCurrentTaskDetails =
			this.settings.showCurrentTaskDetails !== false;
		this.settings.showTaskList = this.settings.showTaskList === true;
		this.settings.useObsidianTasksQuery =
			this.settings.useObsidianTasksQuery === true;
		this.settings.appendTomatoesToTask =
			this.settings.appendTomatoesToTask !== false;
		this.settings.autoPauseAfterFocus =
			this.settings.autoPauseAfterFocus === true;
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	registerViewInstance(view: PomoTasksView): void {
		this.views.add(view);
	}

	unregisterViewInstance(view: PomoTasksView): void {
		this.views.delete(view);
	}

	refreshViews(): void {
		this.views.forEach((v) => v.render());
	}

	refreshCountdowns(): void {
		this.views.forEach((v) => v.updateCountdownOnly());
	}

	async activateView(): Promise<void> {
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_POMO_TASKS);
		let leaf = leaves[0] ?? null;
		if (!leaf) {
			leaf =
				this.app.workspace.getRightLeaf(false) ??
				this.app.workspace.getLeaf(false);
			if (leaf) {
				await leaf.setViewState({
					type: VIEW_TYPE_POMO_TASKS,
					active: true,
				});
			}
		}
		if (leaf) {
			await this.app.workspace.revealLeaf(leaf);
		}
	}

	getPhaseDurationMs(mode: PomoMode): number {
		const mins =
			mode === "break"
				? this.settings.breakMinutes
				: this.settings.focusMinutes;
		return clampMinutes(mins, mode === "break" ? 5 : 25) * 60 * 1000;
	}

	applyDurationChange(changedMode: PomoMode): void {
		if (this.mode !== changedMode || this.running) return;
		this.totalMs = this.getPhaseDurationMs(this.mode);
		this.remainingMs = this.totalMs;
		this.updateIndicators();
	}

	clearTick(): void {
		if (this.tickIntervalId !== null) {
			window.clearInterval(this.tickIntervalId);
			this.tickIntervalId = null;
		}
	}

	start(): void {
		if (this.running) return;
		if (this.remainingMs <= 0) {
			this.remainingMs = this.getPhaseDurationMs(this.mode);
		}
		this.totalMs = this.getPhaseDurationMs(this.mode);
		this.endTime = Date.now() + this.remainingMs;
		this.running = true;
		if (this.settings.enableSounds) {
			unlockAudio();
		}
		this.clearTick();
		this.tickIntervalId = this.registerInterval(
			window.setInterval(() => this.tick(), 250),
		);
		this.refreshCountdowns();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	pause(): void {
		if (!this.running) return;
		this.remainingMs = Math.max(0, this.endTime - Date.now());
		this.running = false;
		this.clearTick();
		this.refreshCountdowns();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	toggleStartPause(): void {
		if (this.running) this.pause();
		else this.start();
	}

	reset(): void {
		this.pause();
		this.totalMs = this.getPhaseDurationMs(this.mode);
		this.remainingMs = this.totalMs;
		this.refreshCountdowns();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	switchMode(targetMode: PomoMode, autoStart: boolean): void {
		this.pause();
		this.mode = targetMode === "break" ? "break" : "focus";
		this.totalMs = this.getPhaseDurationMs(this.mode);
		this.remainingMs = this.totalMs;
		this.trayController.resetModeCache();
		if (autoStart) {
			this.start();
		}
		this.refreshViews();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	skipPhase(): void {
		const nextMode: PomoMode = this.mode === "focus" ? "break" : "focus";
		this.switchMode(nextMode, nextMode === "break");
	}

	tick(nowOverride?: number): void {
		if (!this.running) return;
		const now = typeof nowOverride === "number" ? nowOverride : Date.now();
		this.remainingMs = Math.max(0, this.endTime - now);
		if (this.remainingMs <= 0) {
			this.handlePhaseComplete();
			return;
		}
		this.refreshCountdowns();
		this.updateIndicators();
	}

	handlePhaseComplete(): void {
		const finishedMode = this.mode;
		this.running = false;
		this.clearTick();
		this.remainingMs = 0;
		if (this.settings.enableSounds) {
			playChime();
		}

		if (finishedMode === "focus") {
			this.completedCount += 1;
			if (this.settings.appendTomatoesToTask) {
				const selectedTask = this.getSelectedTask();
				if (selectedTask) {
					void this.appendTomatoToTask(selectedTask);
				}
			}
			const autoPause = this.settings.autoPauseAfterFocus;
			new Notice(
				autoPause
					? "Focus complete! Ready for break."
					: "Focus complete! Starting break...",
			);
			this.switchMode("break", !autoPause);
		} else {
			new Notice("Break finished! Ready to focus.");
			this.switchMode("focus", false);
		}
	}

	getSelectedTask(): PomoTaskItem | null {
		const id = this.settings.selectedTaskId;
		if (!id) return null;
		for (const task of this.tasks) {
			if (task.id === id) return task;
		}
		return null;
	}

	async selectTask(taskId: string): Promise<void> {
		this.settings.selectedTaskId = taskId || "";
		await this.saveSettings();
		this.refreshViews();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	async startFocusOnTask(taskId: string): Promise<void> {
		if (this.settings.enableSounds) {
			unlockAudio();
		}
		this.settings.selectedTaskId = taskId || "";
		await this.saveSettings();
		if (this.mode !== "focus") {
			this.switchMode("focus", true);
			return;
		}
		if (!this.running) {
			this.start();
		}
		this.refreshViews();
		this.updateIndicators();
		this.trayController.rebuildMenu(this.settings.showInSystemMenu);
	}

	async openTaskDocument(
		task: PomoTaskItem,
		newLeaf: PaneType | boolean = false,
	): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;

		const leaf = this.app.workspace.getLeaf(newLeaf);
		const openState: OpenViewState = { active: true };
		if (task.kind === "checkbox" && task.line >= 0) {
			openState.eState = { line: task.line };
		}
		await leaf.openFile(file, openState);
		await this.app.workspace.revealLeaf(leaf);
	}

	async loadTasks(): Promise<PomoTaskItem[]> {
		const files = this.app.vault.getMarkdownFiles();

		if (this.settings.useObsidianTasksQuery) {
			const allTasks: ParsedObsidianTask[] = [];
			for (const file of files) {
				const cache = this.app.metadataCache.getFileCache(file);
				const fmTags = extractFrontmatterTags(cache?.frontmatter);
				const content = await this.app.vault.cachedRead(file);
				allTasks.push(
					...extractTasksFromMarkdown(
						file.path,
						file.basename,
						content,
						fmTags,
					),
				);
			}

			const queryResult = executeTasksQuery(
				allTasks,
				this.settings.taskFilter,
			);
			this.tasks = queryResult.items;
			this.taskQueryExplanation = queryResult.explanation;
			if (this.settings.selectedTaskId && !this.getSelectedTask()) {
				this.settings.selectedTaskId = "";
				await this.saveSettings();
			}
			return queryResult.items;
		}

		this.taskQueryExplanation = "";
		const tokens = normalizeFilterTokens(this.settings.taskFilter);
		const results: PomoTaskItem[] = [];

		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = cache?.frontmatter;
			const fmTags = extractFrontmatterTags(fm);
			const content = await this.app.vault.cachedRead(file);
			const lines = content.split(/\r?\n/);
			let inCode = false;
			let hasOpenCheckbox = false;

			for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
				const line = lines[lineIdx];
				if (line === undefined) continue;
				if (/^\s*```/.test(line)) {
					inCode = !inCode;
					continue;
				}
				if (inCode) continue;

				const match = line.match(/^\s*[-*+]\s+\[ \]\s+(.+)$/);
				const captured = match?.[1];
				if (!captured) continue;
				hasOpenCheckbox = true;

				const rawText = captured.trim();
				if (!matchesFilter(tokens, rawText, fmTags, "")) continue;

				const label = cleanTaskTitle(rawText) || rawText;
				results.push({
					id: "cb:" + file.path + ":" + lineIdx,
					kind: "checkbox",
					path: file.path,
					fileName: file.basename,
					line: lineIdx,
					text: rawText,
					displayLabel: label + " (" + file.basename + ")",
				});
			}

			// Include active frontmatter task notes (e.g. tags: [task]) that aren't done/archived
			if (!hasOpenCheckbox && fm) {
				const isCompletedNote = fm["completed"] === true;
				const statusVal: unknown = fm["status"];
				const noteStatus =
					typeof statusVal === "string" || typeof statusVal === "number"
						? String(statusVal).toLowerCase()
						: "";
				const isDoneOrArchivedNote =
					noteStatus === "done" || noteStatus === "archived";
				const hasTaskTag = fmTags.includes("task");

				if (!isCompletedNote && !isDoneOrArchivedNote && hasTaskTag) {
					const noteMatches =
						tokens.length === 0 ||
						matchesFilter(tokens, file.basename, fmTags, noteStatus);
					if (noteMatches) {
						results.push({
							id: "note:" + file.path,
							kind: "note",
							path: file.path,
							fileName: file.basename,
							line: -1,
							text: file.basename,
							displayLabel: file.basename,
						});
					}
				}
			}
		}

		results.sort((a, b) => a.displayLabel.localeCompare(b.displayLabel));

		this.tasks = results;
		if (this.settings.selectedTaskId && !this.getSelectedTask()) {
			this.settings.selectedTaskId = "";
			await this.saveSettings();
		}
		return results;
	}

	async appendTomatoToTask(task: PomoTaskItem): Promise<void> {
		if (task.kind !== "checkbox") return;
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;

		try {
			await this.app.vault.process(file, (content) => {
				const newline = content.includes("\r\n") ? "\r\n" : "\n";
				const lines = content.split(/\r?\n/);
				const idx = findOpenCheckboxLineIndex(lines, task.line, task.text);
				const targetLine = idx !== -1 ? lines[idx] : undefined;
				if (targetLine === undefined) return content;

				lines[idx] = appendTomatoToLine(targetLine);
				return lines.join(newline);
			});

			await this.loadTasks();
			this.refreshViews();
			this.updateIndicators();
			this.trayController.rebuildMenu(this.settings.showInSystemMenu);
		} catch (err) {
			console.error("Pomo Tasks: failed to append tomato to task", err);
		}
	}

	private getObsidianTasksApi(): ObsidianTasksApiV1 | null {
		const pluginManager = (this.app as unknown as AppWithPlugins).plugins;
		if (!pluginManager) return null;
		if (
			pluginManager.enabledPlugins instanceof Set &&
			!pluginManager.enabledPlugins.has("obsidian-tasks-plugin")
		) {
			return null;
		}
		const api = pluginManager.plugins?.["obsidian-tasks-plugin"]?.apiV1;
		if (api && typeof api.executeToggleTaskDoneCommand === "function") {
			return api as ObsidianTasksApiV1;
		}
		return null;
	}

	async markSelectedTaskDone(task: PomoTaskItem): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;

		try {
			if (task.kind === "checkbox") {
				const tasksApi = this.getObsidianTasksApi();
				await this.app.vault.process(file, (content) => {
					const newline = content.includes("\r\n") ? "\r\n" : "\n";
					const lines = content.split(/\r?\n/);
					const idx = findOpenCheckboxLineIndex(
						lines,
						task.line,
						task.text,
						Boolean(task.completed),
					);
					const targetLine = idx !== -1 ? lines[idx] : undefined;
					if (targetLine === undefined) return content;

					if (tasksApi) {
						try {
							const toggled = tasksApi.executeToggleTaskDoneCommand(
								targetLine,
								task.path,
							);
							if (typeof toggled === "string") {
								const replacementLines = processTasksApiToggleResult(
									toggled,
									Boolean(task.completed),
								);
								lines.splice(idx, 1, ...replacementLines);
								return lines.join(newline);
							}
						} catch {
							// Fall back to built-in toggle below
						}
					}

					if (task.completed) {
						lines[idx] = targetLine
							.replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[xX-](\])/, "$1 $2")
							.replace(/(^|\s)✅\s*\d{4}-\d{2}-\d{2}\b/g, "$1")
							.replace(/\s{2,}/g, " ")
							.trimEnd();
					} else {
						lines[idx] =
							targetLine
								.replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[) (\])/, "$1x$2")
								.replace(/(^|\s)✅\s*\d{4}-\d{2}-\d{2}\b/g, "$1")
								.replace(/\s{2,}/g, " ")
								.trimEnd() +
							" ✅ " +
							todayIsoLocal();
					}
					return lines.join(newline);
				});
			} else {
				await this.app.fileManager.processFrontMatter(
					file,
					(fm: Record<string, unknown>) => {
						fm["completed"] = true;
						if (typeof fm["status"] === "string") {
							fm["status"] = "done";
						}
					},
				);
			}

			await this.loadTasks();
			this.refreshViews();
			this.updateIndicators();
			this.trayController.rebuildMenu(this.settings.showInSystemMenu);
		} catch (err) {
			console.error("Pomo Tasks: failed to mark task done", err);
		}
	}

	syncSystemMenuVisibility(): void {
		this.trayController.syncVisibility(this.settings.showInSystemMenu);
	}

	updateIndicators(): void {
		const timeStr = formatTime(this.remainingMs);
		const prefix = this.mode === "break" ? "⏸️ " : "⏱️ ";
		if (this.statusBarEl) {
			this.statusBarEl.toggleClass(
				"pomo-tasks-hidden",
				!this.settings.showInStatusBar,
			);
			if (!this.settings.showInStatusBar) {
				this.statusBarEl.setText("");
			} else {
				const selected = this.getSelectedTask();
				this.statusBarEl.setText(
					prefix +
					timeStr +
					(selected
						? " · " + cleanTaskTitle(selected.text).slice(0, 22)
						: ""),
				);
			}
		}
		this.trayController.update(this.settings.showInSystemMenu);
	}
}
