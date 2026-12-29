# The Magic Blade: the official site

The page about the game, at `/themagicblade/`. The game itself lives in its own private repository, and **none of its code comes here**: what is in
this folder is pictures and film made in its engine, outlines traced for print, and a page to show them.

It is a website and not an app. There is no service worker, nothing is installed, nothing is stored and nothing is sent.

| File | What it is |
|------|------------|
| [`index.html`](index.html) | the page |
| [`css/site.css`](css/site.css) | how it looks |
| [`js/pages.js`](js/pages.js) | what it shows: the elements, the book's pages, the Blades, the cities, the beasts, the pictures |
| [`js/site.js`](js/site.js) | how it moves: inking circles, turning pages, choosing a Blade or a city, the viewer |
| [`tools/validate.js`](tools/validate.js) | `node themagicblade/tools/validate.js`: run it before committing |

**The logo** is modelled and lit, not drawn. It is kept in three layers of one size (`logo-ring`, `logo-sword`, `logo-words`) so that the front page can
drive the sword through the ring; `logo.webp` is all three together and `emblem.webp` is it without the name.

**The two travellers** stand at the same height. He is the game's figure as it comes; she is the same figure with longer legs and a smaller head.

**To add a picture**: `assets/img/shot-<id>.webp` (1920 by 1080) and `shot-<id>-small.webp` (720 by 405), and a line in `shots` in `js/pages.js`.

Type: Cinzel and Alegreya (SIL OFL). Leather and paper are the game's own, baked from CC0 scans. The teaser's music is played on VSCO 2 CE (CC0).
