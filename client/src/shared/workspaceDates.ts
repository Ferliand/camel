/** Workspace-local calendar dates ("YYYY-MM-DD"), shared by My Work and the Board. */

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function validDateOnly(value: string): string | null {
	const match = DATE_ONLY_PATTERN.exec(value);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const candidate = new Date(Date.UTC(year, month - 1, day));
	if (
		candidate.getUTCFullYear() !== year ||
		candidate.getUTCMonth() !== month - 1 ||
		candidate.getUTCDate() !== day
	) {
		return null;
	}
	return value;
}

function timezoneOrUtc(timezone: string | null | undefined): string {
	return timezone?.trim() || "UTC";
}

export function localDateInTimezone(
	date: Date,
	timezone: string | null | undefined,
): string | null {
	if (Number.isNaN(date.getTime())) return null;
	try {
		const parts = new Intl.DateTimeFormat("en-CA", {
			timeZone: timezoneOrUtc(timezone),
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
		}).formatToParts(date);
		const values = Object.fromEntries(
			parts
				.filter((part) => part.type !== "literal")
				.map((part) => [part.type, part.value]),
		);
		const dateOnly = `${values.year}-${values.month}-${values.day}`;
		return validDateOnly(dateOnly);
	} catch {
		// A malformed server timezone must not make a list unusable. UTC is a
		// deterministic fallback, unlike the browser's machine-local timezone.
		return localDateInTimezone(date, "UTC");
	}
}

function pad(value: number): string {
	return String(value).padStart(2, "0");
}

/** Sunday on or after a `YYYY-MM-DD` date, computed in UTC so no local offset leaks in. */
export function sundayOnOrAfter(dateOnly: string): string {
	const [year, month, day] = dateOnly.split("-").map(Number);
	const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
	const end = new Date(Date.UTC(year, month - 1, day + ((7 - dow) % 7)));
	return `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
}
