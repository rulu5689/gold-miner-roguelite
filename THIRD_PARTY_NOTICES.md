# Third-party notices

This game is built on open-source software. All of it uses permissive licences that allow
publishing, including commercially, as long as the notices below are kept.

## Shipped to players (in the game the browser downloads)

### Phaser 3.90.0 (MIT)

<https://github.com/phaserjs/phaser>

```
The MIT License (MIT)

Copyright (c) 2024 Richard Davey, Phaser Studio Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Run on the server (the backend; not distributed to players)

Each package's full licence text ships with it (see the package's `LICENSE` file, or
`pip show -f <package>`).

| Package | Version | Licence |
|---|---|---|
| FastAPI | 0.165.0 | MIT |
| Starlette | 1.10.0 | BSD-3-Clause |
| Pydantic | 2.14.4 | MIT |
| pydantic-core | 2.50.5 | MIT |
| Uvicorn | 0.54.0 | BSD-3-Clause |
| AnyIO | 4.16.0 | MIT |
| h11 | 0.16.0 | MIT |
| Click | 8.5.1 | BSD-3-Clause |
| idna | 3.20 | BSD-3-Clause |
| typing-extensions | 4.16.0 | PSF-2.0 |
| typing-inspection | 0.4.5 | MIT |
| annotated-types | 0.8.0 | MIT |
| annotated-doc | 0.0.7 | MIT |
| OpenTelemetry API | 1.45.2 | Apache-2.0 |

## Development tools only (not shipped)

TypeScript (Apache-2.0), Vite (MIT), Vitest (MIT), vite-node (MIT), pytest (MIT), HTTPX (BSD-3-Clause).

## Original content

All game art is drawn in code (`frontend/src/art/`), and all sound and music is synthesised in code
(`frontend/src/audio/`). The game uses no third-party images, sprites, sounds, music or fonts (text
uses the player's system fonts).

When updating dependencies, refresh the versions above.
