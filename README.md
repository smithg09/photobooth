# Flashback Booth

A walk-in photo booth for the browser. Step behind the curtain, take four photos, watch the strip go through the developing tanks, then pick it up from the chute and decorate it.

## Features

- **A real booth in 3D**: wood cabinet, curtain, stool, flash panels, coin box, developing machine and delivery chute.
- **Camera or your own pictures**: retake, replace or reorder any of the four photos before developing.
- **Four films and thirteen papers**: black and white, colour, sepia or faded, on borders you can also make yourself.
- **Decorating desk**: stickers, pen and handwritten notes, all usable from the keyboard.
- **Your strips**: kept in this browser and pinned in the case on the booth door. Save, print (2 x 6 inches) or share them.
- **Private**: photos are never uploaded.

## Getting Started

1.  Clone the repository.
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the development server:
    ```bash
    npm run dev
    ```
4.  Open your browser at the local URL provided (usually `http://localhost:5173`).


## How it works

- `src/App.svelte` maps the address to a page and walks the 3D camera to the matching spot.
- `src/scene/` is the 3D booth (three.js and GSAP). It runs in a worker on an `OffscreenCanvas` and only draws when something moves. `client.js` is the page's side of it and falls back to the main thread, or to a plain page without WebGL 2.
- `src/lib/strip-renderer.js` prints strips in a second worker. `printer.js` is the page's side of it.
- `src/lib/papers.js` holds the films, papers and strip layout.
- All textures, signs, stickers and sounds are generated in code. Fonts come from Fontsource.

## Contributing

Contributions are welcome! If you have ideas for new frames, filters, or architectural improvements, feel free to open an issue or submit a pull request.

## License

This project is licensed under the MIT License - see the LICENSE file for details.
