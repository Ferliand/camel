---
version: "alpha"
name: "Spatial UI (VisionOS)"
description: "VisionOS-style spatial interface. Ideal for landing pages, saas. AI-ready template."
colors:
  primary: "#FFFFFF"
typography:
  h1:
    fontFamily: System UI stack
    fontSize: 2.25rem
    fontWeight: 700
  body-md:
    fontFamily: System UI stack
    fontSize: 1rem
    fontWeight: 400
  label-caps:
    fontFamily: System UI stack
    fontSize: 0.75rem
    fontWeight: 500
rounded:
  sm: 24px
  md: 48px
  lg: 72px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    rounded: "{rounded.sm}"
    padding: 12px
---

## Overview

VisionOS-style spatial interface. Ideal for landing pages, saas. AI-ready template. When Apple dropped Vision Pro in early 2024, spatial UI stopped being a concept deck and became a shipping platform. Overnight, designers had to reckon with a new canvas — one where windows float, backgrounds don't exist, and depth is literal, not metaphorical.

visionOS broke from iOS in ways that matter. Gone is the opaque surface. In its place: glass. A dynamic, light-responsive material that refracts the user's actual environment. Elements don't sit on a screen — they hover in a room. The design guidelines read less like a style guide and more like a physics lesson. Z-axis spacing, eye-tracking hit targets, ergonomic gaze angles. It's a different discipline.

For 2D designers, the shift is uncomfortable and exciting in equal measure. Your Figma muscle memory still applies — hierarchy, typography, contrast — but the mental model is architectural now. You're placing objects in space, not pixels on a plane. The glass material system forces restraint: if everything is translucent, nothing can scream. Subtlety becomes structural.

- **Density:** 5/10 — Balanced
- **Variance:** 4/10 — Moderate
- **Motion:** 8/10 — Cinematic

- **Style:** Spatial, Translucent, Immersive, Futuristic
- **Keywords:** Glass, depth, immersion, spatial, translucent, gaze, gesture, apple, vision-pro
- **Era:** 2024 Spatial Era
- **Light/Dark:** ✓ Full / ✓ Full

## Colors

| Token | Value | Usage |
|-------|-------|-------|
| **glass-bg** | `rgba(255,255,255,0.2)` | Primary frosted glass surface |
| **glass-border** | `rgba(255,255,255,0.3)` | Glass element borders |
| **surface-primary** | `#FFFFFF` | Button fills, active states |
| **surface-elevated** | `rgba(255,255,255,0.85)` | Elevated panels, dropdowns |
| **text-primary** | `rgba(0,0,0,0.85)` | Main text |
| **text-secondary** | `rgba(0,0,0,0.6)` | Labels, captions |
| **text-tertiary** | `rgba(0,0,0,0.4)` | Placeholders |
| **accent-primary** | `#007AFF` | Interactive elements, links |
| **accent-hover** | `#005EC4` | Hover states |
| **border-subtle** | `rgba(0,0,0,0.08)` | Subtle dividers |
| **shadow-depth** | `rgba(0,0,0,0.1)` | Depth shadows |
| **success** | `#34C759` | Positive states |
| **warning** | `#FF9500` | Caution states |
| **error** | `#FF3B30` | Error states |

## Typography

| Role | Font | Size | Weight | Usage |
|------|------|------|--------|-------|
| **Display** | System UI | `clamp(2.5rem, 5vw, 4rem)` | 700 | Hero headlines |
| **H1** | System UI | `2.25rem` | 700 | Section headings |
| **H2** | System UI | `1.5rem` | 600 | Subsection headings |
| **Body** | System UI | `1rem` | 400 | Main content, line-height 1.6 |
| **Label** | System UI | `0.875rem` | 500 | UI labels, nav items |
| **Caption** | System UI | `0.75rem` | 500 | Small labels, timestamps |
| **Mono** | JetBrains Mono | `0.875rem` | 400 | Code, technical values |

**Tracking adjustments:**
- Display/H1: `-0.02em` (tight)
- Labels/Captions: `0.02em` (slightly open)

## Spacing

Base unit: `8px` (0.5rem)

| Token | Value |
|-------|-------|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |
| `--space-10` | 40px |
| `--space-12` | 48px |
| `--space-16` | 64px |
| `--space-20` | 80px |

## Layout

