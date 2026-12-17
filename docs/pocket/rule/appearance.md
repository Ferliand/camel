# Camel appearance

Keep [Pastel Light](creative-brief.md) as the CSS default. Apply the [Apple Light reference](DESIGN-apple.md) to workspace controls. Pastel is light only. Show mode controls only for Apple. Preserve the Apple preference while Pastel is selected. System follows the OS only for Apple. Migrate the raw legacy dark ID to Apple Dark.

| CSS role | Pastel Light | Apple Light | Apple Dark |
|---|---|---|---|
| --ui-canvas | peach to lavender | #f5f5f7 | #000000 |
| --ui-surface | white | white | #1c1c1e |
| --ui-elevated | white | white | #2c2c2e |
| --ui-content | ink | #1d1d1f | #f5f5f7 |
| --ui-muted | neutral-600 | #626265 | #bcbcc2 |
| --ui-line | neutral-200 | #d2d2d7 | #38383a |
| --ui-action / --ui-on-action | ink / white | #0071e3 / white | #0a84ff / #000000 |
| --ui-link / --ui-focus | primary-600 | #0066cc | #70baff |
| Status tint / text | semantic 100 / 900 | semantic 100 / 900 | 26% / 87% lightness |
| Category tint / text | cat 200 / 700 | cat 200 / 700 | 32% / 88% lightness |


Preserve category hues for success, warning, error, info and board categories. Keep labels alongside color. Check normal text at 4.5:1 and controls and focus at 3:1 against adjacent surfaces. Check charts, menus and portal overlays on desktop and mobile.

Pastel retains Plus Jakarta Sans, tinted shadows, violet focus and rounded cards. Apple uses SF Pro where available with system fallback, 17px reading text, 14px dense controls, 12px metadata, 600 headings, a 4px spacing grid, 8px cards, fields and labeled action buttons, pill tags, thin line icons and flat surfaces separated by hairlines. Use a 2px focus outline. Preserve the sidebar, tables, board columns, keyboard behavior and responsive navigation. Keep product photography and promotional layouts out of workspace views.
