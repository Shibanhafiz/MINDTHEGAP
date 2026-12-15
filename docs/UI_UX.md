# UI/UX Design Documentation

## Project: Mind the Gap AI

**Version:** 1.0  
**Status:** Draft (Phase 0)  
**Derived from:** docs/PRD.md, docs/SRS.md, docs/ARCHITECTURE.md

---

## 1. Design Philosophy

Mind the Gap AI should look like a professionally designed SaaS product, not a basic college mini-project. The interface is clean, editorial, minimal, and premium.

**Core principles:**
- Light theme only.
- Clean editorial visual style.
- Excellent typography.
- Consistent spacing and component design.
- Subtle animations.
- Responsive, mobile-first layouts.
- Accessible colors and readable text.
- Clear navigation.
- Useful empty, loading, and error states.

**Avoid:**
- Generic AI-generated dashboard designs.
- Excessive gradients.
- Excessive glassmorphism, heavy blur, or excessive transparency.
- Decorative backgrounds that distract from content.
- Excessive rounded cards.
- Random decorative elements.
- Fake charts and fabricated statistics.
- Non-functional buttons.
- Placeholder content presented as real data.

---

## 2. Visual Style

### 2.1 Color Palette

| Role | Usage | Example (Tailwind) |
|---|---|---|
| Background | Page background | ambient Aurora `#F4F4FB` + restrained radial gradients / `bg-surface` (white) |
| Surface | Cards, panels | `bg-white` |
| Text primary | Headings, body | `text-ink` (#172033 deep navy) |
| Text secondary | Captions, metadata | `text-ink-muted` / `text-muted` (#64748B) |
| Border | Dividers, card borders | `border-border` (rgba(110,125,165,0.20)) |
| Primary | Buttons, links, accents | `accent` (#5367D5 indigo) / `text-accent`, `bg-accent` |
| Primary hover | Button hover | `accent-hover` (#1D4ED8) |
| Success | Confirmations | `success` (#15803D) + `success-light` (#ECFDF3) |
| Warning | Cautions | `warning` (#D97706) + `warning-light` (#FFFBEB) |
| Error | Errors, destructive actions | `error` (#DC2626) + `error-light` (#FEF2F2) |

### 2.0 Liquid Glass materials

A restrained Apple-inspired Liquid Glass layer is implemented on top of the premium foundation. Reusable materials: `glass-nav`, `glass-toolbar`, `glass-surface`, `glass-surface-strong`, `glass-elevated`, `glass-dialog`, `glass-popover`, `glass-button`, `glass-active`.

- Tinted translucent backgrounds; per-material `glass-blue`, `glass-lavender`, `glass-mint`, `glass-peach`, `glass-blush`, `glass-mist`, `glass-strong`; `glass-popover`; subtle inner highlights; fine translucent borders; layered soft shadows (`--glass-shadow-sm/-shadow/-lg`); controlled blur + saturation (`--glass-blur-sm/-blur/-blur-lg`); consistent corner radii.
- Background: sophisticated light ambient `#F4F4FB` + restrained radial gradients (lavender upper-left, icy blue upper-right, mint lower-right, blush); never pure white. No neon, no oversaturated rainbow.
- Glass applied selectively: navigation (sidebar/header/mobile/floating), dialogs, selected summary/stat/control panels. Dense tables, forms, and long reading content stay readable on solid surfaces.
- Solid backgrounds are the `@supports not (backdrop-filter ...)` fallback.
- Restrained motion; `@media (prefers-reduced-motion: reduce)` disables animation/transitions.

Avoid removing the previous solid `mtg-card` material; `Card material="glass"` / `"glassElevated"` opt in.

### 2.2 Typography

- **Headings:** `font-sans`, semantic scale (`text-xl` to `text-4xl`), font-weight `600`–`700`, tight letter spacing (`-tracking-tight`).
- **Body:** `font-sans`, `text-sm` to `text-base`, font-weight `400`, leading `1.6` for readability.
- **Captions / metadata:** `text-sm`, `text-muted`, font-weight `400`–`500`.
- **Monospace (code, tokens):** `font-mono`, `text-xs`, `text-muted`.

### 2.3 Spacing

Use a consistent 4px grid. Tailwind spacing scale: `4`, `6`, `8`, `12`, `16`, `20`, `24`, `32`.

- Page padding: `p-6` (mobile), `p-8` (desktop).
- Component gap: `gap-4`, `gap-6`.
- Section spacing: `space-y-6`, `space-y-8`.

### 2.4 Borders and Radius

- Border radius: `rounded-lg` (8px) for controls, `rounded-xl` (12px) for cards. No pill shapes or excessive rounding.
- Border width: `1px`, color `border-border`.
- Shadows: Subtle, `shadow-sm` / `shadow-md`. No large drop shadows.

### 2.5 Animations

- Purposeful subtle interactions: `transition-colors duration-200`, soft hover on buttons/cards.
- Focus-visible ring (`focus:ring-2`, accent color) on all interactive elements.
- No decorative motion. `@media (prefers-reduced-motion: reduce)` disables animation/transitions.
- Simple spinner for full-page loads; skeleton blocks (`animate-pulse`) for content.

---

## 3. Layout Structure

### 3.1 Shell

```
┌─────────────────────────────────────────────────────────────┐
│  Logo (top-left)        Nav          User avatar (top-right)│
├─────────────────────────────────────────────────────────────┤
│  Sidebar (collapsible on mobile) | Main content area       │
│                                                             │
│  [Dashboard] [Profile] [Skills] [GitHub] [Assessments]     │
│  [Career] [Roadmap] [Opportunities] [Admin]                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

- **Mobile:** Bottom navigation bar (5 items max) + hamburger menu for additional.
- **Desktop:** Left sidebar (fixed width ~256px) + main content.
- Header: Logo on left, primary navigation in center, user profile on right.

### 3.2 Page Layout

Each page follows:
1. Page title + subtitle.
2. Primary action button (if applicable).
3. Content area (cards, tables, lists, charts).
4. Empty state when no data.

---

## 4. Component System

### 4.1 Buttons

| Variant | Usage | Style |
|---|---|---|
| Primary | Main action (Save, Connect, Submit) | `bg-accent text-white`, hover `bg-accent-hover` |
| Secondary | Alternative action | `bg-white border border-border`, hover `bg-surface-secondary` |
| Ghost | Tertiary action | `text-ink-muted`, hover `bg-surface-secondary` |
| Danger | Destructive (Delete) | `text-error`, `bg-error-light`, hover `bg-error hover:text-white` |
| Success | Confirm positive outcome | `text-success`, `bg-success-light`, hover `bg-success` |

All buttons: `rounded-lg`, `px-4 py-2.5`, `text-sm font-medium`, `transition-all duration-200`, disabled `opacity-60 cursor-not-allowed`, visible focus ring. `asChild` + React Router `<Link>` for navigation buttons.

### 4.2 Cards

- `bg-white border border-border rounded-xl p-6 shadow-sm`
- `mtg-card` shared component; `mtg-card-elevated` for overlays.
- No excessive rounding. Consistent internal padding. `Card material="glass"` / `"glassElevated"` applies Liquid Glass; default stays readable solid.

### 4.3 Inputs

- `border border-border rounded-lg px-3 py-2.5 text-ink` + `min-w-0 w-full`
- Focus: `ring-2 focus:border-accent` + accent ring
- Error: `border-error` with error text below (`text-error text-xs`, `role="alert"`, `aria-invalid`)
- Label above input: `text-xs font-medium text-ink-muted tracking-tight`, associated `htmlFor`/`id`
- Shared `Input`, `Select`, `Textarea` components; `helper` text when no error

### 4.4 Badges

Used for skill evidence type, classification, status.
- `px-2.5 py-0.5 rounded text-xs font-medium`
- Matched: `success-light` + `text-success`
- Partially: `warning-light` + `text-warning`
- Missing: `error-light` + `text-error`
- Neutral: `bg-surface-secondary` + `text-ink-muted`
- Accent: `accent-light` + `text-accent`
- Variants: matched/partial/missing/unassessed/repo/assess/strong/moderate/limited + neutral + accent

### 4.5 Empty States

- Icon (simple SVG, no illustration overload).
- Heading: `text-lg font-semibold text-ink`
- Description: `text-sm text-muted`
- Primary action button if applicable.

### 4.6 Loading States

- Skeleton cards: `animate-pulse` on `bg-surface-secondary` blocks.
- Or simple spinner for full-page loads.

### 4.7 Error States

- Inline error text below fields.
- Page-level error banner: `bg-red-50 border border-red-100 text-red-800 text-sm p-4 rounded-md`

---

## 5. Key Screens

### 5.1 Landing Page
- Hero: headline, subhead, primary CTA ("Get Started"), secondary CTA ("Learn More").
- Feature grid (3–4 features, no fake stats).
- How it works (3 steps).
- Footer.

### 5.2 Dashboard Shell
- Welcome message.
- Quick stats (real data only, no fabricated numbers).
- Recent activity list.
- Quick actions (Connect GitHub, Take Assessment, Paste Job Description).

### 5.3 Profile
- Avatar, name, role, institution.
- Editable fields.
- Skill list with evidence type badges.

### 5.4 Skills
- Add skill form.
- List of user's skills with source and evidence type.
- Edit/remove per skill.

### 5.5 GitHub
- Connect GitHub button.
- Repository list with checkboxes for selection.
- Detected languages shown per repo.

### 5.6 Assessments
- List of available assessments.
- Start assessment button.
- Results page showing score and pass/fail.

### 5.7 Career Gap Analysis
- Textarea to paste job description.
- Submit button.
- Results: list of skills with classification badges and explanations.

### 5.8 Learning Roadmap
- Roadmap title and progress percentage.
- Milestone list with items (exercise/project).
- Checkbox to mark complete.

### 5.9 Opportunities
- List of internships/jobs.
- Card per opportunity: title, company, skills, apply link.

### 5.10 Admin (role-gated)
- Assessment management (create/edit/delete).
- Opportunity management.
- User activity overview.

---

## 6. Responsive Behavior

| Breakpoint | Behavior |
|---|---|
| `< 640px` | Bottom nav, sidebar collapses to hamburger, single-column layout, full-width modals. |
| `640px–1024px` | Sidebar collapsible, two-column where appropriate. |
| `> 1024px` | Fixed sidebar, multi-column layout. |

All touch targets minimum 44px. Text never below `text-xs` (12px).

---

## 7. Accessibility

- Color contrast meets WCAG 2.1 AA (minimum 4.5:1 for normal text).
- All interactive elements keyboard navigable.
- ARIA labels on buttons and custom controls.
- `alt` text on images.
- Focus indicators visible (`focus-visible` accent ring, `ring-2`).
- Form fields have associated `<label>`.

---

## 8. Data Integrity in UI

- No fake charts. Charts (Recharts) only render real user data.
- No placeholder content presented as real.
- Sample/demo data, if used, must be clearly labelled "Demonstration data".
- Empty states shown when user has no data.

---

## 9. Approval

This UI/UX document is the source of truth for frontend implementation. Visual changes must be documented here.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation