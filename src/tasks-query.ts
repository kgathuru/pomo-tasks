import { PomoTaskItem } from "./types";

export type ObsidianTaskStatusType =
	| "TODO"
	| "IN_PROGRESS"
	| "DONE"
	| "CANCELLED"
	| "NON_TASK";

export type PriorityName =
	| "highest"
	| "high"
	| "medium"
	| "none"
	| "low"
	| "lowest";

export interface ParsedObsidianTask {
	id: string;
	path: string;
	fileName: string;
	folder: string;
	heading: string;
	line: number;
	rawText: string;
	description: string;
	statusChar: string;
	statusType: ObsidianTaskStatusType;
	isDone: boolean;
	priority: PriorityName;
	priorityLevel: number;
	dueDate: string | null;
	scheduledDate: string | null;
	startDate: string | null;
	createdDate: string | null;
	doneDate: string | null;
	cancelledDate: string | null;
	happensDate: string | null;
	isRecurring: boolean;
	tags: string[];
}

export interface DateRange {
	start: string;
	end: string;
}

type DateField =
	| "due"
	| "scheduled"
	| "start"
	| "created"
	| "done"
	| "cancelled"
	| "happens";

type TextField = "description" | "path" | "filename" | "folder" | "heading";

interface SortSpec {
	field: string;
	reverse: boolean;
}

interface GroupSpec {
	field: string;
	reverse: boolean;
}

type TaskPredicate = (task: ParsedObsidianTask) => boolean;

const PRIORITY_LEVELS: Record<PriorityName, number> = {
	highest: 5,
	high: 4,
	medium: 3,
	none: 2,
	low: 1,
	lowest: 0,
};

const PRIORITY_LABELS: Record<PriorityName, string> = {
	highest: "Highest priority",
	high: "High priority",
	medium: "Medium priority",
	none: "Normal priority",
	low: "Low priority",
	lowest: "Lowest priority",
};

const WEEKDAY_MAP: Record<string, number> = {
	sunday: 0,
	sun: 0,
	monday: 1,
	mon: 1,
	tuesday: 2,
	tue: 2,
	tues: 2,
	wednesday: 3,
	wed: 3,
	thursday: 4,
	thu: 4,
	thur: 4,
	thurs: 4,
	friday: 5,
	fri: 5,
	saturday: 6,
	sat: 6,
};

const STATUS_TYPE_NAMES: Record<string, ObsidianTaskStatusType> = {
	todo: "TODO",
	in_progress: "IN_PROGRESS",
	done: "DONE",
	cancelled: "CANCELLED",
	non_task: "NON_TASK",
};

function statusTypeFromChar(ch: string): ObsidianTaskStatusType {
	if (ch === " ") return "TODO";
	if (ch === "/") return "IN_PROGRESS";
	if (ch === "x" || ch === "X") return "DONE";
	if (ch === "-") return "CANCELLED";
	return "NON_TASK";
}

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

function formatYmd(date: Date): string {
	return (
		date.getFullYear() +
		"-" +
		pad2(date.getMonth() + 1) +
		"-" +
		pad2(date.getDate())
	);
}

function parseExactYmd(text: string): Date | null {
	const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (!match?.[1] || !match[2] || !match[3]) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const d = new Date(year, month - 1, day);
	if (
		d.getFullYear() !== year ||
		d.getMonth() !== month - 1 ||
		d.getDate() !== day
	) {
		return null;
	}
	return d;
}

