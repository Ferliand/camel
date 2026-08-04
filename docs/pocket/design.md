---
version: "alpha"
name: "Liquid Glass"
description: "Premium liquid glass effect with morphing shapes, flowing animations, chromatic aberration, iridescent gradients, smooth 400-600ms transitions. Ideal for landing pages, saas. AI-ready template."
colors:
  primary: "#1A1A1A"
  secondary: "#4A4A4A"
  tertiary: "#0066FF"
  neutral: "#FFFFFF"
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
---

## Overview

Premium liquid glass effect with morphing shapes, flowing animations, chromatic aberration, iridescent gradients, smooth 400-600ms transitions. Ideal for landing pages, saas. AI-ready template. Glassmorphism landed around 2020 as a static effect — frosted panels, backdrop-blur, maybe a subtle border. It looked gorgeous in Dribbble shots and fell apart in production. The blur was expensive, the layering was fragile, and honestly? It got stale fast. But the underlying idea — depth through translucency — had legs.

Apple pushed it forward with visionOS in 2023. Their fluid materials weren't just blurred backgrounds; they morphed, responded to light, shifted with viewing angle. Suddenly glass wasn't a surface treatment, it was a living material. That changed the conversation entirely. Designers started asking: what if the glass itself moved?

CSS @property and Houdini made it buildable. You could finally animate gradient stops, interpolate complex values, create organic shape transitions without JavaScript hammering the main thread. By 2025 the tooling caught up to the vision. Then Apple went all-in with iOS 26's Liquid Glass system-wide, and the pattern graduated from experimental to expected. In 2026, this is the premium default — not a trend, but infrastructure.

- **Density:** 5/10 — Balanced
- **Variance:** 4/10 — Moderate
- **Motion:** 6/10 — Expressive

- **Style:** Translucent, Fluid, Reflective, Modern
- **Keywords:** Flowing glass, morphing, smooth transitions, fluid effects, translucent, animated blur, iridescent, chromatic aberration
- **Era:** 2020s Modern
- **Light/Dark:** ✓ Full / ✓ Full

## Colors

| Token | Value | Usage |
|-------|-------|-------|
| **primary** | `#1A1A1A` | Headlines, high-emphasis text |
| **secondary** | `#4A4A4A` | Body text, secondary elements |
| **tertiary** | `#0066FF` | Interactive accents, links |
| **neutral** | `#FFFFFF` | Backgrounds, surfaces |
| **glass-bg** | `rgba(255,255,255,0.12)` | Primary glass surface |
| **glass-bg-elevated** | `rgba(255,255,255,0.18)` | Elevated panels, hover |
| **glass-border** | `rgba(255,255,255,0.2)` | Glass element borders |
| **glass-border-strong** | `rgba(255,255,255,0.35)` | Active/focus borders |
| **surface-overlay** | `rgba(0,0,0,0.02)` | Subtle depth overlay |
| **text-on-glass** | `rgba(255,255,255,0.95)` | Primary text on glass |
| **text-on-glass-muted** | `rgba(255,255,255,0.7)` | Secondary text on glass |
| **text-on-glass-faint** | `rgba(255,255,255,0.5)` | Tertiary text on glass |
| **success** | `#34C759` | Positive states |
| **warning** | `#FF9F0A` | Caution states |
| **error** | `#FF453A` | Error states |

## Typography

| Role | Font | Size | Weight | Usage |
|------|------|------|--------|-------|
| **Display** | System UI | `clamp(2.5rem, 5vw, 4rem)` | 700 | Hero headlines |
| **H1** | System UI | `2.25rem` | 700 | Section headings |
| **H2** | System UI | `1.5rem` | 600 | Subsection headings |
| **H3** | System UI | `1.25rem` | 600 | Card titles |
| **Body** | System UI | `1rem` | 400 | Main content, line-height 1.6 |
| **Body Small** | System UI | `0.875rem` | 400 | Compact content |
| **Label** | System UI | `0.875rem` | 500 | UI labels, nav items |
| **Caption** | System UI | `0.75rem` | 500 | Small labels, timestamps |
| **Mono** | JetBrains Mono | `0.875rem` | 400 | Code, technical values |

**Tracking adjustments:**
- Display/H1: `-0.025em` (tight)
- Labels/Captions: `0.02em` (slightly open)

## Spacing

Base unit: `8px` (0.5rem)

| Token | Value |
|-------|-------|
| `--space-0` | 0 |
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
- **Sidebar width (expanded):** `240px`
- **Sidebar width (collapsed):** `64px`
- **z-index contract:** base (0) / sticky (100) / overlay (200) / modal (300) / toast (500)

## Liquid Glass Material System

