# Work Posts

Blog-post-style write-ups of projects and experience, one `.mdx` per post. These are
wired into the `work` content collection in `src/content.config.ts`.

The filename (minus `.mdx`) is the slug used in the URL: `chess-rag.mdx` is
`/experience/chess-rag`. Where a piece stands on the Work tree, and its
months, are in `src/data/work.ts`; how to add one is in `docs/places.md`.

## Frontmatter fields

| field | type | notes |
|-------|------|-------|
| `title` | string | post title |
| `blurb` | string | one-liner for the category list |
| `categories` | string[] | any of `ml`, `swe`, `agents`, `data` — a post can appear under several |
| `context` | string? | optional org/date line, e.g. `NeuroTech @ Berkeley · Jan 2026 — Present` |
| `order` | number | sort order within a category (lower first) |
