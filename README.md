# Drapery Visualiser

A web page for trying out curtains in 3D. Set the room size, place the windows, choose the curtains, then look around and open and close them.

```sh
npm install
npm run dev      # local development
npm test         # layout, sizing and fold calculations
npm run build    # static site in dist/, ready for any web host
```

- [CONTEXT.md](CONTEXT.md) defines the project's vocabulary.
- [docs/adr](docs/adr) records decisions that would be costly to reverse.
- `src/domain` holds all the measuring and fitting rules, with no 3D or interface code. `src/scene` draws the result and `src/ui` holds the controls.

Designs are not saved: closing the page loses them.
