# Oso Blanco v2 — design system

North European editorial: a pure white page, one grotesk (Geist) in few sizes, small meta text set in columns, hairline rules, and images edge to edge with tight gutters. The only colour comes from the work and from the bear painting.

## Tokens (`site.css :root`)

| Group | Token | Value | Use |
|---|---|---|---|
| Colour | `--paper` | #ffffff | Page background |
| | `--paper-2` | #f2f2f2 | Image placeholders, raised surfaces |
| | `--ink` / `--ink-2` / `--ink-3` | #121315 / #5d6064 / #a4a6a8 | Text: primary, secondary, inactive |
| | `--line` | ink at 12% | 1px rules |
| | `--navy` / `--cream` | #1b2740 / #ece6da | From the painting; accents only |
| Type | `--t-display` | 56–120px | Index words, contact email |
| | `--t-h2` | 28–40px | Section titles, Grid/List toggles, service names |
| | `--t-h3` | 20–24px | List-view titles |
| | `--t-body` / `--t-meta` | 15px / 12px | Body / meta columns, captions, nav |
| | tracking | −0.045em display, −0.025em headings, 0 meta | |
| Space | `--s1…--s10` | 4, 8, 12, 16, 24, 32, 48, 64, 96, 144 | 4px base |
| | `--margin` | 40px (20px phone) | Page edge |
| | `--gap` | 4px | Between images |
| Motion | `--ease`, `--fast`, `--slow` | out-expo, 0.25s, 0.6s | Hover, nav slide |

## Components

| Component | Notes | States |
|---|---|---|
| **Split landing** | 50/50: painting panel (bear centred, brush interaction) left; index right with top meta bar, numbered display list, footer meta. Stacks on phones (painting first). | — |
| **Index list** | Numbered rows of display words between hairlines. | Hover: other rows fade to `--ink-3`, arrow slides in. Keyboard focus mirrors hover. |
| **Pill nav** | Fixed, frosted, centred. Hidden on the landing, slides in after it scrolls away. | Current section highlighted. |
| **Toggle (Grid / List)** | h2-size words; `aria-pressed`. | Active `--ink`, inactive `--ink-3`. |
| **Filter column** | Meta-size label + vertical options, like the references. `aria-pressed`. | Active `--ink`, inactive `--ink-3`. |
| **Work card** | 4:5 image, 4px gutters, 4 columns (2 on phone). Caption: title left, service right. | Hover: image scales 3.5% slowly. |
| **Work row (list view)** | No., title, service, client, year between hairlines; an image preview follows the cursor. | Hover: other rows fade. |

## Rules
- Text over a picture must contrast with the part of the picture it sits on. Captions on media use `case.js`, which samples the picture under each caption and switches it to ink on light areas (white is the default for dark ones). Never place fixed white text on media without this check or a scrim.
- The logo sits top centre on every inner page and always links home.
- One typeface, three weights at most; hierarchy comes from size and grey, never colour.
- Meta text is always 12px and sits in grid columns.
- No shadows and no rounded corners except the pill nav.
- Respect `prefers-reduced-motion`.

## About section
Order: tagline (display size) → statement (h2, starts on the story column) → origin row (5fr image 4:5 / 7fr name story) → approach (three columns, 1px ink rule on top, number, h3, grey body) → facts strip (meta `dl`, 3 columns on the approach columns, 2 on phone).

## Alignment
- Services: lead line and short intro (8fr / 4fr); "What we offer", four columns that are always visible; "Where it helps", four client questions, one open at a time, beside the film (2:3). On phone the offer is two columns and the film comes last.
- Service names are the same everywhere: Branding, Images & Film, Websites, AI Tools & Training.
- About: 5fr / 7fr split; the statement starts on the name-story column.
- Landing topbar and foot use the same three-part grid (1fr auto 1fr): left item, true centre, right item. The Hong Kong clock sits exactly under "Creative · Digital · AI".
Copy rules: tagline "Design. Create. Amplify." with full stops; no founder name or photo, no founding year, no client list until there are real ones.

## Motion
- One rule everywhere (`motion.js`): pieces arrive 20px from the left while fading in (0.7s, neighbours 70ms apart) and pages leave 20px to the right (0.45s). Scrolling glides with Lenis (`vendor/`, MIT).
- Cursor: the normal pointer stays. A 1px line trails it and settles under anything clickable. It never crosses a picture, and nothing on hover changes a picture.
- The paint brush on the landing painting is separate and unchanged. Phones get the arrivals and page changes, no line, native scroll. Reduced motion switches everything off.
- New sections: add their selector to `PIECES`.