function addDays(base: Date, days: number): Date {
	return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

function addMonths(base: Date, months: number): Date {
	const targetMonth = base.getMonth() + months;
	const firstOfTarget = new Date(base.getFullYear(), targetMonth, 1);
	const daysInTarget = new Date(
		firstOfTarget.getFullYear(),
		firstOfTarget.getMonth() + 1,
		0,
	).getDate();
	const clampedDay = Math.min(base.getDate(), daysInTarget);
	return new Date(
		firstOfTarget.getFullYear(),
		firstOfTarget.getMonth(),
		clampedDay,
	);
}

function startOfIsoWeek(base: Date): Date {
	const day = base.getDay();
	const diffToMonday = day === 0 ? -6 : 1 - day;
	return addDays(base, diffToMonday);
}

export function resolveDateRange(expr: string, now: Date): DateRange | null {
	const normalized = expr.trim().toLowerCase().replace(/\s+/g, " ");
	if (!normalized) return null;

	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

	if (normalized === "today") {
		const ymd = formatYmd(today);
		return { start: ymd, end: ymd };
	}
	if (normalized === "tomorrow") {
		const ymd = formatYmd(addDays(today, 1));
		return { start: ymd, end: ymd };
	}
	if (normalized === "yesterday") {
		const ymd = formatYmd(addDays(today, -1));
		return { start: ymd, end: ymd };
	}

	const exact = parseExactYmd(normalized);
	if (exact) {
		const ymd = formatYmd(exact);
		return { start: ymd, end: ymd };
	}

	const ymMatch = normalized.match(/^(\d{4})-(\d{2})$/);
	if (ymMatch?.[1] && ymMatch[2]) {
		const y = Number(ymMatch[1]);
		const m = Number(ymMatch[2]);
		if (m >= 1 && m <= 12) {
			const start = new Date(y, m - 1, 1);
			const end = new Date(y, m, 0);
			return { start: formatYmd(start), end: formatYmd(end) };
		}
		return null;
	}

	const yMatch = normalized.match(/^(\d{4})$/);
	if (yMatch?.[1]) {
		const y = Number(yMatch[1]);
		return { start: `${y}-01-01`, end: `${y}-12-31` };
	}

	if (normalized === "this week") {
		const start = startOfIsoWeek(today);
		return { start: formatYmd(start), end: formatYmd(addDays(start, 6)) };
	}
	if (normalized === "next week") {
		const start = addDays(startOfIsoWeek(today), 7);
		return { start: formatYmd(start), end: formatYmd(addDays(start, 6)) };
	}
	if (normalized === "last week") {
		const start = addDays(startOfIsoWeek(today), -7);
		return { start: formatYmd(start), end: formatYmd(addDays(start, 6)) };
	}

	if (normalized === "this month") {
		const start = new Date(today.getFullYear(), today.getMonth(), 1);
		const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
		return { start: formatYmd(start), end: formatYmd(end) };
	}
	if (normalized === "next month") {
		const start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
		const end = new Date(today.getFullYear(), today.getMonth() + 2, 0);
		return { start: formatYmd(start), end: formatYmd(end) };
	}
	if (normalized === "last month") {
		const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
		const end = new Date(today.getFullYear(), today.getMonth(), 0);
		return { start: formatYmd(start), end: formatYmd(end) };
	}

	const inMatch = normalized.match(/^in (\d+) (day|days|week|weeks|month|months)$/);
	if (inMatch?.[1] && inMatch[2]) {
		const count = Number(inMatch[1]);
		const unit = inMatch[2];
		let target: Date;
		if (unit.startsWith("day")) target = addDays(today, count);
		else if (unit.startsWith("week")) target = addDays(today, count * 7);
		else target = addMonths(today, count);
		const ymd = formatYmd(target);
		return { start: ymd, end: ymd };
	}

	const agoMatch = normalized.match(/^(\d+) (day|days|week|weeks|month|months) ago$/);
	if (agoMatch?.[1] && agoMatch[2]) {
		const count = Number(agoMatch[1]);
		const unit = agoMatch[2];
		let target: Date;
		if (unit.startsWith("day")) target = addDays(today, -count);
		else if (unit.startsWith("week")) target = addDays(today, -count * 7);
		else target = addMonths(today, -count);
		const ymd = formatYmd(target);
		return { start: ymd, end: ymd };
	}

	const weekdayMatch = normalized.match(/^(?:(this|next|last)\s+)?([a-z]+)$/);
	if (weekdayMatch?.[2] && weekdayMatch[2] in WEEKDAY_MAP) {
		const mod = weekdayMatch[1] ?? "";
		const targetDay = WEEKDAY_MAP[weekdayMatch[2]];
		if (targetDay === undefined) return null;
		const currentDay = today.getDay();
		let delta = targetDay - currentDay;
		if (mod === "next") {
			if (delta <= 0) delta += 7;
		} else if (mod === "last") {
			if (delta >= 0) delta -= 7;
		} else {
			if (delta < 0) delta += 7;
		}
		const ymd = formatYmd(addDays(today, delta));
		return { start: ymd, end: ymd };
	}

	return null;
}

function normalizeTagToken(raw: string): string {
	const cleaned = raw.trim().toLowerCase();
	return cleaned.startsWith("#") ? cleaned : "#" + cleaned;
}

function extractInlineTags(text: string): string[] {
	const tags: string[] = [];
	const regex = /(?:^|\s)(#[0-9/]*[A-Za-z_\u00C0-\uFFFF-][A-Za-z0-9_\u00C0-\uFFFF/-]*)/g;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(text)) !== null) {
		const tag = match[1];
		if (tag) tags.push(tag.toLowerCase());
	}
	return tags;
}

function parseDataviewFields(rawText: string): Record<string, string> {
	const fields: Record<string, string> = {};
	const patterns = [
		/\[([A-Za-z0-9_-]+)::\s*([^\]\n]+)\]/g,
		/\(([A-Za-z0-9_-]+)::\s*([^)\n]+)\)/g,
	];
	for (const pattern of patterns) {
		let match: RegExpExecArray | null;
		while ((match = pattern.exec(rawText)) !== null) {
			const key = match[1]?.trim().toLowerCase();
			const val = match[2]?.trim();
			if (key && val !== undefined) {
				fields[key] = val;
			}
		}
	}
	return fields;
}

