import { FrontMatterCache } from "obsidian";

export function clampMinutes(value: unknown, fallback: number): number {
	const num = Number(value);
	if (!Number.isFinite(num) || num <= 0) return fallback;
	return Math.max(1, Math.min(240, Math.round(num)));
}

export function formatTime(ms: number): string {
	const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
	const mins = Math.floor(totalSeconds / 60);
	const secs = totalSeconds % 60;
	return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
}

export function todayIsoLocal(): string {
	const now = new Date();
	return (
		now.getFullYear() +
		"-" +
		String(now.getMonth() + 1).padStart(2, "0") +
		"-" +
		String(now.getDate()).padStart(2, "0")
	);
}

export function normalizeFilterTokens(filterText: string | undefined): string[] {
	return String(filterText ?? "")
		.split(/[\s,]+/)
		.map((token) => token.trim().toLowerCase())
		.filter(Boolean);
}

export function extractFrontmatterTags(
	frontmatter: FrontMatterCache | undefined | null,
): string[] {
	if (!frontmatter) return [];
	const tagsValue: unknown = frontmatter["tags"];
	if (tagsValue === undefined || tagsValue === null) return [];
	const rawList: unknown[] = Array.isArray(tagsValue) ? tagsValue : [tagsValue];
	return rawList
		.map((tag) => String(tag).trim().replace(/^#/, "").toLowerCase())
		.filter(Boolean);
}

export function matchesFilter(
	tokens: string[],
	lineText: string,
	fmTags: string[],
	statusText: string,
): boolean {
	if (tokens.length === 0) return true;
	const lowerLine = lineText.toLowerCase();
	const lowerStatus = statusText.toLowerCase();
	for (const tok of tokens) {
		const bare = tok.replace(/^#/, "");
		if (lowerLine.includes(tok)) return true;
		if (tok.startsWith("#")) {
			if (fmTags.includes(bare)) return true;
			if (lowerStatus && lowerStatus === bare) return true;
		}
	}
	return false;
}

export function cleanTaskTitle(text: string): string {
	return text
		.replace(/(^|\s)#[A-Za-z0-9_/-]+/g, "$1")
		.replace(/\s{2,}/g, " ")
		.trim();
}

export function findOpenCheckboxLineIndex(
	lines: string[],
	expectedLine: number,
	expectedText: string,
	allowAnyStatus = false,
): number {
	const pattern = allowAnyStatus
		? /^\s*(?:[-*+]|\d+[.)])\s+\[.\]\s+(.+)$/
		: /^\s*(?:[-*+]|\d+[.)])\s+\[ \]\s+(.+)$/;
	const prefixPattern = allowAnyStatus
		? /^\s*(?:[-*+]|\d+[.)])\s+\[.\]\s+/
		: /^\s*(?:[-*+]|\d+[.)])\s+\[ \]\s+/;

	const atExpected = lines[expectedLine];
	if (expectedLine >= 0 && atExpected !== undefined) {
		const match = atExpected.match(pattern);
		if (match?.[1] && match[1].trim() === expectedText) {
			return expectedLine;
		}
	}

	const byText = lines.findIndex((line) => {
		const match = line.match(pattern);
		return Boolean(match?.[1] && match[1].trim() === expectedText);
	});
	if (byText !== -1) return byText;

	if (
		expectedLine >= 0 &&
		atExpected !== undefined &&
		prefixPattern.test(atExpected)
	) {
		return expectedLine;
	}

	return -1;
}

const TRAILING_TASK_METADATA_PATTERNS: RegExp[] = [
	// Obsidian block ID (e.g. ^block-id)
	/(?:^|\s)\^[A-Za-z0-9-]+$/,
	// Dataview inline fields (e.g. [created:: 2023-04-13] or (created:: 2023-04-13))
	/(?:^|\s)\[[^\]\n]+::[^\]\n]*\]$/,
	/(?:^|\s)\([^)\n]+::[^)\n]*\)$/,
	// Obsidian tags (e.g. #now, #project/sub-task, #2024/q1; excludes pure numbers like #123)
	/(?:^|\s)#[0-9/]*[A-Za-z_\u00C0-\uFFFF-][A-Za-z0-9_\u00C0-\uFFFF/-]*$/,
	// Obsidian Tasks date signifiers (created, start, scheduled, due, done, cancelled)
	/(?:^|\s)(?:➕|🛫|⏳|📅|📆|🗓\uFE0F?|✅|❌)\s*\d{4}-\d{2}-\d{2}$/,
	// Reminder date/time signifier
	/(?:^|\s)⏰\s*\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?$/,
	// Obsidian Tasks priority signifiers
	/(?:^|\s)(?:🔺|⏫|🔼|🔽|⏬)$/,
	// Obsidian Tasks ID and dependency signifiers
	/(?:^|\s)🆔\s*[A-Za-z0-9_-]+$/,
	/(?:^|\s)⛔\s*[A-Za-z0-9_-]+(?:,\s*[A-Za-z0-9_-]+)*$/,
	// Obsidian Tasks recurrence signifier
	/(?:^|\s)🔁\s*every\b[^\n]+$/i,
	// Obsidian Tasks on-completion signifier
	/(?:^|\s)🏁\s+(?:delete|keep)$/i,
];

export function appendTomatoToLine(line: string): string {
	const trimmed = line.trimEnd();
	const checkboxMatch = trimmed.match(/^(\s*(?:[-*+]|\d+[.)])\s+\[.\]\s+)(.*)$/);
	const prefix = checkboxMatch?.[1] ?? "";
	const body = checkboxMatch?.[2] ?? trimmed;

	let splitIdx = body.length;
	while (splitIdx > 0) {
		const slice = body.slice(0, splitIdx).trimEnd();
		let matchedIdx = -1;
		for (const pattern of TRAILING_TASK_METADATA_PATTERNS) {
			const match = slice.match(pattern);
			if (match && match.index !== undefined) {
				matchedIdx = match.index;
				break;
			}
		}
		if (matchedIdx === -1) break;
		splitIdx = matchedIdx;
	}

	const textPart = body.slice(0, splitIdx).trimEnd();
	const suffix = body.slice(splitIdx).trimStart();

	let updatedText: string;
	if (!textPart) {
		updatedText = "🍅";
	} else if (textPart.endsWith("🍅")) {
		updatedText = textPart + "🍅";
	} else {
		updatedText = textPart + " 🍅";
	}

	return suffix ? prefix + updatedText + " " + suffix : prefix + updatedText;
}

export function stripTomatoesFromLine(line: string): string {
	const checkboxMatch = line.match(
		/^(\s*(?:[-*+]|\d+[.)])\s+\[.\]\s+)(.*)$/,
	);
	if (!checkboxMatch?.[1] || checkboxMatch[2] === undefined) {
		return line.replace(/🍅+/g, "").replace(/\s{2,}/g, " ").trimEnd();
	}
	const prefix = checkboxMatch[1];
	const body = checkboxMatch[2]
		.replace(/🍅+/g, "")
		.replace(/\s{2,}/g, " ")
		.trim();
	return prefix + body;
}

export function processTasksApiToggleResult(
	toggled: string,
	wasCompleted: boolean,
): string[] {
	if (toggled.length === 0) {
		return [];
	}
	const resultLines = toggled.split(/\r?\n/);
	if (!wasCompleted && resultLines.length > 1) {
		return resultLines.map((line) =>
			/^\s*(?:[-*+]|\d+[.)])\s+\[ \]\s+/.test(line)
				? stripTomatoesFromLine(line)
				: line,
		);
	}
	return resultLines;
}

interface WindowWithWebkitAudio extends Window {
	webkitAudioContext?: typeof AudioContext;
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
	try {
		const audioWin = window as WindowWithWebkitAudio;
		const AudioCtx = window.AudioContext ?? audioWin.webkitAudioContext;
		if (!AudioCtx) return null;
		if (!sharedAudioContext || sharedAudioContext.state === "closed") {
			sharedAudioContext = new AudioCtx();
		}
		return sharedAudioContext;
	} catch {
		return null;
	}
}

export function unlockAudio(): void {
	try {
		const ctx = getAudioContext();
		if (ctx && ctx.state === "suspended") {
			void ctx.resume().catch(() => {});
		}
	} catch {
		// AudioContext unavailable in some environments
	}
}

export function closeAudio(): void {
	if (sharedAudioContext && sharedAudioContext.state !== "closed") {
		const ctx = sharedAudioContext;
		sharedAudioContext = null;
		if (typeof ctx.close === "function") {
			void ctx.close().catch(() => {});
		}
	} else {
		sharedAudioContext = null;
	}
}

export function playChime(): void {
	try {
		const ctx = getAudioContext();
		if (!ctx) return;

		const scheduleTones = (): void => {
			const now = ctx.currentTime;
			const playTone = (
				freq: number,
				startOffset: number,
				duration: number,
			): void => {
				const osc = ctx.createOscillator();
				const gain = ctx.createGain();
				osc.type = "sine";
				osc.frequency.setValueAtTime(freq, now + startOffset);
				gain.gain.setValueAtTime(0.08, now + startOffset);
				gain.gain.exponentialRampToValueAtTime(
					0.001,
					now + startOffset + duration,
				);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now + startOffset);
				osc.stop(now + startOffset + duration);
			};

			playTone(587.33, 0, 0.2);
			playTone(880, 0.22, 0.35);
		};

		if (ctx.state === "suspended") {
			void ctx
				.resume()
				.then(scheduleTones)
				.catch(() => {});
		} else {
			scheduleTones();
		}
	} catch {
		// AudioContext unavailable in some environments
	}
}