- **Grid:** CSS Grid primary. Max-width: `1280px` centered, `1.5rem` side padding
- **Section gaps:** `clamp(4rem, 8vw, 8rem)`
- **Sidebar width (expanded):** `224px` (w-56)
- **Sidebar width (collapsed):** `56px` (w-14)
- **z-index contract:** base (0) / sticky (100) / overlay (200) / modal (300) / toast (500)

## Glass Material System

```css
/* Core glass effect */
--glass-bg: rgba(255,255,255,0.2);
--glass-blur: 40px;
--glass-saturate: 180%;
--window-radius: 24px;
--depth-shadow: 0 8px 32px rgba(0,0,0,0.1);

/* Glass element */
.glass {
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid rgba(255,255,255,0.3);
  border-radius: var(--window-radius);
  box-shadow: var(--depth-shadow);
}
```

## Elevation & Depth

- **Physics:** Spring — stiffness 120, damping 20
- **Entry animations:** Fade + translate-Y (16px → 0) over 540ms ease-out
- **Stagger cascade:** 120ms between items
- **Hover states:** `scale(1.03)` + shadow lift over 200ms
- **Page transitions:** Fade + slide (300ms)
- **Performance:** Only transform and opacity animated

## Shapes

| Token | Value |
|-------|-------|
| `--radius-sm` | 24px |
| `--radius-md` | 48px |
| `--radius-lg` | 72px |
| `--radius-full` | 9999px |

## Components

### Primary Button
```css
.btn-primary {
  background: var(--surface-primary);
  border-radius: 24px;
  padding: 12px 24px;
  font-weight: 600;
  transition: all 200ms ease;
}
.btn-primary:hover {
  background: #E8E8E8;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}
.btn-primary:active {
  transform: translateY(0);
}
```

### Secondary / Ghost Button
```css
.btn-ghost {
  background: transparent;
  border: 1.5px solid rgba(0,0,0,0.15);
  border-radius: 24px;
  padding: 12px 24px;
  font-weight: 500;
}
.btn-ghost:hover {
  background: rgba(0,0,0,0.05);
}
```

### Card
```css
.card {
  background: var(--glass-bg);
  backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255,255,255,0.3);
  border-radius: 24px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.06);
}
```

### Input
```css
.input {
  background: rgba(255,255,255,0.5);
  border: 1px solid rgba(0,0,0,0.1);
  border-radius: 16px;
  padding: 12px 16px;
}
.input:focus {
  outline: none;
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(0,122,255,0.15);
}
```

### Navigation (Sidebar)
```css
.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 12px;
  font-weight: 500;
  color: rgba(0,0,0,0.6);
  transition: all 150ms ease;
}
.nav-item:hover {
  background: rgba(0,0,0,0.05);
  color: rgba(0,0,0,0.85);
}
.nav-item.active {
  background: rgba(0,122,255,0.1);
  color: var(--accent-primary);
}
```

## Do's and Don'ts

### Do
- ✓ Glass effect visible
- ✓ Depth layers clear
- ✓ Hover states defined
- ✓ Colors vibrant on active
- ✓ Floating feel achieved
- ✓ Contrast maintained
- ✓ Use Lucide/Heroicons for icons
- ✓ Use `min-h-[100dvh]` instead of `h-screen`

### Don't
- ✗ No emojis in UI
- ✗ No pure black (#000000) — use `rgba(0,0,0,0.85)` or `#1C1C1E`
- ✗ No oversaturated accents (cap: 80% saturation)
- ✗ No 3-column equal layouts — use zig-zag or asymmetric
- ✗ No broken external images — use picsum.photos or inline SVG
- ✗ No generic lorem ipsum
- ✗ No AI clichés: "Elevate", "Seamless", "Unleash", "Next-Gen"

## Dark Mode

```css
/* Dark mode overrides */
:root[data-theme="dark"] {
  --glass-bg: rgba(30,30,30,0.4);
  --glass-border: rgba(255,255,255,0.1);
  --surface-primary: #2C2C2E;
  --surface-elevated: rgba(44,44,46,0.85);
  --text-primary: rgba(255,255,255,0.85);
  --text-secondary: rgba(255,255,255,0.6);
  --text-tertiary: rgba(255,255,255,0.4);
  --border-subtle: rgba(255,255,255,0.08);
  --shadow-depth: rgba(0,0,0,0.3);
}
```
