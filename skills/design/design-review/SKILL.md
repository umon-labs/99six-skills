---
name: design-review
description: "Use when reviewing, polishing or shipping the design of anything built for a screen (a site, a page, a landing page, an app screen, a component, a mock, a share picture) and before showing the user a design. Triggers on \"design review\", \"review the design\", \"de-slop the design\", \"unslop\", \"polish\", \"does this look AI-made\", \"design hacks\", and at design-craft step 7. Runs scripts/design-check.mjs on the real page: 101 points measured in code (radius, borders, colour and contrast, type, icons, spacing, overlap, hit areas, and AI tells like pills, eyebrows, section numbers, stray mono, gradient grounds, stock headlines) and, by really hovering, pressing, tapping, typing and slowing the network, the motion points (icon swaps, interruptible and shared transitions, views that grow out of what was tapped and shrink back, stagger, optimistic updates, loading states). scripts/prove.mjs shows every point failing a broken page and passing a good one. A FAIL is blocking. The user adds review points over time; each gets an id, a test and a why."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Design review: de-slop the design with code

Al, 17 Nov 2026: "just like the no-slop checker checks the wording with code, build one for reviewing sites that's
code-based as well, so we can de-slop the design of things we build with AI." Every point below has a test in
`scripts/design-check.mjs` that runs on the real page. LOOK now only means a test hit an error on that page.

## Where this sits

The order of Al's design skills, and how they hand over to each other, is kept in ONE place: `~/.claude/agents/SirDesignsalot.md`.
This is the last gate, after the build. An app screen also has to pass `one-stage`'s own check (nothing scrolls,
nothing cut off), which this script does not measure.

## A native app is reviewed too, by another method

Al, 16 Dec 2026, when told the script only measures web pages: "it can still follow the principles, by a different
method". The points are principles; the script is one way to measure them. For a Mac or phone app view:

1. **Draw the view with the app itself** on made-up data, at its smallest and usual size, in every state (closed,
   hovered, one thing opened, empty, full, a long name). Put it on its real ground. Look at it at full size.
