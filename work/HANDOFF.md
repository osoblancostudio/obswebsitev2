# Handoff spec: Case study — Treasure Jewellery

## Overview
The first project page on the Oso Blanco v2 site. Visitors arrive from **Selected Works** on the home page. The page has to show five AI images (ruby ring, necklace set, sapphire ring, sapphire necklace, the same necklace worn) and one AI film (ring unfolding into a bangle, 9:16), and tell the story behind them.

Layout: **A. Editorial** (`treasure-a.html`), chosen. A long scroll: title and facts, then two rows on the same three columns (necklace, film, sapphire ring; the idea, sapphire necklace, the necklace worn), the ruby still beside the film it became (both at native size, never enlarged), credits, and a link back to all works. Two other concepts (B. Unfold, a scroll-scrubbed film; C. Gallery wall) were explored and removed; they remain in the git history.

The text in "The idea" is a first draft to check with the client.

## Layout
- **Grid:** 12 columns. Page edge `--margin` (40px; 20px under 900px). Media gutters `--gap` (4px).
- **Sticky top bar** (all concepts): `← Works` | logo (30px high, black, links to the home page) | `Next project →`, meta size, white at 86% with a blur.
- **Facts block:** a `<dl>` in 4 columns (Client, Services, Year, Deliverables). Deliverables name the kinds of work, never quantities. 2 columns on phones.
- **Media:** stills and film are 9:16 originals.
  - A: triptych 9:16, still-and-film pair 9:16 (max 92svh). Never scale the 720px film beyond its own width on a 1x screen.
  - B: film panel 100svh, `object-fit: cover`.
  - C: panels at `calc(100svh − 170px)`, minimum 520px.

## Design tokens used
| Token | Value | Usage |
|---|---|---|
| `--paper` | #ffffff | Page |
| `--paper-2` | #f2f2f2 | Media placeholder while loading |
| `--ink` / `--ink-2` / `--ink-3` | #121315 / #5d6064 / #a4a6a8 | Text; fact labels use `--ink-3` |
| `--line` | ink 12% | Chapter and section rules |
| `--t-display` | 56–120px | Page title, next-project link |
| `--t-h2` / `--t-h3` | 28–40 / 20–24px | Chapter heads, panel titles / lede |
| `--t-meta` | 12px | Bar, facts, captions, tags |
| `--s5…--s9` | 24–96px | Section spacing (`--s9` between sections) |
| `--ease`, `--fast`, `--slow` | out-expo, 0.25 s, 0.6 s | All transitions |
| Film panel fill (B) | #3a0b14 | Shows behind the film before it loads |

## Components
| Component | Variant | Props / content | Notes |
|---|---|---|---|
| Top bar | — | back link, next link | Sticky in all three concepts |
| Title block | stacked (A, B) / one line (C) | title, eyebrow "Case study 01" | Wraps to two lines on purpose in A and B |
| Facts | 4-col | 4 `dt`/`dd` pairs | Maximum 3 lines per `dd` |
| Media tile | image / looping video | src, poster, alt, tag | Video: `autoplay muted loop playsinline` |
| Scrub film (B) | — | all-keyframe video, chapters | See interactions |
| Panel (C) | open / folded | media, number, vertical label, info line | `role="tab"`, `aria-selected` |
| Next project | — | title | Display size, hover to `--ink-2` |

## States and interactions
| Element | State | Behaviour |
|---|---|---|
| Media tile | Loading | `--paper-2` fill, then the poster frame |
| Looping film (A, C) | Default | Plays muted on loop. Pauses when the panel folds (C) |
| Scrub film (B) | Scroll | Progress = story scroll ÷ (story height − viewport). It is eased (×0.12 per frame), and the next seek starts only when the last one has landed (`!video.seeking`) |
| Scrub HUD (B) | Scroll | State label Ring, Unfolding or Bangle (thresholds 0.33 and 0.75), timecode, a 1px progress line |
| Chapter (B) | In view | The chapter crossing mid-screen goes to opacity 1; the others stay at 0.25 (`--slow`) |
| Panel (C) | Hover (folded) | Pointer cursor |
| Panel (C) | Click, Enter or Space | Opens: flex-grow 1 → 3.6 over 0.9 s. Folded panels desaturate and zoom 4%. The info line fades in after 0.3 s |
| Links | Hover | Colour to `--ink-2` |

## Responsive behaviour
| Breakpoint | Changes |
|---|---|
| Desktop (>900px) | As described |
| Phone (≤900px) | A: triptych and pair stack into one column. B: film becomes a 70svh pinned block above the chapters, each chapter at least 70svh. C: panels stack vertically, folded at 22svh, open at 70svh, labels set horizontal |

## Edge cases
- **Slow connection:** posters (`poster-ring.jpg`, `poster-bangle.jpg`) show straight away. The scrub file is 8.3 MB because every frame is a keyframe, so a fast seek can briefly show the previous frame.
- **Video can't play:** the poster stays, and the page reads fine without motion.
- **Seeking needs byte-range requests:** GitHub Pages supports them. A local preview server must too, or the scrub (B) won't move.
- **Long titles:** in A and B the title can wrap to 3 lines; in C it is one line, so keep titles under about 22 characters.
- **More pieces:** C works for 3–5 panels. A takes extra pairs. B takes extra chapters, but only one film.

## Animation and motion
| Element | Trigger | Animation | Duration | Easing |
|---|---|---|---|---|
| Panel (C) | Select | flex-grow 1 → 3.6 | 900 ms | `--ease` |
| Panel media (C) | Fold | saturate 0.6, brightness 0.8, scale 1.04 | 900 / 1200 ms | `--ease` |
| Panel info (C) | Open | fade and rise 8px | 500 ms, 300 ms delay | default |
| Chapter (B) | Mid-screen | opacity 0.25 → 1 | 600 ms | `--ease` |
| Scrub (B) | Scroll | currentTime follows eased progress | continuous | lerp 0.12 |
| All | `prefers-reduced-motion` | Transitions off (site.css) | — | — |

The B scrub and the looping films should also stop for reduced-motion users. That isn't wired yet.

## Accessibility
- **Focus order:** top bar → title and facts → media → text → credits → next project.
- **Text alternatives:** every still has alt text. Films have `aria-label`s that describe the action ("a ruby and diamond ring unfolds into a bangle").
- **C:** the panels form a `tablist` with `role="tab"`, `tabindex="0"`, Enter or Space to open, and `aria-selected` on the open one. Add `aria-controls` once real captions are written.
- **Films are muted** and have no sound, so no captions are needed. If a version with sound is added, it needs a visible play/pause control.
- **Contrast:** captions on media read the picture underneath them (`case.js`) and turn black on light areas, e.g. "Still 02" on the white sapphire shot. C also has a soft gradient behind its labels. Fact labels in `--ink-3` are decorative; the values carry the meaning.

## Mika (`mika.html`)
Order: title and facts; contours, film, box on water (9:16); the brief; wordmark and letter (4:5); the idea with Body, Soul, Skin; tagline, flow lines, monogram (4:5); the packaging on white (1:1, cut from the packshot sheet); the campaign (2:3); credits; next project.
The film starts silent with a sound button. The back of the box is left out on purpose: its text is placeholder copy.
