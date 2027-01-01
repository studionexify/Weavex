# Weavex

Design 3D-printed vases, bowls and lampshades with stitched surfaces, and save them straight to G-code. There is no slicer step.

```bash
npm install
npm run dev    # work on it
npm test       # engine checks
npm run build  # one self-contained dist/index.html
```

## How it fits together

`shape → stitch → pattern → colour → path → G-code`, all in `src/engine` with no browser code, run in a web worker.

| File | Does |
|---|---|
| `shape.ts` | Side profile, cross-section, splits into necks and legs, steepness check |
| `fields.ts` | The library of pattern drawings |
| `relief.ts` | Raised forms on the wall, eased so every layer rests on the one below |
| `pattern.ts` | Where stitches appear: ready-made patterns, picture, hand painting |
| `logo.ts` | The Nexify logo as print lines. It is left out of the lowest two floor layers of every piece, 30 to 50 mm wide |
| `glass.ts` | Room for a container inside, and the container as a printable design |
| `candle.ts` | Candle holders: the glass or taper inside, 8 mm of air and PETG for a real flame, fitting the piece to it, and the seat ring |
| `ui/graph.tsx` | The shape graph at the top of Shape: drag, add or take away outline points, set runs curved or straight, type sizes in mm. Saved as `shape.knots` and read by `knotAt` in `shape.ts` |
| `lamp.ts` | Lamps: holder sizes (from Lumos); the crown plate or spider a pendant hangs on; the foot plate a table, floor, sconce or lantern shade stands on, with its join to the metal (M10 tube, rod socket and grub screw, flat plate and screws, ring frame); a tall standing shade in up to four parts, each sliding over a plug on the one below; a fit test under 30 minutes for the metal; bulb and fit checks. The fit code takes any `Shade`, so Stlnex uses it too. Fitted parts print through the solid-part slicer in `path.ts` |
| `trophy.ts` | A trophy's top printed by itself over a round plug, the room for weight, and the plaque as DXF. The plaque face and pocket are cut in `shape.ts` |
| `design.ts` | What a design holds, and the libraries: shapes, stitches, `MOTIONS` (how columns travel) and patterns |
| `path.ts` | The nozzle path, layer by layer, plus time, weight and warnings |
| `motion.ts` | Sideways motion: swaying, bunched, woven, rippled and splitting cords, and the limit on how fast they slide. Crossing and moiré slide rows only where two colours take turns; in one colour they are drawn by stitch length, so no row falls out of step |
| `rise.ts` | Up and down motion: wave forms, climbing cords, and the limits that keep the nozzle clear |
| `gcode.ts`, `template.ts` | Writes G-code, filling in the vendor templates in `src/machines` |
| `printers.ts` | Bed sizes and limits |
| `viewer.ts` | 3D preview, layer view and picking a spot to paint |

## Machine code

The start, colour-change and end G-code in `src/machines` is taken from cubes sliced for our own printers. `test/cubes` holds the commands those files ran before the first layer, and the tests check Weavex writes the same ones. The U1 colour change is rewritten in plain template form. If a template needs a value Weavex does not set, saving fails instead of guessing.

**No printer has run this output yet.** For the first print on each machine, use a short, single-colour piece and stay beside it.

## Nexify Stitcher

A second page for the people who get the designs: `stitcher.html`, code in `src/stitcher`, built to `dist/stitcher/stitcher.html`.
Weavex saves a design as a package (Print, Save, Package for Nexify Stitcher). Its options and variants are in `src/engine/variants.ts`, and can be kept as profiles. A package is a zip with `design.json` and one `.nexify` toolpath without any machine code for each nozzle, layer height and size.
The Stitcher picks the toolpath for the chosen options, puts it on the bed of the chosen printer and writes the print file with that printer's own code.
It must never import the shape, stitch or pattern code: the page will be public. A test checks this.
Update the printers with `python3 -I tools/orca-machines.py <OrcaSlicer checkout> > src/stitcher/machines.json`; see `src/stitcher/NOTICE.md` for the licence.
Packages are not encrypted yet, and there is no sign-in.

## Colour changes, library and file names

