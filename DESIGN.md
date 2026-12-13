# oneUPONzero — Design System & Product UI Specification (`DESIGN.md`)

**Tagline:** *Find your kind of curious.*  
**Category:** Multilingual, multinational interest-based social network and text discussion platform  
**Aesthetic Direction:** **Obsidian + Crimson Observatory** — deep matte obsidian carbon in Dark Mode and crisp warm alabaster in Light Mode, paired with crimson-scarlet hairlines, smoked glass cards, and clean geometric typography.  
**Strict Anti-Patterns:** Never resemble a dating/swipe app, creator/influencer vanity platform, or chaotic infinite-scroll algorithmic feed. No cluttered gradients on body text, no generic Bootstrap cards, and no decorative fake controls.

---

## 1. Brand Identity & Logo Usage

- **Brand Name:** `oneUPONzero` (never stylized as all-caps in prose; lowercase `one`, bold cyan-blue `UPON`, outlined/violet `zero` in the hero emblem).
- **Centerpiece Hero Logo (`/images/hero-logo.png`):** Transparent PNG featuring a glowing cyan-to-violet orbital `10` emblem above the `oneUPONzero` wordmark. Displayed without a box or background card, sized fluidly (`clamp(11.5rem, 38vw, 21rem)`) with subtle elevation shadow (`rgba(15, 23, 42, 0.3)` in Light Mode, cyan glow in Dark Mode) and gentle 3D pointer tilt on desktop hover.
- **Compact Navbar Emblem (`/images/logo.png` via `BrandLogo`):** Transparent emblem (`28px` mobile / `32px–36px` desktop) paired with `Space Grotesk` wordmark (`oneUPONzero`).

---

## 2. Color Palette & Semantic Tokens

Both Dark Mode (`html.dark`) and Light Mode (`:root` / `html.light`) are first-class citizens and toggleable globally.

### Dark Mode ("Obsidian + Crimson")
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#060507` | Primary obsidian viewport backdrop with subtle `52px` grid + crimson aurora wash |
| `--bg-card` | `rgba(15, 11, 14, 0.90)` | Smoked obsidian glass primary card surface (`backdrop-blur-md`) |
| `--bg-elevated` | `#171115` | Inputs, secondary containers, stat tiles, nested comment surfaces |
| `--bg-subtle` | `#110C10` | Muted panels and recessed containers |
| `--bg-glass` | `rgba(8, 6, 8, 0.84)` | Sticky top navigation & mobile bottom dock (`backdrop-blur-2xl`) |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | Default `1px` structural hairline |
| `--border-strong` | `rgba(239, 68, 68, 0.34)` | Interactive crimson hover borders & modal frames |
| `--ink-primary` | `#FAF7F8` | Headings and primary readable text |
| `--ink-secondary` | `#D6CCD0` | Body prose and discussion copy |
| `--ink-muted` | `#9D8E94` | Timestamps, metadata, placeholders |
| `--accent` | `#EF4444` | Primary radiant crimson interactive accent |
| `--accent-2` | `#FB7185` | Secondary scarlet rose highlight stop |
| `--accent-3` | `#991B1B` | Deep burgundy highlight stop |
| `--accent-soft` | `rgba(239, 68, 68, 0.13)` | Selected pills, active nav items, unread alerts |

### Light Mode ("Alabaster + Crimson")
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAF8F9` | Warm architectural alabaster backdrop with delicate crimson grid lines |
| `--bg-card` | `rgba(255, 255, 255, 0.95)` | Elevated pure-white glass cards |
| `--bg-elevated` | `#F3ECEE` | Inputs, segmented tab tracks, nested quote boxes |
| `--bg-glass` | `rgba(255, 255, 255, 0.84)` | Frosted sticky header & mobile dock |
| `--border-hairline` | `rgba(24, 16, 20, 0.08)` | Subtle structural borders |
| `--border-strong` | `rgba(220, 38, 38, 0.28)` | Hover focus states |
| `--ink-primary` | `#120A0D` | High-contrast ink headings |
| `--ink-secondary` | `#3B2D32` | Editorial discussion prose |
| `--ink-muted` | `#756269` | Captions and secondary metadata |
| `--accent` | `#DC2626` | Primary vivid crimson |
| `--accent-2` | `#E11D48` | Rose crimson highlight |
| `--accent-3` | `#991B1B` | Deep burgundy stop |
| `--accent-soft` | `rgba(220, 38, 38, 0.09)` | Active state fills |

### Semantic Status & Crimson Gradient Accents
- **Signature Crimson Gradient:** `linear-gradient(90deg, #FB7185, #EF4444, #991B1B)` used cleanly as `2px` top hairlines on `PageHero` cards, progress tracks, and match bars.
- **Success:** `#10B981` (`emerald-500/10` surface)
- **Danger / Moderation:** `#DC2626` / `#EF4444` (`red-500/10` surface)

---

## 3. Typography System