function cleanTaskDescription(rawText: string): string {
	return rawText
		.replace(/\[[^\]]+::[^\]]*\]/g, " ")
		.replace(/\([^)]+::[^)]*\)/g, " ")
		.replace(/(?:^|\s)(?:➕|🛫|⏳|📅|📆|🗓\uFE0F?|✅|❌)\s*\d{4}-\d{2}-\d{2}\b/g, " ")
		.replace(/(?:^|\s)⏰\s*\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?\b/g, " ")
		.replace(/(?:^|\s)(?:🔺|⏫|🔼|🔽|⏬)(?=\s|$)/g, " ")
		.replace(/(?:^|\s)🆔\s*[A-Za-z0-9_-]+/g, " ")
		.replace(/(?:^|\s)⛔\s*[A-Za-z0-9_-]+(?:,\s*[A-Za-z0-9_-]+)*/g, " ")
		.replace(/(?:^|\s)🔁\s*every\b[^\n]*/gi, " ")
		.replace(/(?:^|\s)🏁\s+(?:delete|keep)\b/gi, " ")
		.replace(/(?:^|\s)\^[A-Za-z0-9-]+$/g, "")
		.replace(/(?:^|\s)#[0-9/]*[A-Za-z_\u00C0-\uFFFF-][A-Za-z0-9_\u00C0-\uFFFF/-]*/g, " ")
		.replace(/\s{2,}/g, " ")
		.trim();
}

function extractPriority(rawText: string, dvFields: Record<string, string>): PriorityName {
	if (rawText.includes("🔺")) return "highest";
	if (rawText.includes("⏫")) return "high";
	if (rawText.includes("🔼")) return "medium";
	if (rawText.includes("🔽")) return "low";
	if (rawText.includes("⏬")) return "lowest";
	const dvPrio = dvFields["priority"]?.toLowerCase();
	if (dvPrio === "highest" || dvPrio === "high" || dvPrio === "medium" || dvPrio === "low" || dvPrio === "lowest") {
		return dvPrio;
	}
	return "none";
}

function firstValidDate(candidates: Array<string | undefined>): string | null {
	for (const candidate of candidates) {
		if (!candidate) continue;
		const match = candidate.match(/\d{4}-\d{2}-\d{2}/);
		if (match?.[0]) return match[0];
	}
	return null;
}

