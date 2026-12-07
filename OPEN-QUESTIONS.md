# Open questions

Parked work and questions for Jasper. Remove an entry once it's done or decided.

## Todo

### Switch search to Spotlight

Parked 2026-12-03. Search walks the tab's folder fresh on every query (`fs:searchRecursive` in `src/main/ipc/fs.ts`): 8 levels deep, 500 results at most, skipping dot names, `node_modules`, `Library` and caches. `content:` reads about 30 text extensions under 2 MB. `kind:` matches part of the extension. Smart folders run the same search.

Plan:

- Run `mdfind -onlyin <folder> <query>`, cap the results and stat each path into a `FileEntry`.
- `name:` → `kMDItemFSName == "*word*"cd` per word, joined with `&&` / `||`, `!=` for `-word`. Spotlight has no regex, so `/regex/` keeps the folder walk.
- `content:` → `kMDItemTextContent == "word*"cdw`. This finds text in PDFs and Office files too.
- `kind:` → groups through `kMDItemContentTypeTree` (image, movie, audio, PDF, archive, source code…), otherwise an extension match. Give `kind:` a suggestion list like the one `size:` has.
- `size:` → `kMDItemFSSize` ranges, folders left out.

Catch: Spotlight only finds what it has indexed. Folders excluded from Spotlight and some external drives won't show up.

### Drag and drop gaps

Left out of the restyle (2026-12-03). Dragging out and dropping onto a folder work in Icons and List only. Missing:

- Dragging from Columns and Gallery.
- Dropping onto the list's empty space (into the folder you're in), including files from Finder.
- Dropping onto a sidebar folder or a tab.
- ⌥ to copy instead of move on drop.

## Questions

- **Recent searches while typing:** should `name:` and `content:` suggest your recent searches of that type that start with what you've typed?
- **Favorites vs the tab row:** the tab buttons' centre sits about 4px below the "Favorites" caption's centre. Line them up?
- **Gallery:** which level should the big picture sit on?
- **Card edges:** a card's edge comes out in a slightly different shade over different fills (Nova's card rule). Leave it?
- **Updater:** it still downloads an update by itself and installs it on quit. Nova says a check isn't consent. Change that before the next release?
- **Red fill button:** Empty Trash's confirm uses `DANGER_FILL_BUTTON`, which lives in NovaFinder only. Add it to Nova?

## Bugs found, not fixed

- An empty folder's preview keeps showing the last file you previewed.
- Get info calls a .txt file "TXT document"; the preview calls it "Plain text".