2. **Go through the points that do not need a browser**, and name each one you checked in the report:
   DR1 (corners inside corners), DR2, DR3, DR5, DR8, DR17 and DR49 (size of and room between things you press),
   DR22, DR23, DR28, DR30, DR34 and DR40 (does it look pressable, does it answer a press or the pointer), DR37,
   DR45, DR47 (nothing overlaps), DR48 (nothing cut off), DR50, DR52, DR57, DR68-DR99 (the AI tells), DR80
   (contrast, read from the picture's pixels), DR100 (grows out, shrinks back: film it or read the transition).
3. **Measure what code can measure** in the app's own tests: sizes, gaps and track widths from the layout
   functions, contrast from the two colours, that a full state still fits its box. A point with a test stays fixed.
4. **Say what was judged by eye and what nobody tried by hand.** A still picture cannot show hover, press or timing.

First found this way: a 1 pt "now" line wider than its bar, lying across a block's rounded corners (DR47), blocks
whose corners were cut by the bar around them (DR1), two texts at 35 % and 55 % white on near-black (DR80).

## Run it

```bash
PLAYWRIGHT_FROM=~/git/99six/tools/capture/package.json \
  node ~/.claude/skills/design-review/scripts/design-check.mjs <url> [--phone] [--json] [--only DR7,DR26]
```

- Run it at both sizes (desktop default, `--phone`). It exits 1 when any measured point fails.
- Read the FAIL lines: each names the element and the numbers. Fix the cause in the page's CSS, rerun.
- `--only` runs just those points (the tap tests are the slow part, about a minute on a big page).
- It's safe on a live site: every request that isn't a GET is dropped, and in DR26 every request after the tap is
  held 2 s and then dropped, so a filled-in form never reaches the server.
- A local file works through a local server (`python3 -m http.server`); `data:` URLs work for quick tests.

## Prove it

```bash
PLAYWRIGHT_FROM=~/git/99six/tools/capture/package.json node ~/.claude/skills/design-review/scripts/prove.mjs [DR7 ...]
```

`proofs/` holds two small pages per point: `<id>-bad.html` breaks the rule, `<id>-good.html` keeps it. prove.mjs
serves them on a free local port and checks each bad page FAILs its point and each good page PASSes it. Exits 1 on
any wrong verdict. Run it after any change to the script. A page with `<!-- phone -->` in it runs at phone size. A point with more than one way to break it has more pages: `<id>-bad-2.html`.

## The points

| Id | Point | Why | How it's checked |
|---|---|---|---|
| DR1 | Concentric radius | a rounded box inside a rounded box looks made when inner radius = outer radius minus the gap; equal radii look stacked and cheap | for each box tucked into its parent's corner (same distance from both edges): visible inner radius within ±35 % (min 4px) of outer minus gap |
| DR2 | Alpha borders | opaque grey borders fight coloured and photo backgrounds; white or black at 10–35 % opacity takes the colour of what's behind | flags opaque borders with no colour (OKLCH chroma < 0.03); accent-coloured borders pass |
| DR3 | OKLCH palettes | options that sit side by side as equals must be equally bright, or one shouts and gets picked (Fastr's sign-up, 17 Nov) | groups of 3+ coloured fills in one row: OKLCH lightness spread ≤ 0.15 |
| DR4 | OKLCH gradients | sRGB gradients between far hues go grey in the middle; `linear-gradient(in oklch, …)` doesn't | flags gradients with two coloured stops > 60° apart and no `in oklch`/`in oklab` |
| DR5 | Matched icon weight | icons drawn with different stroke weights look collected from different sets | line icons' drawn stroke width (scaled to their size; a `non-scaling-stroke` is read as drawn): at most 2 distinct values |
| DR6 | Masked edges | a row that scrolls sideways should fade out at the cut (`mask-image`), not stop hard | flags horizontally scrolling containers without a gradient mask on them or their parent |
| DR7 | Blurred icon swaps | an icon that changes (Copy → Copied, play → pause) should cross-fade with a short blur, not jump | taps each icon button; reads the computed blur every frame for 500 ms; fails when the icon changed with no blur |
| DR8 | Dark-mode depth | on a dark page, shadows vanish; a card is lifted by a lighter surface | flags cards on a dark ground (OKLCH L < 0.4) that carry a shadow but no lighter fill |
| DR9 | Dynamic viewport | `100vh` gets cut by a phone browser's bars; `100svh`/`100dvh` doesn't | flags any `100vh` in the page's CSS |
| DR10 | Multiply blending | a screenshot or sticker with a white or flat background should sit into a photo (`mix-blend-mode: multiply`) where it overlaps one | reads each image's corner pixels; a flat light one lying straight on a photo or video without `multiply`/`darken` fails |
| DR11 | No AI-default fonts | Geist, Space Grotesk, Bricolage Grotesque, Instrument Sans, Instrument Serif (added 18 Nov), JetBrains Mono, Space Mono read as AI-made (Al, 17 Nov). With personality: Apfel Grotezk, Aktiv Grotesk, ABC Favorit, Familjen Grotesk, ABC Monument Grotesk, ABC Oracle. Techy: ABC Diatype Mono, Söhne Mono, GT America Mono, IBM Plex Mono, Commit Mono, Departure Mono. Clean Swiss: ABC Diatype, TWK Lausanne, Switzer, Saans, Areal, Strichpunkt Sans | the first face each text element asks for |
| DR12 | Curly quotes | straight ' and " look machine-typed; use ’ “ ” | straight quotes in visible text outside code |
| DR13 | Underline offset | an underline glued to the letters cuts descenders | underlined text with `text-underline-offset: auto` |
| DR14 | Fluid type | headings scale with the screen, they don't jump at breakpoints | no font-size anywhere uses clamp() or vw, directly or through a custom property it reads |
| DR15 | Auto hyphenation | narrow columns rag badly without it | paragraphs under 340px wide, over 80 characters, without `hyphens: auto` |
| DR16 | Small-caps acronyms | NASA, KPI in a sentence shout | runs of 3+ capitals in a sentence without small caps on their own element |
| DR17 | Big hit areas (Fitts's law) | small targets get missed; 44 x 44 px minimum | every link, button, input and label below 44 x 44 |
| DR18 | Few choices (Hick's and Miller's laws) | more than 7 equal options side by side slows the pick | groups of more than 7 tappable siblings |
| DR19 | Snappy timing (Doherty threshold) | feedback within 400 ms; hover and press under 300 ms | transition durations over 300 ms on tappable elements |
| DR20 | Slow in, slow out | movement eases; linear motion looks mechanical | `linear` transitions on transform |

## Built on 17 Nov evening (each shown failing on a broken page first)

| Id | Point | How it's checked |
|---|---|---|
| DR21 | Kerning | headings with `font-kerning: none` |
| DR22 | Optical centre | an icon alone in a button: the centre of its drawn ink (sampled from the SVG outline) within 5 % of the button's centre |
| DR23 | Tabular numbers | number-only text (scores, times, prices) without `tabular-nums` |
| DR24 | Layout shift | the browser's layout-shift score from first paint; fail over 0.1 |
| DR25 | Tracking | small all-caps text with no letter-spacing; headlines over 48px with positive spacing |
| DR26 | Optimistic update | network slowed through Chrome DevTools (2 s); fills each form and submits: the text around it must change within 300 ms while the request still waits. A spinner alone doesn't count |
| DR27 | x-height | body face's measured x-height under 0.45 em |
| DR28 | Leading | body line-height outside 1.35–1.8; headlines outside 0.8–1.25 |
| DR29 | Origin-aware animation | dialogs, menus, popovers growing from their own centre |
| DR30 | No widows | a heading or paragraph whose last line holds one word |
| DR31 | Safe area | bars fixed to the top or bottom edge with no `safe-area-inset` anywhere |
| DR32 | Stagger | logs when each animation starts (load and one scroll through): 3+ siblings starting in the same frame fail |
| DR33 | Line length | paragraphs over 85 or under 45 characters a line (30 on a phone), counted on the full lines (a paragraph's last line is short by nature) |
| DR34 | Affordance | tappable things without the pointer cursor |
| DR35 | Combobox | a suggestion field with no label or a missing list |
| DR36 | Interruptible animation | taps a toggle, taps again 40 % in; tracks the moving thing every frame: it must turn back at once, with no jump |
| DR37 | One loud action (staging, progressive disclosure) | more than one coloured, filled action on the first screen |
| DR38 | Shared element transitions | taps cards and thumbnails; when the same picture or title shows up bigger, it must travel there (View Transition or animation), not cut |
| DR39 | Reserved bold width | hovers each nav link or tab: its neighbour must not move |
| DR40 | Press feedback (exaggerated feedback, squash and stretch) | presses each button: something must change within 100 ms |
| DR41 | Forgiving input (Postel) | types " Me@Mail.COM " into the email field: must be accepted |
| DR42 | Jakob's law | a home link at top-left |
| DR43 | Frequency of use | a button on the first screen |
| DR44 | Superscript spacing | `sup` that can stretch its line |
| DR45 | Line-clamped titles | titles with a one-line ellipsis instead of a clamp |
| DR46 | Anticipation and follow-through | reads the motion the page really ran: 3+ things move and none overshoots and settles (spring curve or a pose past the end) |
| DR47 | Nothing overlaps (Al: "you are bad at knowing when things overlap") | any two text or tappable boxes overlapping more than 4x4 px |
| DR48 | Nothing cut off | text clipped by its box, text off the screen edge, a page wider than the screen |
| DR49 | Room between tap targets | tappable things side by side or stacked under 8px apart |
| DR50 | Spacing on a scale | over a quarter of padding, margin and gap values off the 4px grid |

## The last by-eye points, made measurable (17 Nov, night)

Rows marked proxy measure something that stands in for the point; the comment in the script says what it can't see.

| Id | Point | Why | How it's checked |
|---|---|---|---|
| DR51 | Text-box trim on buttons and pills | the label looks dropped when the font's spare room sits on one side | the space above the capitals and below the baseline (from the font's metrics) within 2px or 12 % |
| DR52 | Middle truncation for long names | "holiday-photos-amst…" loses the part that tells two files apart | a name (has @ . / _ or a number) cut with an end ellipsis |
| DR53 | Moving in arcs | things in nature travel on curves; a ruler-straight diagonal looks mechanical | the poses of every move over 24px on both axes lying on one straight line |
| DR54 | Pose to pose (proxy) | motion reads as planned when it eases into and out of each key pose | finite animations with 3+ poses that are linear all the way. Loops like spinners are skipped |
| DR55 | Secondary action (proxy) | a second, smaller move (the arrow nudges, the shadow grows) makes the main one feel alive | hovers each button or card with an icon: if it reacts, a child or its shadow must change too |
| DR56 | Solid 3D drawing (proxy) | shadows from two directions break the sense of one lit, solid space | every shadow's offset angle; two more than 45° apart fail |
| DR57 | Overall appeal (proxy) | a made page sticks to a few radii, sizes and colours; slop drifts | over 5 corner radii, 10 font sizes, 6 text colours or 10 fills |
| DR58 | Glows not cut off (Al, 17 Nov: "glows are cut off") | a glow that ends in a straight line looks broken; masks and scrollers clip everything outside their box | each box-shadow (spread + half the blur + offset) must fit inside any clipping parent (overflow, mask-image, clip-path), read before and after one scroll so reveal-on-scroll glows count |
| DR59 | Scale from 0.97 (Al's animation hacks, 17 Nov; hack 2, press feedback, is DR40) | growing from scale(0) looks like a cartoon; things arrive from just under full size | first pose of every animation that ran under scale 0.9 (things over 24px), and `:active` rules shrinking below 0.9 |
| DR60 | Shake on error | a short sideways shake takes the eye to what's wrong | types "not-an-email" (or empties a required field), presses send: some box in the form must move 3px+ sideways within 600 ms. Nothing is sent |
| DR61 | Directional slides | forward slides one way, back the other, so the page has a left and a right | taps Next then Previous (or tab 2 then tab 1): the horizontal moves they start must go opposite ways |
| DR62 | Smooth height: auto | a panel that grows open reads as opening; one that jumps reads as broken | taps each aria-expanded toggle and summary, measures the panel each frame: at least 2 frames between closed and open height |
| DR63 | Transform, not left | left, top and margin redo the layout every frame and stutter; transform doesn't | animations that ran, transitions and @keyframes in the CSS that move left/top/right/bottom/inset/margin |
| DR64 | Instant theme switch | a theme switch that fades every element washes the page through muddy colours | a colour transition on `*` (or `html *`, `body *`), and a theme toggle whose tap fades more than 10 elements |
| DR65 | Tooltip skip delay | the first tooltip waits so a passing mouse doesn't flash it; the next one shows at once | hovers two neighbouring tooltips ([data-tooltip], [data-tip], aria-describedby → role=tooltip): the second must show within 150 ms |
| DR66 | Velocity springs | a flicked thing carries the finger's speed, then settles; stopping dead feels broken | flicks each drag surface (touch-action set) 150px in ~100 ms: over the 50 ms after release it must keep at least a quarter of the speed it had, and never jump |
| DR67 | Rubber banding | past a limit, a drag resists more and more; a hard stop feels like a wall | drags each drag surface 240px both ways: if one way follows the finger, the other must move too (any amount), not 0px |

## "20 tips to unslop AI designs" (Al, 18 Nov)

Al sent the list as a picture. Five tips were already points; the other fifteen are DR68–DR82.

| Tip | Id | Why | How it's checked |
|---|---|---|---|
| 1 Delete filler badges | DR68 (proxy) | a pill over the headline ("New", "AI-powered") is the first thing an AI page adds and says nothing the headline doesn't | a small boxed line of up to 5 words within 64px above an h1 or h2 that can't be tapped. One that links somewhere passes; chips on a card's own h3 are left alone |
| 2 Drop redundant labels | DR69 | a label that repeats what sits under it adds nothing | a short line above a headline made only of the headline's own words ("Pricing" over "Simple pricing"); a field label that says what its placeholder says |
| 3 Unitalicize random words | DR70 | one italic word in a headline is an AI tell | a heading with some words italic and some not. `<cite>` and a boxed tag inside the heading pass |
| 4 Mono only where needed | DR71 | a monospaced face is for code, keys and numbers; on labels and prose it reads as AI-made | text of 3+ letters in a face that measures as monospaced ("iiiiii" as wide as "MMMMMM"), outside code, kbd and pre, and not looking like code or a path |
| 5 Use a design system | DR57, DR50 | (already points) | few radii, sizes and colours; spacing on the 4px grid |
| 6 Show the actual product | DR72 (proxy) | a hero of words on a gradient shows nothing | the first two screens hold a picture, video, canvas, embed or a box named like a mock (phone, device, screen, demo, preview), at least 200 x 150 |
| 7 Enlarge the main feature | DR73 | same-size cards give every feature the same weight, so none is the main one | 3–12 sibling cards with a heading each, in 2+ columns, all one width and none 1.5x taller. Cards that are one link and steps in an `ol` are skipped |
| 8 Group with spacing | DR74 | things that belong together sit closer than things that don't | a heading (h2–h4) with less room above it than below; a field label nearer to what's above than to its own field |
| 9 Make headlines specific | DR75 (proxy) | a headline says what this thing does, in its own words | h1 and h2 against a list of stock phrases ("Seamless", "All-in-one", "The future of") and bare section names ("Features", "How it works"), English and Dutch |
| 10 Emphasize the CTA | DR76 (with DR37, DR43) | the main action has to stand out from what's behind it | the strongest button on the first screen: its fill at 3:1 or more against its ground |
| 11 Add an accent colour | DR77 | a page of only black, white and grey has nothing to lead the eye | some fill, text, border, icon or gradient stop with OKLCH chroma 0.1 or more. Pictures don't count |
| 12 Keep icons consistent | DR78 (with DR5) | line icons next to filled ones look collected from two sets | small SVGs (up to 40px) drawn with strokes only or fills only: 3+ within three levels of one box, at least one of each kind |
| 13 Remove embellishments | DR79 (proxy) | decoration that says nothing | an emoji leading a heading or button, a sparkle or star glyph in one, gradient-filled text. An emoji after the words is voice and passes; glows are DR58's |
| 14 Inner radius = outer − padding | DR1 | (already a point) | |
| 15 Improve text contrast | DR80 | grey on grey can't be read | WCAG AA: 4.5:1, or 3:1 for big text, against the fills behind the text. Read again after the scroll, so text that fades in counts. A pass says how many texts it judged |
| 16 Wrap headlines properly | DR81 (with DR30) | a long line over a stub looks unmade; `text-wrap: balance` fixes it | a headline on 2+ lines whose shortest line is under 40 % of its longest. Its own `<br>` passes |
| 17 Align by eye, not pixels | DR22 | (already a point) | |
| 18 Use tabular nums | DR23 | (already a point) | |
| 19 Add loading states | DR82 (with DR26) | a tap that seems to do nothing gets tapped again | with every request held 2 s, taps up to 5 buttons outside forms: when one starts a fetch, the button must turn busy or disabled, or a spinner, skeleton or new text must show within 400 ms |
| 20 Animate useful feedback | DR40, DR7, DR60 | (already points) | press feedback, icon swaps, shake on error |

The same day the colour reader was fixed for every point that reads a colour: colours written as `oklch()`, `color()`
or `color-mix()` used to be read as near-black. `DR77-good` and `DR80-good` fail under the old reader.

## "20 signs your design is AI slop" (Al, 18 Nov, evening)

Al sent a second list as a picture. Three signs were already points; the other seventeen are DR83–DR99.

| Sign | Id | Why | How it's checked |
|---|---|---|---|
| 1 Tags & pills | DR83 (proxy; with DR68) | small boxed words that can't be tapped pile up on AI pages | a row of 3+ untappable tags in one box, or more than 6 on the page. Filter chips, a marked word in a sentence and tags in a table pass |
| 2 Excessive italics | DR70 | (already a point) | |
| 3 Instrument Serif | DR11 | (joined the list of AI-default faces) | |
| 4 Negative kerning | DR84 | letters squeezed until they touch | letter-spacing tighter than -0.04em on text of 24px and up, tighter than -0.01em below that |
| 5 Over-the-top detailed UI | DR85 (proxy) | a made-up dashboard with labels nobody can read | 12+ texts drawn under 10px (font size times any scale) in one box up to a screen and a half tall |
| 6 Overusing dividers | DR86 | a line between everything means spacing wasn't trusted | rules 60 % of the screen wide (`hr`, a 2px box, a top-only or bottom-only border): 4+ and more than one a screen. A ruled list counts once; tables are skipped |
| 7 Colour shades & opacities | DR87 (with DR57) | white at six opacities is a palette nobody chose | one colour at 5+ different opacities across text, fills and borders |
| 8 Containers with borders | DR88 (with DR2) | a thin line around every card is the generated default | boxes of 120 x 60 or more with a 1–2px border on all sides, controls left out: one inside another, or 6+ on the page |
| 9 Overly detailed diagrams | DR89 (proxy) | a diagram explains one thing | an inline SVG 240px or wider that isn't a chart, with over 12 labels or over 10 arrows |
| 10 Verbose, redundant text | DR90 (proxy; with DR69) | words that say it twice | the line under the h1 over 30 words; a paragraph that is 60 % its heading's own words; one sentence of 6+ words on the page twice |
| 11 Code breadcrumbs | DR91 | code dressing on things that aren't code | short text outside code elements like `// features`, `~/work`, `<Hero />`, `[ 01 ]`, `init()`, a file path |
| 12 Section numbering | DR92 | sections aren't steps | two or more labels like "01", "(02)", "03 / 04", "02 — Pricing", or CSS counters with a leading zero. An ordered list, a table and a clock pass |
| 13 Eyebrows | DR93 (with DR68, DR69) | a small label over every headline | a line of up to 5 words at 60 % of the headline's size or less, right above an h1 or h2: two or more fail, one kicker passes and is named |
| 14 Dithering | DR94 | the retro 1-bit look | three 64 x 64 blocks of each picture and canvas: 4 tones or fewer with a fifth of neighbouring pixels flipping. A box named "dither" fails too |
| 15 ASCII images | DR95 | a picture drawn in characters | a block that keeps line breaks, 3+ lines: 12+ box, block or braille characters, or 60 % signs. Real code passes |
| 16 Squircles | DR96 (proxy) | every feature's icon in an app-icon tile | 3+ boxes of 24–96px, about square, radius 15–45 % of the side (or `corner-shape: squircle`), holding only an icon. Round holders and buttons pass |
| 17 Excessive mono fonts | DR71 | (already a point) | |
| 18 ALL CAPS subtitles | DR97 (with DR25) | small labels in capitals; Al: spaced capitals are a "telltale giveaway" | text under 20px with 6+ letters shown in capitals. Display headlines, buttons, links, nav and table headers are left alone |
| 19 Gradient backgrounds | DR98 (with DR4, DR79) | the purple-to-blue wash | the page or a box 60 % of the screen wide and 300px high with a gradient whose stops are over 0.12 apart in OKLab. One colour shifting, a glow and a scrim over a picture pass |
| 20 Periods in titles | DR99 | a headline isn't a sentence in a paragraph | h1–h4 ending with a full stop, or with a small round filled dot as their last thing. "?", "!", "…" and "Inc." pass |

Chrome reports every corner as `superellipse(n)` (1 is the plain round corner, 2 the squircle): DR96 reads the number.

What no test sees: motion done by JS writing styles every frame (GSAP, rAF) for DR32, DR46, DR53 and DR54;
icons drawn on canvas; whether the page is beautiful rather than just consistent; the contrast of text over a
picture, video or gradient (DR80 judged 93 of 175 texts on Fastr's page at desktop size, 116 of 170 at phone size).

## Grows out, shrinks back (Al, 20 Nov)

Al: "if something has to open from something else, like click a picture to enter the profile, the profile should
grow out, never just pop into view, cause then the viewer has to search for their place again. No motion: grows out
or shrinks into place. Always."

The picture is one example (Al: "this is a design concept I find important"). The concept: nothing on a screen appears
from nowhere or leaves to nowhere. Whatever a tap opens comes out of the tapped thing and goes back into it: a
profile, a detail view, a sheet, a menu, a dialog.

| Id | Point | Why | How it's checked |
|---|---|---|---|
| DR100 | Grows out, shrinks back (with DR29, DR38) | a thing that pops in makes the viewer find their place again; one that grows out of what they tapped, and shrinks back into it, keeps their place for them | taps each button and card and logs the box of everything newly shown every frame (and of each View Transition group): the first box must be under 60 % of the open one and lie on a straight line back to the tapped thing. Then it closes it (Escape, a close button, the toggle) and the same must hold backwards. A menu or popover against its button may start near full size but must still move in and out, never pop. Left alone: a tap that scrolls, accordion panels (DR62), a swap of one thing for the next (tabs, slides), anything under 160 x 100 |

It cannot see a view that opens as a new page load or on hover, or one that shows up later than 800 ms after the tap.
When it finds no way to close a view, only the opening is judged.

### Nothing above the top bar (Al, 1 Dec 2026)

Al, iPhone, dark mode, in an in-app browser whose address bar floats over the page: the end of a sentence and a "Plan
een demo" button showed above the site's menu bar. "This happens a lot when you make sites and builds that are open at
the top." Such a browser lets the page scroll up under its see-through bar but pins `position: fixed` to the line
below it, so a bar at `top: 0` leaves a strip where the page shows. theme-color doesn't help there. The fix that
works everywhere: the bar's ground reaches up past its top edge (`.bar::before { content: ''; position: absolute;
inset-inline: 0; bottom: 100%; height: 100lvh; background: inherit; }`).

| Id | Point | Why | How it's checked |
|---|---|---|---|
| DR101 | Nothing above the top bar | the page's own text and buttons showing above a fixed bar look broken, and a phone's floating address bar shows that strip on every scroll | scrolls down (1.3, 2.3, 3.3 screens) and finds each fixed or sticky bar across the top: it must touch the top edge and have a solid ground of its own. At phone size it then moves the bar down 140px (a status bar plus a floating address bar) and hit-tests nine points in the strip it leaves: each must land on the bar's own opaque ground (a `::before` reaching up, say), never the page. A proxy: Chromium can't draw the real strip. Cannot see: a strip taller than 140px, a bar under 90% of the width |

## Adding a point (Al sends more)

1. Add a row to a table above: next id, the point in Al's words, why, how it's checked.
2. Write `proofs/<id>-bad.html` (breaks it) and `proofs/<id>-good.html` (keeps it). Run prove.mjs: the bad page must FAIL.
3. Add the test to `PAGE`, `ANIM` or `check()` in `scripts/design-check.mjs` and its name to `NAMES`. Return
   `{ verdict, found }`, and say in a comment what it cannot see, and whether it's a proxy.
4. Run `prove.mjs` until every page gives the expected verdict, then run the check on a real page at both sizes.

## Rules

- A FAIL is blocking, like the attention-order check: fix it or say in one line why this page is the exception.
- Measure first, then fix: never change a page to make the check pass without the change being better to look at.
- This sits next to `design-craft` (painting first) and `attention-order` (the words); run all three before Al sees it.
