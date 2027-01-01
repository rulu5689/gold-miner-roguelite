# Art proposals

One real level (level 8, seed 17, frozen in mid-throw) as it looks today and redrawn in three looks, with every item in the same place. Nothing in the game uses these pictures or this code.

![Today and the three looks](side-by-side.jpg)

1. **[Lantern light](1-lantern-light.jpg):** thick crooked outlines, flat shadows, and a mine that's dark except where the light goes. The hook carries a lantern, treasure glows a little, and the ground gets stranger with depth.
2. **[Old print](2-old-print.jpg):** a woodcut in black ink on old paper, with a few spot colours printed slightly off. The ground is cut in lines that run around whatever lies there.
3. **[Paper theatre](3-paper-theatre.jpg):** everything is cut out of coloured paper and stands in layers. The characters are jointed puppets held by brass pins.

The miner, King Rex and the loot [close up](close-ups.jpg).

These are sketches to choose a direction. All three share the same shapes (`drawing/core.js`), drawn by a different pen (`lookA.js`, `lookB.js`, `lookC.js`).

To draw them again, in `drawing/`: `npm install --no-save playwright @fontsource/lilita-one @fontsource/rye @fontsource/chewy`, then `node draw.cjs`. The lettering uses Lilita One and Rye (SIL Open Font License) and Chewy (Apache License 2.0); the fonts themselves aren't in this repository.
