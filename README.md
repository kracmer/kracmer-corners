# Kracmer Corners

A quiet picture puzzle for one player, with colour-matching corners.

A picture is cut into identical square tiles, shuffled and turned at random. Put it
back together. The tiles have no interlocking tabs, so any tile can go anywhere and
each one can be turned into four positions — which would make searching by picture
alone needlessly hard. That is why every tile carries a coloured mark in each corner:
wherever four tiles meet, all four must show the same colour at that point, and the
four quarter-circles add up to one full circle.

The corners are a hint, not the goal. There is exactly one correct answer — the one
that recreates the original picture. That is what makes the game work even where the
picture is largely plain: sky, grass, a wall.

## Play it

Open `index.html` in a browser. That is all — there is no build step, no server, no
package to install and no network request of any kind. It works from a local folder,
from a USB stick or from any static host such as GitHub Pages.

Phone, tablet and computer are all supported: drag with a finger or the mouse, or tap
the tile and then tap the square.

The full rules are in [`rules.html`](rules.html), and the game's own Help window covers
the basics.

## What is in here

| File | What it is |
| --- | --- |
| `index.html` | the game page |
| `game.js` | all the game logic — board generator, tiles, dragging, the drawn pictures |
| `style.css` | the whole appearance |
| `rules.html` | the rules and how to play |

Four files and no others — no images, no fonts, no libraries. The five pictures
(Landscape, City, Sea, Balloons, Circles)
are not image files — they are drawn in the browser with canvas, in the aspect ratio of
whatever board you picked, so they are never stretched. You can also play with a photo
of your own; the browser reads it on your device and nothing is uploaded anywhere.

## Notes for anyone reading the code

- **The code, its names and its comments are in Czech.** This is a translation of the
  author's original game, and the logic is kept word for word identical to the Czech
  version so that fixes can be carried across. Everything the player ever sees is in the
  `TEXT` table at the top of `game.js`, so the game can be translated into another
  language without touching a single line of the logic.
- Plain ES5 JavaScript, no framework, no dependencies, no bundler.
- No cookies, no analytics, no accounts, no tracking. The only thing stored is your
  chosen board size and picture, in `localStorage` on your own device.
- The board generator fills a grid of `(width+1) × (height+1)` colour points and each
  tile takes the four points around it. That is what guarantees the corners always match
  in the correct arrangement, so every deal is solvable.

## Credits

Written by Vladimír Kráčmer. The Czech original, called *Kráčmerohy*, lives together
with a dozen other games at [naseherna.cz](https://naseherna.cz).

## License

See [`LICENSE`](LICENSE) for the full text, and [`LICENCE-CS.md`](LICENCE-CS.md) for a
Czech translation. In short:

**Free, including on a website you run as a business**, as long as the people who play
it do not pay anything to reach it — advertising on the page is fine. You may change the
code and publish your version. Two conditions: the name *Kracmer Corners* and a visible
link to naseherna.cz stay in the running game, and a changed version says plainly that
it is changed.

**Ask first** if players would pay in any way — a fee, a subscription, a paywall, a paid
account — or if the game would go into something that is sold. Get in touch through
[naseherna.cz](https://naseherna.cz) and we will work something out.

This is not an open source license in the OSI sense, because it does not allow every
commercial use.