```css
/* Custom properties for animated gradients */
@property --gradient-angle {
  syntax: '<angle>';
  initial-value: 135deg;
  inherits: false;
}

@property --gradient-opacity {
  syntax: '<number>';
  initial-value: 0.12;
  inherits: false;
}

/* Core liquid glass effect */
--glass-bg: rgba(255,255,255,0.12);
--glass-blur: 24px;
--glass-saturate: 180%;
--glass-border: rgba(255,255,255,0.2);
--glass-shadow: 
  0 0 0 1px rgba(255,255,255,0.1),
  0 4px 16px rgba(0,0,0,0.1),
  0 12px 40px rgba(0,0,0,0.05);
--glass-radius: 12px;

/* Animated glass element */
.liquid-glass {
  background: linear-gradient(
    var(--gradient-angle),
    rgba(255,255,255, var(--gradient-opacity)),
    rgba(255,255,255, calc(var(--gradient-opacity) * 0.5))
  );
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid var(--glass-border);
  border-radius: var(--glass-radius);
  box-shadow: var(--glass-shadow);
  animation: liquid-shimmer 8s ease-in-out infinite;
}

@keyframes liquid-shimmer {
  0%, 100% { --gradient-angle: 135deg; --gradient-opacity: 0.12; }
  50% { --gradient-angle: 225deg; --gradient-opacity: 0.18; }
}
```

## Elevation & Depth

- **Physics:** Spring — stiffness 120, damping 20
- **Entry animations:** Fade + translate-Y (16px → 0) over 480ms ease-out
- **Stagger cascade:** 100ms between items
- **Hover states:** `scale(1.02)` + shadow lift over 200ms
- **Page transitions:** Fade + slide (300ms)
- **Glass morphing:** CSS @property for gradient animation
- **Performance:** Only transform, opacity, and filter animated

## Shapes

| Token | Value |
|-------|-------|
| `--radius-sm` | 8px |
| `--radius-md` | 12px |
| `--radius-lg` | 16px |
| `--radius-xl` | 24px |
| `--radius-full` | 9999px |

## Components

### Primary Button
```css
.btn-primary {
  background: var(--tertiary);
  color: white;
  border-radius: var(--radius-md);
  padding: 10px 20px;
  font-weight: 600;
  transition: all 200ms ease;
}
.btn-primary:hover {
  background: #0052CC;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0,102,255,0.3);
}
.btn-primary:active {
  transform: translateY(0) scale(0.98);
}
```

### Glass Button
```css
.btn-glass {
  background: var(--glass-bg);
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-md);
  color: var(--text-on-glass);
}
.btn-glass:hover {
  background: var(--glass-bg-elevated);
  border-color: var(--glass-border-strong);
}
```

### Card (Glass)
```css
.glass-card {
  background: linear-gradient(
    135deg,
    rgba(255,255,255,0.1),
    rgba(255,255,255,0.05)
  );
  backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255,255,255,0.15);
  border-radius: var(--radius-lg);
  box-shadow: 
    0 0 0 1px rgba(255,255,255,0.05),
    0 4px 16px rgba(0,0,0,0.1);
  transition: all 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
.glass-card:hover {
  transform: translateY(-2px);
  border-color: rgba(255,255,255,0.25);
  box-shadow: 
    0 0 0 1px rgba(255,255,255,0.1),
    0 8px 32px rgba(0,0,0,0.15);
}
```

### Input (Glass)
```css
.input-glass {
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.15);
  border-radius: var(--radius-md);
  color: var(--text-on-glass);
}
.input-glass:focus {
  outline: none;
  border-color: var(--tertiary);
  box-shadow: 0 0 0 3px rgba(0,102,255,0.2);
}
```

### Navigation (Sidebar)
```css
.nav-item-glass {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  color: var(--text-on-glass-muted);
  transition: all 200ms ease;
}
.nav-item-glass:hover {
  background: rgba(255,255,255,0.08);
  color: var(--text-on-glass);
}
.nav-item-glass.active {
  background: rgba(255,255,255,0.12);
  color: var(--text-on-glass);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.1);
}
```

## Do's and Don'ts

### Do
- ✓ Morphing animations 400-600ms
- ✓ Chromatic aberration applied sparingly
- ✓ Dynamic blur active on glass surfaces
- ✓ Iridescent gradients on key elements
- ✓ Smooth color transitions
- ✓ Premium feel achieved
- ✓ Use Lucide/Heroicons for icons
- ✓ Use `min-h-[100dvh]` instead of `h-screen`

### Don't
- ✗ No emojis in UI
- ✗ No pure black (#000000) — use `#1A1A1A` or `#0D0D0D`
- ✗ No oversaturated accents (cap: 80% saturation)
- ✗ No 3-column equal layouts — use zig-zag or asymmetric
- ✗ No broken external images — use picsum.photos or inline SVG
- ✗ No generic lorem ipsum
- ✗ No AI clichés: "Elevate", "Seamless", "Unleash", "Next-Gen"
- ✗ No `backdrop-filter` on animated elements (performance)

## Dark Mode

```css
/* Dark mode is default for this design system */
:root[data-theme="dark"] {
  --primary: #1A1A1A;
  --secondary: #4A4A4A;
  --glass-bg: rgba(255,255,255,0.08);
  --glass-border: rgba(255,255,255,0.12);
  --text-on-glass: rgba(255,255,255,0.95);
}

/* Light mode override */
:root[data-theme="light"] {
  --primary: #0D0D0D;
  --secondary: #3A3A3A;
  --glass-bg: rgba(255,255,255,0.5);
  --glass-border: rgba(255,255,255,0.6);
  --text-on-glass: rgba(0,0,0,0.85);
}
```
