# NovaFinder Style Guide

NovaFinder follows the Nova Style Guide (`~/Documents/SaaS/Nova/STYLEGUIDE.md`). This file holds only what that guide leaves to the app: NovaFinder's screens, its words, its extra colours, its sign-off and icon, and where it differs from Nova and why. Started 2026-12-02.

Where Nova has no rule for a screen (sidebar, tabs, preview), the section copies the closest one. All sections were checked in the running app in both themes on 2026-12-02.

## Screens

One main window; any number of them (multi-window). Each window:

- **Top bar** across the whole window, the traffic lights at its left.
- **Sidebar** (left, under the top bar).
- **Tab bar** under the top bar.
- **File area** in one of four views: Icons, List, Columns, Gallery.
- **Preview panel** at the right, toggled from the top bar.
- **Status bar** at the bottom.

Over these: Settings, the context menu, the sort and search callouts, dialogs (Get Info, New folder / Rename prompt, Conflict, Batch rename, Open with, iCloud off, Empty Trash), progress and update messages, tooltips.

### Levels

Jasper, 2026-12-02, tabs as buttons 2026-12-03. The top bar, sidebar and tab bar are bars, on `toolbar` as Nova has them. The file area shares that fill and the files sit a step above it.

| Level | Fill | Surfaces |
|---|---|---|
| Deepest | `content` | The Settings page (Nova's Settings) |
| One up | `toolbar` | Top bar, sidebar, tab bar, the file area behind the files (the list header, the space under the last row, each column's ground), preview panel, status bar |
| Top | `elevated` | The files: list rows, column rows, cards in Icons and Gallery. Also controls on the bars, menus, callouts, dialogs, toasts |

- Card picture wells take the file area's fill (`toolbar`).
- File rows hover to `elevated-hover`; a selected row is `bg-accent`.
- Sidebar rows use `toolbar-hover` under the pointer. Tabs are framed buttons on `elevated` and hover to `elevated-hover`.
- Settings keeps Nova's Settings page as written (nav column `toolbar`, page `content`, groups `toolbar`).
- The bottom bar keeps `background`.

### Sidebar

Nova has no sidebar. The closest rule is the Settings nav column, so the sidebar copies it.

- `bg-toolbar`, a `line` edge at its right. Resizable, as today.
- **Groups:** Favorites, Pinned, Smart folders, Recent folders, Locations, Tags. Each caption is a fold (Settings › Folds): a button at the Control rank with a 14px chevron, right closed, down open. Captions lose today's uppercase and letter spacing.
- **Locations** lists the disks Finder shows: Macintosh HD, then each disk mounted under `/Volumes` without `nobrowse`, so macOS's own volumes (Recovery) stay out. Only those other disks have an Eject button; Macintosh HD has none (Jasper, 2026-12-03). The app refuses to eject anything on the startup disk. The Trash row carries Empty Trash: a brush icon, always shown, that darkens under the pointer with no fill. It opens the confirm dialog with its red fill (see Differs); the top bar has no Empty Trash button. While the Trash is empty the button is disabled: `fg-disabled`, no hover, tooltip "Trash is empty". On the selected row it uses `on-accent` at 40%, since `fg-disabled` doesn't show on purple (Jasper, 2026-12-03).
- **Rows:** a list of pages (Buttons and controls): 32px rows, `gap-1`, a 16px Lucide icon in `fg-secondary`, the name at the Control rank. The current place is `bg-accent text-on-accent`.
- **Row actions** (Eject, Remove pin, Remove smart folder): `BARE_ICON_BUTTON`, hidden until the row is under the pointer (Hide or disable: an action on a row that can't keep a fixed column).
- **Tag rows:** the tag's colour as a 14px dot (content colour, see Extra colours), the count right-aligned in `fg-tertiary`, `tabular-nums`.
- **Disk usage** at the bottom: a group box (Settings › Group). The meter copies the slider track: 4px `line-strong`, the used part in `accent`, no knob, no motion.

### Top bar

53px, `bg-toolbar`, `edge-b`, the drag region. It runs across the whole window as in Lumia (Jasper, 2026-12-02): the traffic lights at its left, `pr-5` on the right. No logo, so the first group (Back) starts the gap between unrelated groups (`gap-10`, 40px) after the green light: x 120, `pl-30` (Jasper, 2026-12-02). Nova's x 96 is for the logo.

- **Left:** Back, Forward and Up (one `gap-3` group), then Refresh, New folder and New file (a second group). `ICON_BUTTON`, 16px icons.
- **Middle:** view mode as a segmented control with four icon segments (Icons, List, Columns, Gallery), then Sort (`ICON_BUTTON`, opens a menu callout, on strip while open), then the path field.
- **Path field:** the framed text-field box (`h-8 rounded-lg bg-elevated border-line`). At rest it shows the path as segments at the Control rank, the last one in `fg`; a click turns it into a text field in `fg` with the accent edge. Recents, a tag and a smart folder show their name in the same box.
- **Right:** the search, then the app's own buttons: theme (moon / sun) and Settings. With Settings open, only the theme and Settings buttons stay.
- **Not in the top bar:** Show Hidden Files (⇧⌘.) and Show Preview (⇧⌘P) live in the native menu bar's View menu as checkbox items, ticked for the front window (Jasper, 2026-12-02).
- **Search:** rests as a 32px framed search button and opens only when pressed, or with ⌘F (Jasper, 2026-12-02). Open, it's Nova's search field, sliding to 192px (200ms on its width, off under reduced motion), as in Lumia's wallpaper search. Suggestions open in a menu callout under it once the field has finished sliding, so the callout centres on the whole field (Jasper, 2026-12-03). Each search type has a typed prefix: `name:`, `content:`, `kind:`, `size:`; no prefix searches names (Jasper, 2026-12-03). With nothing typed, or only a prefix, the callout offers the types ("Search by": Name, Content, Kind, Size, each with its prefix on the right) and, when the field is empty, recent searches under them (the term left, its type right). Picking a type puts its prefix in front of what's typed and keeps the field focused; "Filter by size…" keeps the typed text as the size's start. With a term typed: "Search for" with name / content / kind, Filter by size, Save as smart folder. Esc, ×, or a press on the top bar's empty space clears the search and folds it back. The press exits on mouse down and still drags the window if it moves (Jasper, 2026-12-02): a drag region swallows presses, so while the search is open the bar isn't one, and the main process moves the window with the cursor once the press has moved 3px; left empty, it folds back too. A running search keeps it open. The fold measures it closed: opening it only compresses the path field, and nothing folds into More (Jasper, 2026-12-02).
- Groups pushed apart keep `gap-10`. When the path field would drop under 200px, the bar folds, measured, in this order: the Refresh / New folder / New file group, the view switch, Sort. Folded controls go into a More button (`more` icon) in the slot they left: where the Refresh / New folder / New file group sat, right after Back / Forward / Up (Jasper, 2026-12-03), as a menu callout with one section per group and a check on what's on. At the window's 800px minimum everything has folded and the path field ends up narrower than 200px, showing the current folder truncated.

### Tab bar

Nova has no tabs. NovaFinder's tabs are framed buttons like Lumia's (Jasper, 2026-12-03; Nova › Buttons and controls). They replaced the merged browser-style tabs of 2026-12-02.

- A bar under the top bar: `bg-toolbar`, `p-2.5` (Nova › Spacing, bar padding), tabs `gap-3` (related controls), a `line` along its bottom (`edge-b`). 53px, like the top bar.
- **A tab** is `BUTTON`'s look on a div (it holds its own close button): 32px, `rounded-lg`, `bg-elevated border-line`, 12px medium, `elevated-hover` and `fg` under the pointer. Up to 220px, the folder name truncated ("Trash" for the Trash).
- **Current tab:** name in `fg` and the on strip (`OnStrip`: 3px `accent` along the bottom, masked inside the border). Others: name in `fg-secondary`.
- **Close** is a bare 20px × inside the tab, shown on the current tab and under the pointer. Every tab has one, the last tab too.
- **New tab:** an `ICON_BUTTON` with a plus after the tabs.
- Always shown, even with one tab (Jasper, 2026-12-02).
- **No tabs:** closing the last tab (× or ⌘W) leaves the window open with no tabs (Jasper, 2026-12-03). The bar keeps only New tab; the file area shows the empty-state layout: a folder icon, "No tabs open", "Pick a folder in the sidebar or open a new tab." and an accent "New tab" button. The top bar keeps only the theme and Settings, the status bar and preview go, and file shortcuts and File menu commands do nothing; ⌘T and a click in the sidebar open a tab.
- **⌘ opens in a new tab** (Jasper, 2026-12-03): ⌘-click a sidebar row or a path segment, ⌘-double-click a folder in any view. The new tab comes to the front.
- **Removing a smart folder** closes the tabs showing it; if that leaves no tab, one opens at Home instead (Jasper, 2026-12-03).
- **Toasts** appear centred in the tab area: over the tab bar's column, a 32px toast sitting over the tab buttons (10px under the bar, sliding out from under it). With Settings open they centre in the window (Jasper, 2026-12-02).

### File area

- **List view:** see Differs (row height and selection). Column headers at the Meta rank, `fg-secondary`, a `line` edge under them. Name at the List rank in `fg`; date, kind and size at the List rank in `fg-secondary`, `tabular-nums` for date and size. Rows sit on `bg-elevated` (see Levels), no edge of their own; `elevated-hover` under the pointer.
- **Icons view:** Nova cards (Cards, lists and empty states) on `bg-elevated` (see Levels), the icon or thumbnail on a `bg-toolbar` well, `ring-line` that steps to `line-strong` under the pointer, the selection ring when picked, the name at the Item rank under it.
- **Columns view:** columns split by `line`, rows as in List view. The column resize grip shows `line-strong`, then `accent` while dragging; no width change, no motion.
- **Gallery view:** the picture on the file area's `bg-toolbar`, no shadow, `rounded-lg`. Name at the Section rank, details at the Meta rank. The strip below uses cards at thumbnail size.
- **Lines never stack** (Jasper, 2026-12-02). Lines are translucent, so two edges on the same pixel show darker. A line inside a card (the name label's top line) is `edge-t`, stopping 1px short of the card's edge. The current tab covers the strip's line between its side edges instead of drawing a bottom edge of its own. A line keeps one shade along its whole run: draw it over the same fill as the line it joins.
- **Drop target:** a folder under a drag gets the selection ring.
- **Cut files:** shown in `fg-disabled` text with the icon at rest (never opacity).
- **Selection rectangle:** Nova's (`border-accent bg-accent/15`).
- **Empty states:** a 24px `fg-tertiary` icon, 8px above the message at the Caption rank: "Empty folder", "No results", "No recent files".
- **No access:** the empty-state layout, a lock icon, the message "NovaFinder can't open this folder" and a second line at the Body rank: "Give NovaFinder Full Disk Access in System Settings › Privacy & Security, then restart it."

### Preview panel

- A docked side panel: `bg-toolbar`, a `line` edge at its left.
- Metadata rows: label at the Meta rank, value at the List rank in `fg`; paths in the body font (no mono, see Type in Nova).
- Empty state: "Nothing selected".
- Waits: the grey spinner with "Loading preview…". It shows at once; Nova's short delay before a wait shows is not built yet.
- Markdown, code and HTML previews draw the file's content and keep their own type sizes and syntax colours (content colour). Their frame follows the roles.

### Status bar and bottom bar

The status bar sits at the bottom of the content column: `bg-toolbar`, `edge-t`, Meta rank, `tabular-nums`: "24 items", "3 selected (12.4 MB)". Nova's 15px bottom bar with the sign-off runs under it, across the whole window (Jasper, 2026-12-02).

### Settings

A page in place of the file area (Nova › Settings), decided 2026-12-02. The nav column lists General, Appearance, Sidebar, Tags, Shortcuts and Advanced. As in Lumia, every section sits on one scrolling page, centred (`max-w-xl mx-auto`), each under its heading (Jasper, 2026-12-05). A click in the nav jumps to its section with no scroll animation, and the nav marks the section in view. The nav copies Lumia's exactly: `px-3 pt-3`, items with no hover fill, the label in `fg` under the pointer. The gear in the top bar opens it, shows the on state while it's open and closes it (tooltip "Close"). ⌘, from the menu bar opens it too. It takes the whole window under the top bar, sidebar included, as in Lumia (Jasper, 2026-12-02). The top bar then keeps only the theme and the gear, on the right; closing Settings brings back the sidebar and files as they were, with no reload. File shortcuts and the File menu's commands do nothing while Settings is open; the View menu's toggles still work.

### Appearance

Nova's Custom themes, built as in Lumia (Jasper, 2026-12-05). The colour maths sits in `src/shared/theme-colors.ts`, ported from Lumia's `shared/theme-colors.ts`; change it in both apps.

- **Rows:** Show theme button (a toggle; off, the top bar drops the moon / sun and a Choose theme row appears, Light | Dark), Choose accent, then the base of the mode on screen: Choose light base or Choose dark base.
- **Swatches:** Default, Lumia's five presets (Blue, Cyan, Green, Orange, Pink), then Custom. Custom opens Lumia's picker as a callout under the swatch; a drag restyles every window, the release saves. A row off its default gets Reset.
- **Saving:** the picks go to localStorage (`nova-theme-picks`) with the CSS they make (`nova-theme-css`). `index.html` writes that CSS before the first paint, and other windows follow through the storage event. The renderer sends main the window background with the base, so new windows open in it.
- **Roles the picks reach:** NovaFinder's neutrals (`background` to `fg-faint`) and `accent`, `accent-hover`, `accent-text-hover`, `on-accent`. Status colours, tag colours, file-type icons and the tooltip stay fixed.

## Words

- **Things:** file, folder, item (either). Tag, smart folder, pinned folder. Trash with a capital T, like Downloads, Desktop and iCloud Drive. "Path", never "location string".
- **Views:** Icons, List, Columns, Gallery.
- **Sentence case** in NovaFinder's own UI: "Move to Trash", "Get info", "Copy path", "Open in new tab", "Pin to sidebar". The native macOS menu bar keeps Title Case (see Differs).
- **Toasts** (Nova › Words): "Path copied", "Name copied", and every failure as "Couldn't …" with the raw error on line two: "Couldn't move to Trash", "Couldn't rename", "Couldn't paste notes.txt", "Couldn't eject Backup", "Couldn't empty Trash". No `alert()` anywhere.
- **Progress:** "Copying (3 of 8)…" as a progress toast with Cancel; "Stopping…" after Cancel. "Searching…", "Calculating…".
- **Updates:** "Checking for updates…", "Downloading NovaFinder 0.3.1…", "NovaFinder is up to date", "NovaFinder 0.3.1 is ready" with Restart, "Couldn't update NovaFinder".
- **Settings titles** start with a verb: "Open folders in Terminal" (pick the app), "Sort folders first", "Show in sidebar".
- **Status bar:** "15 items, 2 selected (13 bytes)".
- No "successfully", no em dashes, no " · " dividers.

## Extra colours

- **Tag colours** (`TAG_COLORS` in `store/tagStore.ts`, and the user's own tags): content colours, the user's labels, kept raw like Finder's. Written once, in `tagStore.ts` (`fallbackTagHex` covers a tag id with no definition left).
- **File-type icons:** on Windows, the icons Windows itself shows, for the user's own default apps. On a Mac, content colours, drawn flat (see Differs). One set for both themes; the folder blue is a raw content colour, not the accent.
- **Git status tags** on list rows (Badges and tags › Status tags, a pill per tag): Modified `warning`, Added `success`, Deleted `danger`, Renamed and Untracked `fg-secondary` on `hover-overlay` (so they still show on an `elevated` row). No new roles.
- **Syntax highlighting** in previews: content colours, one set per theme, as today.

## Sign-off, icon and logo

- **Sign-off:** "Made with love by devs in Hanoi and a pixel pusher in Berlin", the same line as Lumia's (Jasper, 2026-12-02).
- **App icon:** in the works in another session. Today `assets/icon.png`, a white four-point mark on a purple-to-pink gradient tile, raster only. The tile colour and logo SVG land here once that work is done.
- **Logo in the top bar:** none (see Differs).

## Differs from Nova

| NovaFinder does | Nova says | Why |
|---|---|---|
| No logo or app name in the top bar (Jasper, 2026-12-02) | Logo and name at the Logo rank | No room left of the path field; Finder shows none. |
| List rows 28px (`h-7`), no row edge, rows touch (Jasper, 2026-12-02) | List rows 52px, `rounded-lg`, own edge, `gap-2` | A folder holds hundreds of files; 52px shows a third as many. 28px copies Nova's menu row. |
| A selected list row is `bg-accent text-on-accent` (Jasper, 2026-12-02) | Selected rows get the inset selection ring | Multi-select runs of rows read as one block, like Finder and like Nova's list of pages. Cards in Icons view keep the ring. |
| Status bar with counts above the bottom bar (Jasper, 2026-12-02) | Bottom bar holds only the sign-off | A file manager needs item counts and selection size at a glance. |
| The native menu bar keeps Title Case | Sentence case | macOS writes menu bar items in Title Case; native manners. |
| First launch takes the Mac's appearance and saves it; from then on the moon / sun keeps the user's last pick. No System mode (Jasper, 2026-12-02) | Two states, start dark | Same as Lumia (`resolveFirstLaunchTheme`). A new user on a light Mac doesn't open to a dark window. |
| Empty Trash's confirm button is a red fill (`DANGER_FILL_BUTTON`, NovaFinder's `button-classes.ts`) | Deletes rest grey; red at rest once the user has picked what goes. No shared class for a red fill | The user already clicked Empty Trash once. Nova needs the class; until it has one, it lives here. |
| The updater still downloads an update on its own and installs it on quit, as before | A check isn't consent | Changing what the updater does is out of scope for a restyle (keep behaviour). Raise before the next release. |
| The conflict dialog ignores a click on the scrim (`Dialog scrimCancels={false}`) | A click on the scrim cancels | It never took one; a stray click would cancel a paste. |
| The files (list rows, column rows, cards) sit on `elevated`, above the bars' level, though they scroll (Jasper, 2026-12-02) | What scrolls never sits higher than the bar above it | The files stand a step above the file area, which is now `toolbar`; the only step left is `elevated`. |
| On a Mac, file-type icons keep their colours, drawn flat: solid shapes, no gradients or highlights (Jasper, 2026-12-02) | Raw colour only for content; no gradients | An icon stands for the user's file, so it counts as content. Colour lets you spot a folder or a PDF at a glance. |
| Show Hidden Files (⇧⌘.) and Show Preview (⇧⌘P) stay in the View menu as checkbox items, per window and not saved (Jasper, 2026-12-02) | All of an app's settings live on the Settings page | They're view toggles for the front window, like Finder's, not settings that persist. A Settings row would apply to every window. |