- `src/engine/purge.ts` primes 20 mm³ of each new colour (the slicers' default is 45; the owner can set 10 to 60 per printer) on a small tower: the priming lines, then the wall, a sparse fill on layers without a change, and no tower above the last change. A 6 mm brim, three solid layers and four feet as wide as a slicer's tower hold it to the bed; the feet run out towards the top. The flush for each pair of colours follows the slicers' own matrix. Only printers that change colour by themselves get a tower.
- `gcode.ts` wipes 2 mm back along the wall while it pulls the filament in, then lifts 0.4 mm, before every move across open air. Necks and legs are printed there and back, so the gap is crossed once a layer.
- `src/library.ts` keeps "My designs". In the artifact they are stored privately for each person (`db` and `user` capabilities), elsewhere in the browser.
- `src/hub.ts` talks to the Klipper printers (Moonraker) from the installed Windows app, with `curl.exe`. `src/link.ts` carries prints, orders, status and camera pictures between that computer and any other device through the person's private storage. Printer addresses stay on that computer. A print order over 10 minutes old is sent but not started.
- Saved files are named `<design>-<printer>-<code>`. The code comes from every setting, so different designs never share a file name. It is also in the G-code header.

## Support free

`src/engine/support.ts` plans the layers so at least half of every line of the base wall rests on the line below. Where a wall leans, layers get thinner. Past 60° the wall is spread over more height, with the same outlines, and a shape too flat for its width is stopped with the height it needs. The lowest two layers keep their height for the logo. Stitches are not changed. The 60° limit is an estimate until it is tried on the printers.

## Sections and trophies

Every design belongs to a section (vases, planters, bowls, trophies, lamps, candle holders), which picks its ready designs and base shapes. A trophy has a flat or curved plaque face with a pocket as deep as the plaque, plain of stitches, facing the viewer on the nearest side; walls of at least 3 loops, a 6-layer floor and a waist of at least 24 mm. Its top can print upside down by itself and slide over a round plug on the body, which narrows at about 40°. The top carries no logo, since its underside is the trophy's top face. Fits are estimates until printed.

## Render

Stlnex lamps (`src/stlnex/fitted.ts`) use the same fit code as Gcodnex: the foot plate and fit test come out as closed meshes with the logo underneath, and a tall shade is cut into closed parts joined by split sleeves that spring out inside both parts.

Gcodnex and Stlnex share one Render, so change it once and both follow: `src/ui/render.tsx` (panel, settings, shots, saving), `src/stage.ts` (camera and canvas, under both 3D views) and `src/studio.ts` (light and plastic). Only how the piece gets there differs: Gcodnex hands over its toolpath, Stlnex a fine mesh from `src/stlnex/photo.ts`, on which the light shows 0.2 mm layers.

`src/studio.ts` photographs the piece. It draws the real toolpath, every line as a rounded bead, with small print flaws (layers that sit a hair off, uneven flow, blobs, strings, dull spots). Each of 96 light samples casts a true shadow, and the picture sharpens as they add up. The flaws and the light are made to look right; they do not predict a certain printer. Only the main lamp and the sky shade the table, so the piece has one soft shadow. Turning the view changes the shot being set up. Pictures save as PNG, with the background or without it, each as soon as it is ready.

## Speed and recognition

Speed belongs to the machine: each printer starts from the outer wall speed of the owner's sliced files. It drops only where it must: under the flow limit (just the fat stretches), where the third layer spans the logo, where the nozzle could not rise and fall in time, and on small rings that need time to cool, never below 45 mm/s for that. Klipper files name a slicer in the first lines and end with the facts of the print, because the Snapmaker U1 refuses files whose slicer it does not know (`metadata.py` in Snapmaker's u1-moonraker).

## Filaments and the test print

`materials.ts` holds every filament type: heat, bed, flow, top speed, cooling, flow ratio and wear. Heat, speed and wear come from Numakers' product pages and slicer profiles (December 2026); where Numakers gives no flow limit, it is the slicers' number for that kind. Flow is held at 15 mm³/s. A printer's own numbers, in `printers.ts`, come first. Each colour can be another type: each prints at its own heat, and the slowest one sets the speed.

`testpiece.ts` is the test print in Print → Save: a 48 mm wide piece with one kind of work in each zone (`ZONES`), under 30 minutes with a 0.4 nozzle on every printer except in TPU. Photos of it show which part of the engine to improve.

The extremes print next to it has stitches that reach out 2, 4, 6, 8 and 10 mm, and raised forms, to see where each one droops. Both are marked `trial` and made by `trial.ts`, a new wall engine that hides every stop: between stitches on the loop inside, and on plain wall in a scarf, where the line starts as a rising wedge and ends thinning out over it. The test pieces themselves use one wide line from floor to rim: with a loop inside, the nozzle has to go in and out once a layer, and each time leaves a mark. Where stitches start, that line first closes the wall behind them and then stitches onto it. With a loop inside, the next layer runs on along the loop inside to the next free place, so in one colour the line hardly ever stops. The working area draws these thin stretches as thin as they print. Stitches longer than 3 mm stand on the ones below and hold on to the wall with a foot. Every other design keeps the engine in `path.ts` until a test print comes out the best; then `trial.ts` replaces it.

A spiral with several loops runs past a full round before it stops. It climbs less on each round, so it gets less plastic (`lap` in `path.ts`).

## Seams

Colour rings close edge to edge with a gap of 15% of the nozzle, at full height and full plastic, like the owner's sliced files. Do not bring back overlapping ends that fade out: on a real U1 print they left blobs, slits and bumps. The nozzle pulls back between the tower and the piece, lifts before a tool change's long pull, and wipes on over the seam. One-line pieces never pull back inside the wall, which leaves pits: short hops cross above it at travel speed.
