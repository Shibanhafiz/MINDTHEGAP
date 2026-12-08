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
- Unnecessary glassmorphism.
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
| Background | Page background | `bg-white` / `bg-slate-50` |
| Surface | Cards, panels | `bg-white` |
| Text primary | Headings, body | `text-slate-900` |
| Text secondary | Captions, metadata | `text-slate-600` |
| Text muted | Disabled, placeholders | `text-slate-400` |
| Border | Dividers, card borders | `border-slate-200` |
| Primary | Buttons, links, accents | `indigo-600` |
| Primary hover | Button hover | `indigo-700` |
| Success | Confirmations | `green-600` |
| Warning | Cautions | `amber-600` |
| Error | Errors, destructive actions | `red-600` |

No gradients. No glassmorphism.

### 2.2 Typography

- **Headings:** `font-sans`, semantic scale (`text-xl` to `text-4xl`), font-weight `600`–`700`, tight letter spacing (`-tracking-tight`).
- **Body:** `font-sans`, `text-sm` to `text-base`, font-weight `400`, leading `1.6` for readability.
- **Captions / metadata:** `text-sm`, `text-slate-600`, font-weight `400`–`500`.
- **Monospace (code, tokens):** `font-mono`, `text-xs`, `text-slate-500`.

### 2.3 Spacing

Use a consistent 4px grid. Tailwind spacing scale: `4`, `6`, `8`, `12`, `16`, `20`, `24`, `32`.

- Page padding: `p-6` (mobile), `p-8` (desktop).
- Component gap: `gap-4`, `gap-6`.
- Section spacing: `space-y-6`, `space-y-8`.

### 2.4 Borders and Radius

- Border radius: `rounded-md` (6px) maximum. Avoid pill shapes and excessive rounding.
- Border width: `1px`, color `border-slate-200`.
- Shadows: Subtle, `shadow-sm` only. No large drop shadows.

### 2.5 Animations

- Subtle fade-in on page load (`opacity-0` to `opacity-100`, `transition-opacity duration-300`).
- Subtle scale on button hover (`scale-105`, `transition-transform duration-200`).
- No bouncing, spinning, or decorative motion.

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
| Primary | Main action (Save, Connect, Submit) | `bg-indigo-600 text-white`, hover `indigo-700` |
| Secondary | Alternative action | `bg-white text-slate-700 border border-slate-200`, hover `bg-slate-50` |
| Ghost | Tertiary action | `text-slate-600`, hover `bg-slate-100` |
| Danger | Destructive (Delete) | `text-red-600`, hover `bg-red-50` |

All buttons: `rounded-md`, `px-4 py-2`, `text-sm font-medium`, `transition-colors duration-200`, disabled state `opacity-50 cursor-not-allowed`.

### 4.2 Cards

- `bg-white border border-slate-200 rounded-md p-6 shadow-sm`
- No excessive rounding. No glassmorphism.
- Consistent internal padding.

### 4.3 Inputs

- `border border-slate-300 rounded-md px-3 py-2 text-slate-900`
- Focus: `ring-2 ring-indigo-500 border-indigo-500`
- Error: `border-red-500` with error text below in `text-red-600 text-xs`
- Label above input: `text-sm font-medium text-slate-700`

### 4.4 Badges

Used for skill evidence type, classification, status.
- `px-2.5 py-0.5 rounded text-xs font-medium`
- Matched: `bg-green-100 text-green-700`
- Partially: `bg-amber-100 text-amber-700`
- Missing: `bg-red-100 text-red-700`
- Unassessed: `bg-slate-100 text-slate-600`

### 4.5 Empty States

- Icon (simple SVG, no illustration overload).
- Heading: `text-lg font-medium text-slate-900`
- Description: `text-sm text-slate-600`
- Primary action button if applicable.

### 4.6 Loading States

- Skeleton cards: `animate-pulse` on `bg-slate-200` blocks.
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
- Focus indicators visible (`ring-2 ring-indigo-500`).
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