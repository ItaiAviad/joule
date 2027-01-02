# UI rules: reuse, don't reinvent

Read this before any change of the interface. For one part, `grep -i <word> docs/UI.md` is enough.

| Need | Use |
|---|---|
| Any modal, form or picker | `ui/BottomSheet` (`footer` for the submit button; handles keyboard, back button, stacking). The WebView does not know of the keyboard (`MainActivity`): only the sheet makes room for it |
| Pick one of a few options, tabs | `ui/Segmented` (selected fill covers the whole segment, no inner padding; `onHold` for more: preferences in Add food, a new item on the Recipes page; a finger that stays selects at once, before it lifts, and a scroll gives the choice back) |
| Save a sheet | `ui/SubmitButton` in the sheet `footer` (icon-only check; `children` only when the text carries a number). One per sheet, and what it will save stands above it in the footer (Copy from). A new food from Add food opens its amount next, as a tap on a food does |
| Icon-only button (preferences, add, arrows, reset) | `ui/IconButton` (`active` for on/off) |
| List that rows are added to or deleted from | `ui/AnimatedRows` + `AnimatedRow` (transforms only; never animate height) |
| Heading above a group | `section-label` class |
| Any text field | `ui/TextField` (`optional` for the hint; Hebrew starts at the right edge) |
| Any number field | `ui/NumberField` (name inside), `ui/NumberInput` (no style); never `type="number"`. `max` stops a digit too many: set it so that the number fits, far above real use |
| Count that changes on tap, with text beside it | `ui/SteadyNumber`: the width of its maximum, so nothing moves from 9 to 10 |
| Key numbers, calculation | `ui/StatTile`, `ui/Formula` |
| When a button acts | **While the finger is down:** a choice that can be taken back (`hooks/usePressNow`; in `Segmented`, `ToggleRow`, `log/HourHeader`, the week strip; `hooks/useSelection` for foods), and any button where nothing scrolls (`ui/QuickButton`, `quick` of `IconButton`: header, camera, pickers, selection bar). **On the release:** save, delete, copy, Undo, and all that opens something from a page, list or form that scrolls |
| Tap and hold on one element | `hooks/useLongPress` (hold pins a nutrient); its motion is `hooks/holdMotion`, for every hold; a `data-hold-glow` inside comes up to the violet of the main buttons until the hold is done: no light edge, no glow and no gap around it. Every hold vibrates at that moment. A hold or swipe that opens something calls `endPress()` of `ui/tapRescue`, or the rest of the touch takes the focus |
| Target of a nutrient | `nutrients/TargetField`, in the nutrient's popup only |
| Row on the More page | `settings/SettingsRow` |
| Nutrient name, unit, section, target | `core/nutrientsCatalog.ts` (`nutrientTarget` = the user's number, else the reference); never list nutrients again |
| Delete / copy / edit in a sheet | `ui/FooterIconButton` beside the submit button (destructive left, others right), never in the header |
| Amount + unit, portion text | `food/PortionField` with `portionUnits` / `portionText` in `core/portions.ts` (keeps the last unit) |
| Any food in any list (log, search, recipes, copy) | `food/FoodLine` in a `glass-tile rounded-2xl px-3 py-2.5`, as wide as the page or sheet. Name on the whole first line, behind it in gray the brand and nothing else, in lists and popups (`foodDetail`, `entryDetail`; `nameHe` is for the search only); `food/FoodRow` adds the taps and swipes. The portion is `portionShort`: "cup" or "180g", never both |
| kcal P C F columns (rows, hour totals), loose letters | `MacroColumns`, `MacroLetters` in `ui/MacroLine`: whole numbers only |
| Foods of a day under their hours (Log, Copy from) | `log/HourHeader` + `log/LogRow`, with `logsOfDay` and `groupByHour` in `core/nutrition.ts`. The hour selects its foods and is violet when all of them are |
| Hold to select or drag a log row, bar in place of the nav | `hooks/useHoldDrag` + `log/SelectionBar`, `log/BottomDock` |
| Swipe actions on a row | `ui/SwipeRow`: default `reveal`; `commit` only for non-destructive actions |
| Any on/off (never "On"/"Off" text), dropdown, date, hour | `ui/ToggleRow`, `ui/FloatingSelect`, `ui/DatePickerRow` (no day arrows; `compact` for half a row, `dateOnly` beside a button that says "Yesterday"; every date shows its year only when it is not this year: `formatDay` with `otherYear`, or `formatCompactDateLabel`), `ui/TimeSlotPicker` |
| Progress, calories, trend line | `ui/MacroBar` / `ui/ProgressTrack`, `ui/CalorieSummary` |
| List over ~30 rows | `ui/IncrementalList` |
| Any camera screen, shutter and library buttons, barcode reading | `food/CameraSheet`, `food/CaptureBar` + `hooks/useCamera`, `hooks/useBarcodeReader` |
| Options that open in place on a sheet (table header, hold on Frequent) | `ui/Reveal`: what is below glides down and uncovers them; it needs a background and `will-change-transform` |
| Anything that floats over a sheet (menu, calendar) | `ui/Popover` (never `absolute` inside a sheet) |
| Focus a field when a sheet opens | `hooks/useFocusOnOpen` |
| Open a camera stream (main back camera, flashlight) | `hooks/openCamera` |
| Read a label from the live picture | `hooks/useLabelReader` |
| kcal and macros of one portion | `MacroPreview` in `ui/MacroPreview` |
| Typing nutrients (food form, quick add) | `MacroFields` in `ui/MacroPreview` (the same four tiles), then `nutrients/NutrientFields`, with the values of `core/nutrientForm.ts`. Above them: the amount, then date and hour |
| List of nutrients (food popup, day, food form) | `nutrients/NutrientSections`: one card, always open, only what is reported. Every row is a `NUTRIENT_ROW` with a `NutrientLine`, so height and font are the same to read and to type. `ui/ShowAllButton` only in the day's sheet, where targets are set |
| Order of foods by hour and day of the week | `RankingMoment` in `providers/registry.ts` (the hour and day that is logged, not now). The user picks Frequent (always by hour and day) or Recent (last logged first) with `foodOrder`; the tab has that name, the search always uses Frequent |
| Two panes of a sheet, swiped like the pages | `hooks/usePaneSwipe` (rows keep the side they have an action on); the gesture is `hooks/sideDrag`, as for the pages |
| Close what was opened inside a sheet | `hooks/useOnSheetClosed` |
| Targets of the selected day | `useDayTargets` (old days keep old targets, `core/targets.ts`) |

- **Same place, same look:** the user finds things by habit. A control keeps its place, size and color on every page and sheet; pages and sheets share one ground (`bg-canvas`) and one side margin (`px-3.5`).
- **Surfaces:** `surface-card`, `glass-tile[-coral/sky/emerald/amber/violet]`. **Controls:** `glass-btn`, `glass-btn-rose` (destructive), `glass-input`, `glass-accent-violet` (primary), `glass-pill-violet` (selected). All in `src/index.css`.
- **Day totals:** calories and macros use `ui/MacroTiles`, always with their glossy color tints, and a tap opens `NutrientBreakdownSheet`. Expanders use one `ChevronDown` that rotates. Lists delete by swipe, not with a bin on each row.
- **Color:** calories blue, protein coral, carbs green, fat yellow, fiber orchid. Macro and accent colors come from `APP_CONFIG.theme.accents`; the deep violet of `glass-accent-violet` / `bg-accent` is the only interactive accent. Over-target values keep their own color (full bar, "+8" label); never turn them red.
- **Type:** Inter (Latin) + Heebo (Hebrew), bundled in `src/fonts.css`; never load fonts from a CDN. Letter spacing follows font size through one rule in `src/index.css`, and `uppercase` labels get wider spacing from it: never add `tracking-tight`. Repeated numeric rows use fixed-width cells so columns align.
- **Shape:** `rounded-xl` controls, `rounded-2xl` cards and submit buttons. Numbers use `tabular`; decimals only where they say something: macros and kcal in rows are whole; `displayAmount` (nutrient chips), `totalAmount` (nutrients of a day) and `preciseAmount` (one food, to compare with its package) hold the rules.
- **Accent classes:** `accent`, `accent-soft`, `accent-pale`, `accent-light` (e.g. `text-accent-soft`) are set once in `@theme` in `src/index.css`; never write their hex in a class.
- **Sheet titles:** only for content (a food name), never to repeat the button that opened the sheet. Title and subtitle share one line when they fit; long names wrap, never cut.
- **Screen bottom:** the page lies behind the system bar. Use `var(--safe-bottom)`, never `env()`, and let the background reach the edge.
- **Motion:** animate only `transform`/`opacity`. Nothing may move while hidden: sheets stay mounted, and one hidden endless animation keeps the processor busy all day. Reuse the keyframes in `src/index.css` (`animate-popover-in`); no per-frame JS. Gesture releases continue at finger speed (`flingExit` in `src/core/motion.ts`).
- **UI text:** ASD-STE100 style: simple words, active voice, present tense, one idea per sentence. `ToggleRow` hints are one short phrase (max 8 words); omit a hint that only repeats the label.
- **No redundant controls:** no ✕, back arrows, "Open…" links or close-only Done buttons. Sheets close by swipe (from anywhere while the body is at its top), backdrop tap or system back; settings save on tap. Pages use the nav bar and system back.
- **Page actions:** go in the `DateHeader` `actions` group beside the month, not in a row on the page.
- **Toasts:** 1-3 words, no food names or codes ("Logged", "Offline"). Use one only when the screen does not already show the result, or to offer Undo. A tap on the message dismisses it; only the Undo button undoes. Every save, edit and delete of a record shows one with Undo ("Logged", "Updated", "Saved", "Deleted") through `store/logActions.ts` or `store/recordActions.ts`.
- **Preferences:** rarely changed options go in the page's preferences sheet only, never also as a button on the page. Add food opens its own by a hold on Frequent / My Foods.
- **Camera:** nothing with `backdrop-filter` over a live picture; `hooks/steadyExposure` sets the exposure of every camera screen itself (never longer than one picture), so it keeps 30 pictures a second from the first one; readers rest as long as they work.
- **Haptics:** only real moments vibrate: `success()` on save/log, `delete()` on removal, `scan()` on a read code, `pick()` on hold, `tick()` on a drag step. `tap()` is silent on purpose.
- **Undo:** every delete, copy and move offers Undo. Log entries go through `store/logActions.ts`; other records call `showUndo`.
- **Page scroll:** use `pageScroller()` / `pageViewport()` from `hooks/pageScroller`, never `window` (the desktop web app scrolls inside a phone frame). When layout shifts, change it at once and use `glideFrom` from `hooks/glide`.
- **Smooth commits:** close a sheet first, then write to the store in `afterSheetExit`. Read the store with `useStorePick`; heavy hidden pages use `useSettledStore`.
- **Languages:** `dir="auto"` on food names and other text of the user (Hebrew in an English interface).