- **Display & Headings (`font-display`):** `Space Grotesk` — geometric, crisp, tight `-0.02em` to `-0.03em` tracking.
  - Landing Hero `h1`: `36px` mobile → `60px` desktop (`font-semibold`, `leading-[1.08]`)
  - Workspace `PageHero` `h1`: `24px` mobile → `28px` desktop (`font-semibold`)
  - Card titles: `16px–18px` (`font-semibold`)
- **UI & Long-form Reading (`font-body`):** `Inter` — `14px–14.5px` (`leading-relaxed`), constrained to `max-w-[68ch]` inside expanded threads for comfortable reading.
- **Metadata, Eyebrows & Counters (`font-mono`):** `JetBrains Mono` — `10px–12px` uppercase tracking (`tracking-widest`) for section eyebrows (`OBSERVATORY BRIEF`, `PEER SYMMETRY`), `@handles`, timestamps, channels (`# general`), and `tabular-nums` counters.

---

## 4. Core UI Components & Primitives

1. **`PageHero` (Signature Page Header Card):**  
   Full-width `rounded-2xl` card at the top of workspace and info pages featuring a `2px` prismatic gradient top bar, soft ambient corner glow, uppercase mono eyebrow + icon, `Space Grotesk` title, concise description, right-aligned CTA buttons, and optional footer slot (search bar, KPI stat strip, or `SegmentedTabs`).
2. **`Button`:**  
   - `primary`: Clean cyan/blue gradient fill (`rounded-xl`), crisp inner top highlight, subtle elevation (zero excessive outer neon blur).
   - `secondary`: `--bg-card` with hairline border and `--bg-elevated` hover.
   - `tertiary`: Text-only accent button with `--accent-soft` hover.
   - `danger` / `success`: Semantic confirmation and status buttons.
3. **`Card`:**  
   `rounded-2xl`, `backdrop-blur-md`, `--border-hairline`, `--shadow-card`. Interactive cards lift gently (`-translate-y-0.5`) and brighten border to `--border-strong` on hover.
4. **`FilterChip` & `SegmentedTabs`:**  
   Pill-shaped scrollable topic/category filter chips (`rounded-full`) and pill-in-track segmented controls (`rounded-xl`) for sorting (`Latest` / `Popular`) and tab switching (`Overview` / `Circles` / `Discussions`).
5. **`DiscussionCard` & `CommentTree`:**  
   - Header row: Author avatar + full name + community pill badge + channel & relative timestamp + author edit/delete or reader report icons.
   - Body: Bold `Space Grotesk` headline, readable prose with auto-detected clickable URLs (`LinkedText`), and topic tag badges.
   - Footer bar: `Lightbulb` insight counter button, replies pill link, copy-link Share button, and `Read thread →`.
   - `CommentTree`: Nested replies up to depth 3 connected by a `2px` `--accent-border` vertical guide rail.
6. **`NotificationToastViewport`:**  
   Floating top-right spring-animated toast stack supporting swipe/drag-to-dismiss, hover-to-pause timer, synchronized progress bar, and one-click deep linking.
7. **`OpenAlexTopicModal`:**  
   Searchable dialog querying 4,500+ OpenAlex research topics (with Wikipedia reference links) plus custom topic creation.

---

## 5. Layout Architecture

### Public Pages (`PublicLayout`)
- **Sticky Header (`64px`):** Brand mark on left, pill-track centered nav (`Communities`, `About`, `How it works`, `FAQ`), theme toggle + `Log in` / `Join free` on right.
- **Multi-column Footer:** Brand block + tagline (`Find your kind of curious • Multilingual global interest network`) and footer links.

### Authenticated Workspace (`AppShell`)
- **Unified Sticky Top Command Bar (`64px`, `bg-[var(--bg-glass)]`):**
  - Left: Mobile/tablet menu trigger + Brand mark.
  - Center (`md+`): Live global search bar with `/` shortcut hint (`Search people, circles, threads, or topics...`).
  - Right: Quick `Discuss` button, `ThemeToggle`, Notification bell with unread counter pill, and user avatar pill.
- **Desktop 3-Column Grid (`max-w-[1400px]`):**
  - **Left Rail (`228px`, sticky):** Grouped under `EXPLORE` (`Discover`, `Communities`, `Discussions`, `People`) and `WORKSPACE` (`Notifications`, `Profile`, `Settings`, plus `Moderation` for staff), followed by a compact `Your topics` chip card and bottom user card.
  - **Center Feed Column (`minmax(0, 1fr)`):** Main page content with smooth motion fade-in.
  - **Right Context Rail (`300px`, sticky):** Page-specific extras (e.g., language filter, circle guidelines & members), `Suggested peers` (avatar, match %, Connect/Accept button), and `Active circles` list.
- **Mobile Navigation (`< md`):** Fixed `64px` frosted bottom dock with 5 tabs (`Discover`, `Circles`, `Discuss`, `People`, `Alerts`) and top gradient active bar.

---

## 6. Screen-by-Screen Screen Inventory (All Routes)

