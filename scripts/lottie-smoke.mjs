// Run with node scripts/lottie-smoke.mjs from the repo root.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

// Use the application's browser build so package resolution matches production.
const { output } = await build({
	root: resolve("client"),
	build: {
		write: false,
		rolldownOptions: {
			input: resolve("scripts/lottie-smoke.jsx"),
			output: { format: "iife" },
		},
	},
});
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.addScriptTag({
		content: output.find((item) => item.isEntry).code,
	});
	const results = await Promise.allSettled(
		["LoadingCamel", "SuccessAnimation"].map(async (name, index) => {
			const selector = `body > div:nth-of-type(${index + 1}) svg`;
			const svg = page.locator(selector);
			await svg.waitFor({ timeout: 5000 });
			const initial = await svg.innerHTML();
			await page.waitForFunction(
				([selector, initial]) => {
					const current = document.querySelector(selector);
					return current && current.innerHTML !== initial;
				},
				[selector, initial],
				{ timeout: 5000 },
			);
			console.log(name, "animated");
		}),
	);
	assert.deepEqual(errors, []);
	for (const result of results) {
		if (result.status === "rejected") throw result.reason;
	}
	// The camel loops every 4s. The 3s tick should stay on its final frame.
	const frames = () =>
		page
			.locator("svg")
			.evaluateAll((nodes) => nodes.map((node) => node.innerHTML));
	await page.waitForTimeout(4100);
	const [camel, tick] = await frames();
	await page.waitForTimeout(600);
	const [nextCamel, nextTick] = await frames();
	assert.ok(
		camel && nextCamel && camel !== nextCamel,
		"LoadingCamel should loop",
	);
	assert.ok(tick && tick === nextTick, "SuccessAnimation should stop");
} finally {
	await browser.close();
}