export function extractTasksFromMarkdown(
	path: string,
	fileName: string,
	content: string,
	frontmatterTags: string[],
): ParsedObsidianTask[] {
	const lines = content.split(/\r?\n/);
	const tasks: ParsedObsidianTask[] = [];
	const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
	const normalizedFmTags = frontmatterTags.map((t) => normalizeTagToken(t));

	let inCode = false;
	let codeFenceChar = "";
	let currentHeading = "";

	for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
		const line = lines[lineIdx];
		if (line === undefined) continue;

		const fenceMatch = line.match(/^\s*(```+|~~~+)/);
		if (fenceMatch?.[1]) {
			const char = fenceMatch[1][0] ?? "";
			if (!inCode) {
				inCode = true;
				codeFenceChar = char;
			} else if (char === codeFenceChar) {
				inCode = false;
				codeFenceChar = "";
			}
			continue;
		}
		if (inCode) continue;

		const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*$/);
		if (headingMatch?.[1]) {
			currentHeading = headingMatch[1].trim();
			continue;
		}

		const taskMatch = line.match(/^\s*(?:[-*+]|\d+[.)])\s+\[(.)\]\s+(.+)$/);
		const statusChar = taskMatch?.[1];
		const rawCaptured = taskMatch?.[2];
		if (statusChar === undefined || !rawCaptured) continue;

		const rawText = rawCaptured.trim();
		const statusType = statusTypeFromChar(statusChar);
		const isDone = statusType === "DONE";
		const dvFields = parseDataviewFields(rawText);

		const dueDate = firstValidDate([
			rawText.match(/(?:📅|📆|🗓\uFE0F?)\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["due"],
		]);
		const scheduledDate = firstValidDate([
			rawText.match(/⏳\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["scheduled"],
		]);
		const startDate = firstValidDate([
			rawText.match(/🛫\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["start"],
		]);
		const createdDate = firstValidDate([
			rawText.match(/➕\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["created"],
		]);
		const doneDate = firstValidDate([
			rawText.match(/✅\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["completion"],
			dvFields["done"],
		]);
		const cancelledDate = firstValidDate([
			rawText.match(/❌\s*(\d{4}-\d{2}-\d{2})/)?.[1],
			dvFields["cancelled"],
		]);

		const happensCandidates = [dueDate, scheduledDate, startDate].filter(
			(d): d is string => d !== null,
		);
		happensCandidates.sort();
		const happensDate = happensCandidates[0] ?? null;

		const priority = extractPriority(rawText, dvFields);
		const isRecurring =
			/🔁/.test(rawText) || typeof dvFields["repeat"] === "string";

		const tagSet = new Set<string>([
			...normalizedFmTags,
			...extractInlineTags(rawText),
		]);

		const description = cleanTaskDescription(rawText) || rawText;

		tasks.push({
			id: "cb:" + path + ":" + lineIdx,
			path,
			fileName,
			folder,
			heading: currentHeading,
			line: lineIdx,
			rawText,
			description,
			statusChar,
			statusType,
			isDone,
			priority,
			priorityLevel: PRIORITY_LEVELS[priority],
			dueDate,
			scheduledDate,
			startDate,
			createdDate,
			doneDate,
			cancelledDate,
			happensDate,
			isRecurring,
			tags: Array.from(tagSet),
		});
	}

	return tasks;
}

function getDateValue(task: ParsedObsidianTask, field: DateField): string | null {
	switch (field) {
		case "due":
			return task.dueDate;
		case "scheduled":
			return task.scheduledDate;
		case "start":
			return task.startDate;
		case "created":
			return task.createdDate;
		case "done":
			return task.doneDate;
		case "cancelled":
			return task.cancelledDate;
		case "happens":
			return task.happensDate;
	}
}

function getTextValue(task: ParsedObsidianTask, field: TextField): string {
	switch (field) {
		case "description":
			return task.description;
		case "path":
			return task.path;
		case "filename":
			return task.fileName;
		case "folder":
			return task.folder;
		case "heading":
			return task.heading;
	}
}

function normalizeDateField(raw: string): DateField | null {
	const lower = raw.toLowerCase();
	if (lower === "due") return "due";
	if (lower === "scheduled") return "scheduled";
	if (lower === "start" || lower === "starts") return "start";
	if (lower === "created") return "created";
	if (lower === "done") return "done";
	if (lower === "cancelled") return "cancelled";
	if (lower === "happens") return "happens";
	return null;
}

function parseRegexLiteral(raw: string): RegExp | null {
	const trimmed = raw.trim();
	const match = trimmed.match(/^\/(.+)\/([a-z]*)$/i);
	if (!match?.[1]) return null;
	try {
		return new RegExp(match[1], match[2] ?? "");
	} catch {
		return null;
	}
}

function stripOuterQuotes(raw: string): string {
	const trimmed = raw.trim();
	if (
		(trimmed.startsWith('"') && trimmed.endsWith('"')) ||
		(trimmed.startsWith("'") && trimmed.endsWith("'"))
	) {
		return trimmed.slice(1, -1);
	}
	return trimmed;
}

function splitTopLevelBoolean(
	expr: string,
	operator: "AND" | "OR" | "XOR",
): string[] | null {
	const parts: string[] = [];
	let depth = 0;
	let inSingle = false;
	let inDouble = false;
	let inRegex = false;
	let lastStart = 0;

	for (let i = 0; i < expr.length; i++) {
		const ch = expr[i];
		const prev = i > 0 ? expr[i - 1] : "";
		if (ch === "'" && !inDouble && !inRegex && prev !== "\\") {
			inSingle = !inSingle;
			continue;
		}
		if (ch === '"' && !inSingle && !inRegex && prev !== "\\") {
			inDouble = !inDouble;
			continue;
		}
		if (ch === "/" && !inSingle && !inDouble && prev !== "\\") {
			inRegex = !inRegex;
			continue;
		}
		if (inSingle || inDouble || inRegex) continue;

		if (ch === "(") depth++;
		else if (ch === ")" && depth > 0) depth--;

		if (depth === 0) {
			const token = " " + operator + " ";
			if (expr.slice(i, i + token.length).toUpperCase() === token) {
				parts.push(expr.slice(lastStart, i).trim());
				lastStart = i + token.length;
				i += token.length - 1;
			}
		}
	}

	if (parts.length === 0) return null;
	parts.push(expr.slice(lastStart).trim());
	return parts;
}

function unwrapParens(expr: string): string {
	let s = expr.trim();
	while (s.startsWith("(") && s.endsWith(")")) {
		let depth = 0;
		let wrapsWhole = true;
		for (let i = 0; i < s.length; i++) {
			const ch = s[i];
			if (ch === "(") depth++;
			else if (ch === ")") depth--;
			if (depth === 0 && i < s.length - 1) {
				wrapsWhole = false;
				break;
			}
		}
		if (!wrapsWhole || depth !== 0) break;
		s = s.slice(1, -1).trim();
	}
	return s;
}

function compileSingleFilter(
	rawLine: string,
	now: Date,
): { predicate: TaskPredicate; description: string } | { error: string } {
	const line = rawLine.trim();
	const lower = line.toLowerCase().replace(/\s+/g, " ");

	if (lower === "not done") {
		return {
			predicate: (t) => !t.isDone,
			description: "not done",
		};
	}
	if (lower === "done") {
		return {
			predicate: (t) => t.isDone,
			description: "done",
		};
	}

	if (lower === "is recurring") {
		return {
			predicate: (t) => t.isRecurring,
			description: "is recurring",
		};
	}
	if (lower === "is not recurring") {
		return {
			predicate: (t) => !t.isRecurring,
			description: "is not recurring",
		};
	}

	if (lower === "no tags") {
		return {
			predicate: (t) => t.tags.length === 0,
			description: "no tags",
		};
	}
	if (lower === "has tags") {
		return {
			predicate: (t) => t.tags.length > 0,
			description: "has tags",
		};
	}

	const statusTypeMatch = line.match(
		/^status\.type\s+is\s+(not\s+)?(todo|in_progress|done|cancelled|non_task)$/i,
	);
	if (statusTypeMatch?.[2]) {
		const negate = Boolean(statusTypeMatch[1]);
		const targetType = STATUS_TYPE_NAMES[statusTypeMatch[2].toLowerCase()];
		if (targetType) {
			return {
				predicate: (t) =>
					negate ? t.statusType !== targetType : t.statusType === targetType,
				description: `status.type is ${negate ? "not " : ""}${targetType}`,
			};
		}
	}

	const priorityMatch = line.match(
		/^priority\s+is\s+(?:(not|above|below)\s+)?(highest|high|medium|none|normal|low|lowest)$/i,
	);
	if (priorityMatch?.[2]) {
		const op = (priorityMatch[1] ?? "is").toLowerCase();
		const rawName = priorityMatch[2].toLowerCase();
		const prioName: PriorityName = rawName === "normal" ? "none" : (rawName as PriorityName);
		const targetLevel = PRIORITY_LEVELS[prioName];
		return {
			predicate: (t) => {
				if (op === "not") return t.priorityLevel !== targetLevel;
				if (op === "above") return t.priorityLevel > targetLevel;
				if (op === "below") return t.priorityLevel < targetLevel;
				return t.priorityLevel === targetLevel;
			},
			description: line,
		};
	}

	// No/has date filters
	const noHasDateMatch = line.match(
		/^(no|has)\s+(due|scheduled|starts?|created|done|cancelled|happens)\s+date$/i,
	);
	if (noHasDateMatch?.[1] && noHasDateMatch[2]) {
		const isHas = noHasDateMatch[1].toLowerCase() === "has";
		const field = normalizeDateField(noHasDateMatch[2]);
		if (field) {
			return {
				predicate: (t) => {
					const val = getDateValue(t, field);
					return isHas ? val !== null : val === null;
				},
				description: `${isHas ? "has" : "no"} ${field} date`,
			};
		}
	}

	// Between / in date range: `<field> (in|between) <d1> (and|to) <d2>`
	const betweenMatch = line.match(
		/^(due|scheduled|starts?|created|done|cancelled|happens)\s+(?:in|between)\s+(.+?)\s+(?:and|to)\s+(.+)$/i,
	);
	if (betweenMatch?.[1] && betweenMatch[2] && betweenMatch[3]) {
		const field = normalizeDateField(betweenMatch[1]);
		const r1 = resolveDateRange(betweenMatch[2], now);
		const r2 = resolveDateRange(betweenMatch[3], now);
		if (!field || !r1 || !r2) {
			return { error: `Invalid date range in filter: "${line}"` };
		}
		const start = r1.start <= r2.start ? r1.start : r2.start;
		const end = r1.end >= r2.end ? r1.end : r2.end;
		return {
			predicate: (t) => {
				const d = getDateValue(t, field);
				return d !== null && d >= start && d <= end;
			},
			description: `${field} between ${start} and ${end}`,
		};
	}

	// Standard date filter: `<field> [on|before|after|on or before|on or after|in] <date>`
	const dateMatch = line.match(
		/^(due|scheduled|starts?|created|done|cancelled|happens)\s+(?:(on or before|on or after|before|after|on|in)\s+)?(.+)$/i,
	);
	if (dateMatch?.[1] && dateMatch[3]) {
		const field = normalizeDateField(dateMatch[1]);
		const op = (dateMatch[2] ?? "on").toLowerCase().replace(/\s+/g, " ");
		const range = resolveDateRange(dateMatch[3], now);
		if (!field || !range) {
			return { error: `Do not understand date in filter: "${line}"` };
		}
		return {
			predicate: (t) => {
				const d = getDateValue(t, field);
				if (d === null) return false;
				if (op === "before") return d < range.start;
				if (op === "on or before") return d <= range.end;
				if (op === "after") return d > range.end;
				if (op === "on or after") return d >= range.start;
				return d >= range.start && d <= range.end;
			},
			description: `${field} ${op} ${range.start}${range.end !== range.start ? `..${range.end}` : ""}`,
		};
	}

	// Tag regex filter
	const tagRegexMatch = line.match(
		/^tags?\s+(?:includes?\s+)?regex\s+(matches|does not match)\s+(.+)$/i,
	);
	if (tagRegexMatch?.[1] && tagRegexMatch[2]) {
		const negate = tagRegexMatch[1].toLowerCase() === "does not match";
		const rx = parseRegexLiteral(tagRegexMatch[2]);
		if (!rx) return { error: `Invalid regex in filter: "${line}"` };
		return {
			predicate: (t) => {
				const matched = t.tags.some((tag) => rx.test(tag));
				return negate ? !matched : matched;
			},
			description: line,
		};
	}

	// Tag include/exclude filter
	const tagMatch = line.match(
		/^tags?\s+(includes?|does not include|do not include)\s+(.+)$/i,
	);
	if (tagMatch?.[1] && tagMatch[2]) {
		const negate = tagMatch[1].toLowerCase().includes("not");
		const needle = normalizeTagToken(stripOuterQuotes(tagMatch[2]));
		return {
			predicate: (t) => {
				const has = t.tags.some(
					(tag) => tag === needle || tag.startsWith(needle + "/"),
				);
				return negate ? !has : has;
			},
			description: line,
		};
	}

	// Text/location regex filter
	const textRegexMatch = line.match(
		/^(description|path|filename|folder|heading)\s+regex\s+(matches|does not match)\s+(.+)$/i,
	);
	if (textRegexMatch?.[1] && textRegexMatch[2] && textRegexMatch[3]) {
		const field = textRegexMatch[1].toLowerCase() as TextField;
		const negate = textRegexMatch[2].toLowerCase() === "does not match";
		const rx = parseRegexLiteral(textRegexMatch[3]);
		if (!rx) return { error: `Invalid regex in filter: "${line}"` };
		return {
			predicate: (t) => {
				const matched = rx.test(getTextValue(t, field));
				return negate ? !matched : matched;
			},
			description: line,
		};
	}

	// Text/location includes/does not include
	const textMatch = line.match(
		/^(description|path|filename|folder|heading)\s+(includes|does not include)\s+(.+)$/i,
	);
	if (textMatch?.[1] && textMatch[2] && textMatch[3]) {
		const field = textMatch[1].toLowerCase() as TextField;
		const negate = textMatch[2].toLowerCase().includes("not");
		const needle = stripOuterQuotes(textMatch[3]).toLowerCase();
		return {
			predicate: (t) => {
				const matched = getTextValue(t, field).toLowerCase().includes(needle);
				return negate ? !matched : matched;
			},
			description: line,
		};
	}

	return { error: `Do not understand query line: "${line}"` };
}

function compileFilterExpression(
	rawExpr: string,
	now: Date,
): { predicate: TaskPredicate; description: string } | { error: string } {
	const expr = unwrapParens(rawExpr);
	if (!expr) return { error: "Empty filter expression" };

	const orParts = splitTopLevelBoolean(expr, "OR");
	if (orParts) {
		const compiled: TaskPredicate[] = [];
		const descs: string[] = [];
		for (const part of orParts) {
			const res = compileFilterExpression(part, now);
			if ("error" in res) return res;
			compiled.push(res.predicate);
			descs.push(res.description);
		}
		return {
			predicate: (t) => compiled.some((fn) => fn(t)),
			description: `(${descs.join(" OR ")})`,
		};
	}

	const xorParts = splitTopLevelBoolean(expr, "XOR");
	if (xorParts) {
		const compiled: TaskPredicate[] = [];
		const descs: string[] = [];
		for (const part of xorParts) {
			const res = compileFilterExpression(part, now);
			if ("error" in res) return res;
			compiled.push(res.predicate);
			descs.push(res.description);
		}
		return {
			predicate: (t) => compiled.filter((fn) => fn(t)).length === 1,
			description: `(${descs.join(" XOR ")})`,
		};
	}

	const andParts = splitTopLevelBoolean(expr, "AND");
	if (andParts) {
		const compiled: TaskPredicate[] = [];
		const descs: string[] = [];
		for (const part of andParts) {
			const res = compileFilterExpression(part, now);
			if ("error" in res) return res;
			compiled.push(res.predicate);
			descs.push(res.description);
		}
		return {
			predicate: (t) => compiled.every((fn) => fn(t)),
			description: `(${descs.join(" AND ")})`,
		};
	}

	if (
		/^NOT\s+/i.test(expr) &&
		expr.toLowerCase().replace(/\s+/g, " ") !== "not done"
	) {
		const inner = expr.slice(3).trim();
		const res = compileFilterExpression(inner, now);
		if ("error" in res) return res;
		return {
			predicate: (t) => !res.predicate(t),
			description: `NOT (${res.description})`,
		};
	}

	return compileSingleFilter(expr, now);
}

function compareNullableDate(a: string | null, b: string | null): number {
	if (a === b) return 0;
	if (a === null) return 1;
	if (b === null) return -1;
	return a.localeCompare(b);
}

function compareByField(
	a: ParsedObsidianTask,
	b: ParsedObsidianTask,
	field: string,
	todayYmd: string,
): number {
	switch (field) {
		case "due":
			return compareNullableDate(a.dueDate, b.dueDate);
		case "scheduled":
			return compareNullableDate(a.scheduledDate, b.scheduledDate);
		case "start":
		case "starts":
			return compareNullableDate(a.startDate, b.startDate);
		case "created":
			return compareNullableDate(a.createdDate, b.createdDate);
		case "done":
			return compareNullableDate(a.doneDate, b.doneDate);
		case "cancelled":
			return compareNullableDate(a.cancelledDate, b.cancelledDate);
		case "happens":
			return compareNullableDate(a.happensDate, b.happensDate);
		case "priority":
			return b.priorityLevel - a.priorityLevel;
		case "urgency": {
			const score = (t: ParsedObsidianTask): number => {
				let s = t.priorityLevel * 2;
				if (t.dueDate !== null) {
					if (t.dueDate < todayYmd) s += 12;
					else if (t.dueDate === todayYmd) s += 9;
					else s += 4;
				}
				if (t.scheduledDate !== null && t.scheduledDate <= todayYmd) s += 5;
				if (t.startDate !== null && t.startDate <= todayYmd) s += 3;
				return s;
			};
			return score(b) - score(a);
		}
		case "description":
			return a.description.localeCompare(b.description);
		case "filename":
			return a.fileName.localeCompare(b.fileName);
		case "path":
			return a.path.localeCompare(b.path);
		case "folder":
			return a.folder.localeCompare(b.folder);
		case "heading":
			return a.heading.localeCompare(b.heading);
		case "status":
			return a.statusChar.localeCompare(b.statusChar);
		case "status.type":
			return a.statusType.localeCompare(b.statusType);
		case "tag":
		case "tags":
			return (a.tags[0] ?? "").localeCompare(b.tags[0] ?? "");
		default:
			return 0;
	}
}

function getGroupLabel(task: ParsedObsidianTask, field: string): string {
	switch (field) {
		case "filename":
		case "backlink":
			return task.fileName;
		case "path":
			return task.path;
		case "folder":
			return task.folder || "(Root)";
		case "heading":
			return task.heading || "(No heading)";
		case "priority":
			return PRIORITY_LABELS[task.priority];
		case "status":
			return `[${task.statusChar}]`;
		case "status.type":
			return task.statusType;
		case "due":
			return task.dueDate ?? "No due date";
		case "scheduled":
			return task.scheduledDate ?? "No scheduled date";
		case "start":
		case "starts":
			return task.startDate ?? "No start date";
		case "created":
			return task.createdDate ?? "No created date";
		case "done":
			return task.doneDate ?? "No done date";
		case "happens":
			return task.happensDate ?? "No happens date";
		case "tag":
		case "tags":
			return task.tags[0] ?? "No tags";
		default:
			return "";
	}
}

function preprocessQueryLines(querySource: string): string[] {
	let rawLines = querySource.split(/\r?\n/);

	// Strip optional ```tasks ... ``` outer fences
	const firstNonEmpty = rawLines.findIndex((l) => l.trim().length > 0);
	if (firstNonEmpty !== -1 && /^\s*```tasks\s*$/i.test(rawLines[firstNonEmpty] ?? "")) {
		rawLines = rawLines.slice(firstNonEmpty + 1);
		for (let i = rawLines.length - 1; i >= 0; i--) {
			const trimmed = rawLines[i]?.trim() ?? "";
			if (trimmed.length === 0) continue;
			if (trimmed === "```") {
				rawLines = rawLines.slice(0, i);
			}
			break;
		}
	}

	const joined: string[] = [];
	let current = "";

	for (const rawLine of rawLines) {
		const trimmed = rawLine.trim();
		if (!trimmed || trimmed.startsWith("#")) {
			if (current) {
				joined.push(current.trim());
				current = "";
			}
			continue;
		}

		if (trimmed.endsWith("\\")) {
			current += (current ? " " : "") + trimmed.slice(0, -1).trim();
		} else {
			current += (current ? " " : "") + trimmed;
			joined.push(current.trim());
			current = "";
		}
	}
	if (current) {
		joined.push(current.trim());
	}

	return joined;
}

const VALID_SORT_FIELDS = new Set([
	"due",
	"scheduled",
	"start",
	"starts",
	"created",
	"done",
	"cancelled",
	"happens",
	"priority",
	"urgency",
	"description",
	"filename",
	"path",
	"folder",
	"heading",
	"status",
	"status.type",
	"tag",
	"tags",
]);

const VALID_GROUP_FIELDS = new Set([
	"filename",
	"backlink",
	"path",
	"folder",
	"heading",
	"priority",
	"status",
	"status.type",
	"due",
	"scheduled",
	"start",
	"starts",
	"created",
	"done",
	"happens",
	"tag",
	"tags",
]);

export function executeTasksQuery(
	tasks: ParsedObsidianTask[],
	querySource: string,
	now: Date = new Date(),
): { items: PomoTaskItem[]; explanation: string } {
	const instructions = preprocessQueryLines(querySource);
	const filters: TaskPredicate[] = [];
	const filterDescs: string[] = [];
	const sorts: SortSpec[] = [];
	const groups: GroupSpec[] = [];
	const errors: string[] = [];

	let limit: number | null = null;
	let groupLimit: number | null = null;
	let explain = false;

	for (const line of instructions) {
		const lower = line.toLowerCase().replace(/\s+/g, " ");

		if (lower === "explain") {
			explain = true;
			continue;
		}

		if (
			lower === "short mode" ||
			lower === "full mode" ||
			lower === "ignore global query" ||
			/^(hide|show)\s+/i.test(line)
		) {
			continue;
		}

		const limitGroupMatch = line.match(
			/^limit\s+groups?\s+(?:to\s+)?(\d+)(?:\s+tasks?)?$/i,
		);
		if (limitGroupMatch?.[1]) {
			groupLimit = Number(limitGroupMatch[1]);
			continue;
		}

		const limitMatch = line.match(/^limit\s+(?:to\s+)?(\d+)(?:\s+tasks?)?$/i);
		if (limitMatch?.[1]) {
			limit = Number(limitMatch[1]);
			continue;
		}

		const sortMatch = line.match(/^sort\s+by\s+([a-z.]+)(?:\s+(reverse))?$/i);
		if (sortMatch?.[1]) {
			const field = sortMatch[1].toLowerCase();
			if (!VALID_SORT_FIELDS.has(field)) {
				errors.push(`Unsupported sort field: "${sortMatch[1]}"`);
			} else {
				sorts.push({ field, reverse: Boolean(sortMatch[2]) });
			}
			continue;
		}

		const groupMatch = line.match(/^group\s+by\s+([a-z.]+)(?:\s+(reverse))?$/i);
		if (groupMatch?.[1]) {
			const field = groupMatch[1].toLowerCase();
			if (!VALID_GROUP_FIELDS.has(field)) {
				errors.push(`Unsupported group field: "${groupMatch[1]}"`);
			} else {
				groups.push({ field, reverse: Boolean(groupMatch[2]) });
			}
			continue;
		}

		const compiled = compileFilterExpression(line, now);
		if ("error" in compiled) {
			errors.push(compiled.error);
		} else {
			filters.push(compiled.predicate);
			filterDescs.push(compiled.description);
		}
	}

	const todayYmd = formatYmd(now);
	const matched =
		filters.length === 0
			? [...tasks]
			: tasks.filter((t) => filters.every((fn) => fn(t)));

	const sortTasks = (list: ParsedObsidianTask[]): ParsedObsidianTask[] => {
		const copy = [...list];
		const activeSorts: SortSpec[] =
			sorts.length > 0
				? sorts
				: [
						{ field: "urgency", reverse: false },
						{ field: "description", reverse: false },
					];
		copy.sort((a, b) => {
			for (const s of activeSorts) {
				const cmp = compareByField(a, b, s.field, todayYmd);
				if (cmp !== 0) return s.reverse ? -cmp : cmp;
			}
			return a.path.localeCompare(b.path) || a.line - b.line;
		});
		return copy;
	};

	const groupedEntries: Array<{ task: ParsedObsidianTask; group?: string }> = [];

	if (groups.length > 0) {
		const groupMap = new Map<string, ParsedObsidianTask[]>();
		for (const task of matched) {
			const groupKey = groups.map((g) => getGroupLabel(task, g.field)).join(" / ");
			const bucket = groupMap.get(groupKey);
			if (bucket) {
				bucket.push(task);
			} else {
				groupMap.set(groupKey, [task]);
			}
		}

		const keys = Array.from(groupMap.keys());
		const reverseFirstGroup = groups[0]?.reverse === true;
		keys.sort((a, b) =>
			reverseFirstGroup ? b.localeCompare(a) : a.localeCompare(b),
		);

		for (const key of keys) {
			const bucket = groupMap.get(key) ?? [];
			let sortedBucket = sortTasks(bucket);
			if (groupLimit !== null) {
				sortedBucket = sortedBucket.slice(0, groupLimit);
			}
			for (const task of sortedBucket) {
				groupedEntries.push({ task, group: key });
			}
		}
	} else {
		for (const task of sortTasks(matched)) {
			groupedEntries.push({ task });
		}
	}

	const limitedEntries =
		limit !== null ? groupedEntries.slice(0, limit) : groupedEntries;

	const items: PomoTaskItem[] = limitedEntries.map(({ task, group }) => ({
		id: task.id,
		kind: "checkbox",
		path: task.path,
		fileName: task.fileName,
		line: task.line,
		text: task.rawText,
		displayLabel: task.description + " (" + task.fileName + ")",
		completed: task.isDone,
		group,
	}));

	let explanation = "";
	if (errors.length > 0) {
		explanation = "Query error:\n" + errors.join("\n");
	} else if (explain) {
		const parts: string[] = [];
		parts.push(
			filterDescs.length > 0
				? "Filters: " + filterDescs.join(" AND ")
				: "Filters: none (all tasks)",
		);
		if (groups.length > 0) {
			parts.push(
				"Group by: " +
					groups
						.map((g) => g.field + (g.reverse ? " reverse" : ""))
						.join(", "),
			);
		}
		if (sorts.length > 0) {
			parts.push(
				"Sort by: " +
					sorts
						.map((s) => s.field + (s.reverse ? " reverse" : ""))
						.join(", "),
			);
		}
		if (groupLimit !== null) {
			parts.push(`Limit per group: ${groupLimit}`);
		}
		if (limit !== null) {
			parts.push(`Limit: ${limit}`);
		}
		parts.push(`Matched: ${items.length} of ${matched.length} tasks`);
		explanation = parts.join("\n");
	}

	return { items, explanation };
}
