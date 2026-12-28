# Machine code in machines.json

The bed sizes, limits and the start, end and colour change code in `machines.json` are taken from the printer profiles of
[OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) (`resources/profiles`), which is under the
[GNU AGPL, version 3](https://github.com/OrcaSlicer/OrcaSlicer/blob/main/LICENSE.txt). The exact commit is in the `source` field of the file.
`tools/orca-machines.py` made it and lists every change in its comments. The Bambu fan code and the Snapmaker U1 colour change come from our own sliced files.

Check what the AGPL asks of us before Nexify Stitcher goes on a public website.