| Screen | Route | Primary Layout & Key Visual Elements |
| :--- | :--- | :--- |
| **Landing Page** | `/` | Centered hero with transparent `/images/hero-logo.png`, headline *"Find people you can talk to for hours."*, dual CTAs, topic realm chips, interactive 4-tab Workspace Preview mockup, stats strip, Bento feature grid, interactive prompt Q&A, FAQ accordion, and final CTA card. |
| **Explore Communities** | `/communities` | `PageHero` (`INTEREST CIRCLES`) + search + category chips + 2-column grid of `CommunityCard`s with bespoke category gradient banners, member/channel counts, language tags, and Join/Joined buttons. |
| **Community Detail** | `/communities/:id` | Hero banner card with category gradient, metadata, Join & `New post` CTAs, channel filter chips (`# general`, etc.), filtered `DiscussionCard` stream, and right-rail Guidelines + Members list. |
| **About / How It Works / FAQ / Privacy** | `/about`, `/how-it-works`, `/help`, `/privacy` | `PageHero` + 2-column mission cards & 3-column platform values (`/about`), 5 numbered step cards (`/how-it-works`), interactive accordion cards (`/help`), policy cards (`/privacy`). |
| **Auth Suite** | `/login`, `/signup`, `/forgot-password`, `/reset-password` | 2-column desktop split layout: Left Observatory Brand Manifesto with `/images/hero-logo.png` & feature tenets; Right prismatic-accent Auth Card with Google OAuth button, email/password fields with visibility toggle, and validation alerts. |
| **Onboarding Wizard** | `/onboarding` | Top glass header with 5 labeled step pills + gradient progress bar across: Step 1 (Profile & Avatar upload), Step 2 (Grouped Interest chips + OpenAlex topic modal), Step 3 (*"What can you talk about for hours?"*), Step 4 (Global & custom language picker), Step 5 (Recommended Circles & Peer matches). |
| **Discover Dashboard** | `/discover` | `OBSERVATORY BRIEF` `PageHero` with 3-tile quick stats (`Joined circles`, `Topics followed`, `Active threads`), search bar, interest filter chips, 2-col Recommended Circles strip, and chronological discussion feed + New Thread modal. |
| **Discussions Feed & Thread Detail** | `/discussions`, `/discussions/:id` | `THREAD ROOMS` `PageHero` + search + `Latest`/`Popular` `SegmentedTabs` + thread feed. Detail view shows breadcrumb, expanded `DiscussionCard` (`max-w-[68ch]`), reply box, and nested `CommentTree`. |
| **Discover People** | `/people` | `PEER SYMMETRY` `PageHero` + `Recommended`/`Requests`/`Connections` `SegmentedTabs`, right-rail language filter, and 2-col Peer Cards displaying symmetric match %, prismatic progress bar, shared interest badges, *"Talks for hours about"* quote box, and Connect/Accept/Decline/Cancel controls. |
| **User Profile** | `/profile/:username` | Gradient cover banner + overlapping `xl` avatar ring, `@username` & city/state/country, Connect/Edit/Report/Block actions, `Overview`/`Circles`/`Discussions` `SegmentedTabs`, highlighted *"What I can talk about for hours"* card, shared interests, and activity lists. |
| **Notifications** | `/notifications` | `REALTIME ALERTS` `PageHero` + browser popup toggle, `Mark all read`, `Clear all`, `All`/`Unread` `SegmentedTabs`, and hairline-divided timeline list with unread dot indicators and per-item delete button. |
| **Global Search** | `/search` | `GLOBAL INDEX` `PageHero` + debounced search input + `All`/`People`/`Circles`/`Discussions`/`Topics` `SegmentedTabs` + grouped result cards. |
| **Settings** | `/settings` | `WORKSPACE PREFERENCES` `PageHero` with section anchor pills (`Appearance`, `Profile`, `Topics`, `Privacy`, `Security`), ThemeToggle card, profile & avatar editor, grouped topic selector + OpenAlex modal, privacy toggles, password change, blocked users list, and account deletion confirmation modal. |
| **Admin & Moderation** | `/admin`, `/admin/reports`, `/admin/users`, `/admin/communities` | `PageHero` with `AdminNav` tab switcher + KPI summary cards (`Overview`), actionable report cards (`Reports`), user status controls (`Users`), and community creation studio (`Communities`). |
| **404 Not Found** | `*` | Centered observatory view with `/images/hero-logo.png`, `ERROR 404` mono badge, and `Return to Discover` CTA. |

---

## 7. Responsive & Accessibility Standards

- **Breakpoints:** Mobile `< 768px` (single column + fixed bottom navigation dock), Tablet `768px–1023px` (main column + right context panel + slide-over nav drawer), Desktop `>= 1024px` (full 3-column observatory workspace).
- **Motion:** Uses `motion/react` spring transitions (`cubic-bezier(0.22, 1, 0.36, 1)`) and respects `prefers-reduced-motion` across all CSS transitions and components.
- **Contrast & Semantics:** Visible focus rings (`--accent`), `aria-pressed` / `aria-selected` / `aria-expanded` attributes on interactive controls, `tabular-nums` on all numeric metrics, and zero horizontal overflow.
