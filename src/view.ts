import { ItemView, Keymap, Platform, WorkspaceLeaf } from "obsidian";
import type PomoTasksPlugin from "./main";
import { VIEW_TYPE_POMO_TASKS } from "./types";
import { clampMinutes, cleanTaskTitle, formatTime } from "./utils";

export class PomoTasksView extends ItemView {
	private plugin: PomoTasksPlugin;
	private configOpen = false;
	private clockEl: HTMLElement | null = null;
	private progressEl: HTMLElement | null = null;
	private circleRingEl: SVGCircleElement | null = null;
	private circleSubEl: HTMLElement | null = null;
	private circleCircumference = 0;
	private startBtnEl: HTMLButtonElement | null = null;
	private statusLabelEl: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PomoTasksPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_POMO_TASKS;
	}

	getDisplayText(): string {
		return "Pomo tasks";
	}

	getIcon(): string {
		return "timer";
	}

	async onOpen(): Promise<void> {
		this.plugin.registerViewInstance(this);
		await this.plugin.loadTasks();
		this.render();
	}

	onClose(): Promise<void> {
		this.plugin.unregisterViewInstance(this);
		return Promise.resolve();
	}

	render(): void {
		const container = this.contentEl;
		container.empty();
		container.addClass("pomo-tasks-container");

		const plugin = this.plugin;
		const isFocus = plugin.mode === "focus";

		// Timer Card
		const card = container.createDiv({ cls: "pomo-tasks-card" });

		if (plugin.settings.showModeTabs) {
			const modeTabs = card.createDiv({ cls: "pomo-tasks-mode-tabs" });
			const focusTab = modeTabs.createEl("button", {
				cls: "pomo-tasks-mode-tab is-focus" + (isFocus ? " is-active" : ""),
				text: "Focus (" + plugin.settings.focusMinutes + "m)",
				attr: { type: "button" },
			});
			focusTab.addEventListener("click", () => {
				plugin.switchMode("focus", false);
			});

			const breakTab = modeTabs.createEl("button", {
				cls: "pomo-tasks-mode-tab is-break" + (!isFocus ? " is-active" : ""),
				text: "Break (" + plugin.settings.breakMinutes + "m)",
				attr: { type: "button" },
			});
			breakTab.addEventListener("click", () => {
				plugin.switchMode("break", false);
			});
		}

		this.progressEl = null;
		this.circleRingEl = null;
		this.circleSubEl = null;
		this.circleCircumference = 0;

		if (plugin.settings.timerStyle === "circular") {
			const circleWrap = card.createDiv({ cls: "pomo-tasks-circle-wrap" });
			const svg = circleWrap.createSvg("svg", {
				cls: "pomo-tasks-circle-svg",
				attr: { viewBox: "0 0 220 220" },
			});

			const cx = 110;
			const cy = 110;
			for (let t = 0; t < 60; t++) {
				const isMajor = t % 5 === 0;
				const angle = (t * 6 - 90) * (Math.PI / 180);
				const rOuter = 103;
				const rInner = isMajor ? 91 : 96;
				svg.createSvg("line", {
					cls: isMajor ? "pomo-tasks-tick-major" : "pomo-tasks-tick-minor",
					attr: {
						x1: (cx + Math.cos(angle) * rInner).toFixed(2),
						y1: (cy + Math.sin(angle) * rInner).toFixed(2),
						x2: (cx + Math.cos(angle) * rOuter).toFixed(2),
						y2: (cy + Math.sin(angle) * rOuter).toFixed(2),
					},
				});
			}

			const ringRadius = 82;
			this.circleCircumference = 2 * Math.PI * ringRadius;
			svg.createSvg("circle", {
				cls: "pomo-tasks-ring-track",
				attr: {
					cx,
					cy,
					r: ringRadius,
				},
			});
			this.circleRingEl = svg.createSvg("circle", {
				cls: ["pomo-tasks-ring-progress", isFocus ? "is-focus" : "is-break"],
				attr: {
					cx,
					cy,
					r: ringRadius,
					transform: "rotate(-90 110 110)",
					"stroke-dasharray": this.circleCircumference.toFixed(2),
					"stroke-dashoffset": this.circleCircumference.toFixed(2),
				},
			});

			const center = circleWrap.createDiv({ cls: "pomo-tasks-circle-center" });
			this.clockEl = center.createDiv({
				cls: "pomo-tasks-circle-clock",
				text: formatTime(plugin.remainingMs),
			});
			this.circleSubEl = center.createDiv({
				cls: "pomo-tasks-circle-sub",
				text: plugin.running ? (isFocus ? "Focus" : "Break") : "Paused",
			});
		} else {
			this.clockEl = card.createDiv({
				cls: "pomo-tasks-clock",
				text: formatTime(plugin.remainingMs),
			});

			const track = card.createDiv({ cls: "pomo-tasks-progress-track" });
			this.progressEl = track.createDiv({
				cls: "pomo-tasks-progress-fill " + (isFocus ? "is-focus" : "is-break"),
			});
		}
		this.updateProgressVisuals();

		const controls = card.createDiv({ cls: "pomo-tasks-controls" });
		this.startBtnEl = controls.createEl("button", {
			cls: "mod-cta",
			text: plugin.running ? "Pause" : "Start",
			attr: { type: "button" },
		});
		this.startBtnEl.addEventListener("click", () => {
			plugin.toggleStartPause();
		});

		const resetBtn = controls.createEl("button", {
			text: "Reset",
			attr: { type: "button" },
		});
		resetBtn.addEventListener("click", () => {
			plugin.reset();
		});

		const skipBtn = controls.createEl("button", {
			text: isFocus ? "Break →" : "Focus →",
			attr: {
				type: "button",
				title: isFocus ? "Switch to break" : "Switch to focus",
			},
		});
		skipBtn.addEventListener("click", () => {
			plugin.skipPhase();
		});

		const configBtn = controls.createEl("button", {
			cls: "pomo-tasks-config-btn" + (this.configOpen ? " is-active" : ""),
			text: "⚙️",
			attr: {
				type: "button",
				title: "Toggle timer & task settings",
				"aria-label": "Toggle timer & task settings",
			},
		});
		configBtn.addEventListener("click", () => {
			this.configOpen = !this.configOpen;
			this.render();
		});

		const meta = card.createDiv({ cls: "pomo-tasks-meta" });
		this.statusLabelEl = meta.createSpan({
			text: plugin.running ? "Running" : "Paused",
		});
		meta.createSpan({
			text: "Completed: " + plugin.completedCount,
		});

		// Task Picker Section
		const taskCard = container.createDiv({ cls: "pomo-tasks-card" });
		taskCard.createDiv({
			cls: "pomo-tasks-section-title",
			text: "Current task (" + plugin.tasks.length + ")",
		});

		const selectRow = taskCard.createDiv({ cls: "pomo-tasks-select-row" });
		const selectEl = selectRow.createEl("select", {
			cls: "dropdown pomo-tasks-select",
		});

		const emptyOpt = selectEl.createEl("option", {
			text: plugin.tasks.length ? "-- Select a task --" : "No matching tasks",
			value: "",
		});
		emptyOpt.value = "";

		for (const task of plugin.tasks) {
			const opt = selectEl.createEl("option", {
				text: task.displayLabel,
				value: task.id,
			});
			opt.value = task.id;
			if (task.id === plugin.settings.selectedTaskId) {
				opt.selected = true;
			}
		}
		selectEl.value = plugin.settings.selectedTaskId || "";

		selectEl.addEventListener("change", () => {
			void plugin.selectTask(selectEl.value);
		});

		const refreshBtn = selectRow.createEl("button", {
			cls: "pomo-tasks-icon-btn",
			text: "↻",
			attr: { type: "button", title: "Refresh tasks" },
		});
		refreshBtn.addEventListener("click", () => {
			void (async () => {
				await plugin.loadTasks();
				this.render();
			})();
		});

		const selectedTask = plugin.getSelectedTask();
		if (plugin.settings.showCurrentTaskDetails && selectedTask) {
			const detailsEl = taskCard.createDiv({
				cls: "pomo-tasks-current-details",
				attr: {
					role: "button",
					tabindex: "0",
					title: "Open task note",
				},
			});
			detailsEl.createDiv({
				cls: "pomo-tasks-current-details-text",
				text: selectedTask.text,
			});
			if (selectedTask.kind === "checkbox") {
				detailsEl.createDiv({
					cls: "pomo-tasks-current-details-source",
					text: selectedTask.fileName,
				});
			}
			detailsEl.addEventListener("click", (evt: MouseEvent) => {
				void plugin.openTaskDocument(selectedTask, Keymap.isModEvent(evt));
			});
			detailsEl.addEventListener("auxclick", (evt: MouseEvent) => {
				if (evt.button !== 1) return;
				evt.preventDefault();
				void plugin.openTaskDocument(selectedTask, Keymap.isModEvent(evt));
			});
			detailsEl.addEventListener("keydown", (evt: KeyboardEvent) => {
				if (evt.key !== "Enter" && evt.key !== " ") return;
				evt.preventDefault();
				void plugin.openTaskDocument(selectedTask, Keymap.isModEvent(evt));
			});
		}

		if (!plugin.settings.showTaskList && plugin.taskQueryExplanation) {
			taskCard.createDiv({
				cls: "pomo-tasks-query-explain",
				text: plugin.taskQueryExplanation,
			});
		}

		// Inline Config Panel
		if (this.configOpen) {
			const cfgCard = container.createDiv({
				cls: "pomo-tasks-card pomo-tasks-config",
			});
			this.createCardHeader(cfgCard, "Panel config", "Close panel config", () => {
				this.configOpen = false;
				this.render();
			});

			// Show in system menu toggle
			if (Platform.isDesktopApp && Platform.isMacOS) {
				const menuRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
				menuRow.createSpan({ text: "Show in macOS menu bar" });
				const menuCheckbox = menuRow.createEl("input", {
					attr: { type: "checkbox" },
				});
				menuCheckbox.checked = Boolean(plugin.settings.showInSystemMenu);
				menuCheckbox.addEventListener("change", () => {
					void (async () => {
						plugin.settings.showInSystemMenu = menuCheckbox.checked;
						await plugin.saveSettings();
						plugin.syncSystemMenuVisibility();
					})();
				});
			}

			// Show in status bar toggle
			if (!Platform.isMobile) {
				const statusBarRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
				statusBarRow.createSpan({ text: "Show in status bar" });
				const statusBarCheckbox = statusBarRow.createEl("input", {
					attr: { type: "checkbox" },
				});
				statusBarCheckbox.checked = Boolean(plugin.settings.showInStatusBar);
				statusBarCheckbox.addEventListener("change", () => {
					void (async () => {
						plugin.settings.showInStatusBar = statusBarCheckbox.checked;
						await plugin.saveSettings();
						plugin.updateIndicators();
					})();
				});
			}

			// Show mode tabs toggle
			const modeTabsRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			modeTabsRow.createSpan({ text: "Show mode tabs" });
			const modeTabsCheckbox = modeTabsRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			modeTabsCheckbox.checked = Boolean(plugin.settings.showModeTabs);
			modeTabsCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.showModeTabs = modeTabsCheckbox.checked;
					await plugin.saveSettings();
					this.render();
				})();
			});

			// Show current task details toggle
			const taskDetailsRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			taskDetailsRow.createSpan({ text: "Show current task details" });
			const taskDetailsCheckbox = taskDetailsRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			taskDetailsCheckbox.checked = Boolean(plugin.settings.showCurrentTaskDetails);
			taskDetailsCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.showCurrentTaskDetails = taskDetailsCheckbox.checked;
					await plugin.saveSettings();
					this.render();
				})();
			});

			// Show task list toggle
			const taskListRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			taskListRow.createSpan({ text: "Show task list" });
			const taskListCheckbox = taskListRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			taskListCheckbox.checked = Boolean(plugin.settings.showTaskList);
			taskListCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.showTaskList = taskListCheckbox.checked;
					await plugin.saveSettings();
					this.render();
				})();
			});

			// Enable sounds toggle
			const soundRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			soundRow.createSpan({ text: "Enable sounds" });
			const soundCheckbox = soundRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			soundCheckbox.checked = Boolean(plugin.settings.enableSounds);
			soundCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.enableSounds = soundCheckbox.checked;
					await plugin.saveSettings();
				})();
			});

			// Append tomatoes to task toggle
			const tomatoRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			tomatoRow.createSpan({ text: "Append tomatoes to task" });
			const tomatoCheckbox = tomatoRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			tomatoCheckbox.checked = Boolean(plugin.settings.appendTomatoesToTask);
			tomatoCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.appendTomatoesToTask = tomatoCheckbox.checked;
					await plugin.saveSettings();
				})();
			});

			// Auto pause after focus toggle
			const autoPauseRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			autoPauseRow.createSpan({ text: "Auto pause after focus" });
			const autoPauseCheckbox = autoPauseRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			autoPauseCheckbox.checked = Boolean(plugin.settings.autoPauseAfterFocus);
			autoPauseCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.autoPauseAfterFocus = autoPauseCheckbox.checked;
					await plugin.saveSettings();
				})();
			});

			// Timer style selector
			const styleRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			styleRow.createSpan({ text: "Timer style" });
			const styleSelect = styleRow.createEl("select", { cls: "dropdown" });
			const circOpt = styleSelect.createEl("option", {
				text: "Circular",
				value: "circular",
			});
			circOpt.value = "circular";
			const digOpt = styleSelect.createEl("option", {
				text: "Digital",
				value: "digital",
			});
			digOpt.value = "digital";
			styleSelect.value = plugin.settings.timerStyle || "circular";
			styleSelect.addEventListener("change", () => {
				void (async () => {
					plugin.settings.timerStyle =
						styleSelect.value === "digital" ? "digital" : "circular";
					await plugin.saveSettings();
					this.render();
				})();
			});

			// Use Obsidian tasks queries toggle
			const queryModeRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			queryModeRow.createSpan({ text: "Use Obsidian tasks queries" });
			const queryModeCheckbox = queryModeRow.createEl("input", {
				attr: { type: "checkbox" },
			});
			queryModeCheckbox.checked = Boolean(plugin.settings.useObsidianTasksQuery);
			queryModeCheckbox.addEventListener("change", () => {
				void (async () => {
					plugin.settings.useObsidianTasksQuery = queryModeCheckbox.checked;
					await plugin.saveSettings();
					await plugin.loadTasks();
					plugin.updateIndicators();
					this.render();
				})();
			});

			// Optional task filter / query
			if (plugin.settings.useObsidianTasksQuery) {
				const queryRow = cfgCard.createDiv({
					cls: "pomo-tasks-config-row-stacked",
				});
				queryRow.createSpan({ text: "Task query" });
				const queryTextarea = queryRow.createEl("textarea", {
					cls: "pomo-tasks-query-textarea",
					attr: {
						rows: "5",
						placeholder: "not done\ndue before tomorrow\nsort by due",
					},
				});
				queryTextarea.value = plugin.settings.taskFilter;
				queryTextarea.addEventListener("change", () => {
					void (async () => {
						plugin.settings.taskFilter = queryTextarea.value.trim();
						await plugin.saveSettings();
						await plugin.loadTasks();
						plugin.updateIndicators();
						this.render();
					})();
				});
			} else {
				const filterRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
				filterRow.createSpan({ text: "Task filter (optional)" });
				const filterInput = filterRow.createEl("input", {
					attr: {
						type: "text",
						placeholder: "Example: #task",
						value: plugin.settings.taskFilter,
					},
				});
				filterInput.value = plugin.settings.taskFilter;
				filterInput.addEventListener("change", () => {
					void (async () => {
						plugin.settings.taskFilter = filterInput.value.trim();
						await plugin.saveSettings();
						await plugin.loadTasks();
						plugin.updateIndicators();
						this.render();
					})();
				});
			}

			// Focus minutes
			const focusRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			focusRow.createSpan({ text: "Focus length (min)" });
			const focusInput = focusRow.createEl("input", {
				attr: {
					type: "number",
					min: "1",
					max: "240",
					value: String(plugin.settings.focusMinutes),
				},
			});
			focusInput.value = String(plugin.settings.focusMinutes);
			focusInput.addEventListener("change", () => {
				void (async () => {
					plugin.settings.focusMinutes = clampMinutes(focusInput.value, 25);
					await plugin.saveSettings();
					plugin.applyDurationChange("focus");
					this.render();
				})();
			});

			// Break minutes
			const breakRow = cfgCard.createDiv({ cls: "pomo-tasks-config-row" });
			breakRow.createSpan({ text: "Break length (min)" });
			const breakInput = breakRow.createEl("input", {
				attr: {
					type: "number",
					min: "1",
					max: "240",
					value: String(plugin.settings.breakMinutes),
				},
			});
			breakInput.value = String(plugin.settings.breakMinutes);
			breakInput.addEventListener("change", () => {
				void (async () => {
					plugin.settings.breakMinutes = clampMinutes(breakInput.value, 5);
					await plugin.saveSettings();
					plugin.applyDurationChange("break");
					this.render();
				})();
			});
		}

		// Task List Section
		if (plugin.settings.showTaskList) {
			const listCard = container.createDiv({
				cls: "pomo-tasks-card pomo-tasks-list-card",
			});
			this.createCardHeader(
				listCard,
				"Tasks (" + plugin.tasks.length + ")",
				"Hide task list",
				() => {
					void (async () => {
						plugin.settings.showTaskList = false;
						await plugin.saveSettings();
						this.render();
					})();
				},
			);

			if (plugin.taskQueryExplanation) {
				listCard.createDiv({
					cls: "pomo-tasks-query-explain",
					text: plugin.taskQueryExplanation,
				});
			}

			if (plugin.tasks.length === 0) {
				listCard.createDiv({
					cls: "pomo-tasks-list-empty",
					text: "No matching tasks",
				});
			} else {
				const listEl = listCard.createDiv({ cls: "pomo-tasks-list" });
				let currentGroup: string | undefined;
				for (const task of plugin.tasks) {
					if (task.group !== undefined && task.group !== currentGroup) {
						currentGroup = task.group;
						listEl.createDiv({
							cls: "pomo-tasks-list-group",
							text: task.group,
						});
					}

					const isSelected = task.id === plugin.settings.selectedTaskId;
					const isActiveFocus =
						isSelected && plugin.mode === "focus" && plugin.running;
					const isDone = Boolean(task.completed);
					const itemEl = listEl.createDiv({
						cls:
							"pomo-tasks-list-item" +
							(isSelected ? " is-selected" : "") +
							(isDone ? " is-done" : ""),
					});

					const checkboxEl = itemEl.createEl("input", {
						cls: "task-list-item-checkbox pomo-tasks-list-checkbox",
						attr: {
							type: "checkbox",
							"aria-label": isDone ? "Reopen task" : "Mark task done",
						},
					});
					checkboxEl.checked = isDone;
					checkboxEl.addEventListener("change", () => {
						checkboxEl.disabled = true;
						void plugin.markSelectedTaskDone(task);
					});

					const bodyEl = itemEl.createDiv({
						cls: "pomo-tasks-list-body",
						attr: {
							role: "button",
							tabindex: "0",
							title: "Open task note",
						},
					});
					bodyEl.createDiv({
						cls: "pomo-tasks-list-text",
						text: cleanTaskTitle(task.text) || task.text,
					});
					if (task.kind === "checkbox") {
						bodyEl.createDiv({
							cls: "pomo-tasks-list-source",
							text: task.fileName,
						});
					}
					bodyEl.addEventListener("click", (evt: MouseEvent) => {
						void plugin.openTaskDocument(task, Keymap.isModEvent(evt));
					});
					bodyEl.addEventListener("auxclick", (evt: MouseEvent) => {
						if (evt.button !== 1) return;
						evt.preventDefault();
						void plugin.openTaskDocument(task, Keymap.isModEvent(evt));
					});
					bodyEl.addEventListener("keydown", (evt: KeyboardEvent) => {
						if (evt.key !== "Enter" && evt.key !== " ") return;
						evt.preventDefault();
						void plugin.openTaskDocument(task, Keymap.isModEvent(evt));
					});

					const playBtn = itemEl.createEl("button", {
						cls:
							"pomo-tasks-icon-btn pomo-tasks-play-btn" +
							(isActiveFocus ? " is-active" : ""),
						text: "▶",
						attr: {
							type: "button",
							title: "Start focus timer on this task",
							"aria-label": "Start focus timer on this task",
						},
					});
					playBtn.addEventListener("click", () => {
						void plugin.startFocusOnTask(task.id);
					});
				}
			}
		}
	}

	updateProgressVisuals(): void {
		const total = this.plugin.totalMs || 1;
		const remainingRatio = Math.max(0, Math.min(1, this.plugin.remainingMs / total));
		const elapsedRatio = 1 - remainingRatio;
		if (this.progressEl) {
			this.progressEl.setCssProps({
				"--pomo-progress": (elapsedRatio * 100).toFixed(1) + "%",
			});
		}
		if (this.circleRingEl && this.circleCircumference > 0) {
			const offset = this.circleCircumference * (1 - elapsedRatio);
			this.circleRingEl.setAttribute("stroke-dashoffset", offset.toFixed(2));
		}
		if (this.circleSubEl) {
			const label = this.plugin.running
				? this.plugin.mode === "focus"
					? "Focus"
					: "Break"
				: "Paused";
			this.circleSubEl.setText(label);
		}
	}

	updateCountdownOnly(): void {
		if (this.clockEl) {
			this.clockEl.setText(formatTime(this.plugin.remainingMs));
		}
		this.updateProgressVisuals();
		if (this.startBtnEl) {
			this.startBtnEl.setText(this.plugin.running ? "Pause" : "Start");
		}
		if (this.statusLabelEl) {
			this.statusLabelEl.setText(this.plugin.running ? "Running" : "Paused");
		}
	}

	private createCardHeader(
		card: HTMLElement,
		titleText: string,
		closeTitle: string,
		onClose: () => void,
	): void {
		const header = card.createDiv({ cls: "pomo-tasks-section-header" });
		header.createDiv({
			cls: "pomo-tasks-section-title",
			text: titleText,
		});
		const closeBtn = header.createEl("button", {
			cls: "pomo-tasks-close-btn",
			text: "×",
			attr: {
				type: "button",
				title: closeTitle,
				"aria-label": closeTitle,
			},
		});
		closeBtn.addEventListener("click", onClose);
	}
}
