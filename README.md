# Prime space

A 3D simulator of the primes, grown out of the hero of the landing page (`../me/site/src/lamp.js`). Every number is a mark: the primes are amber, the number 1 is red and never moves. The marks rearrange from one representation to another.

```
pnpm install
pnpm dev      # http://localhost:5173
pnpm test
pnpm build    # static files in dist/
```

## Representations

| Name | Place of the number n |
| --- | --- |
| Ulam square | square spiral out from 1, as on the landing page |
| Sacks disc | distance √n, angle 2π√n, as on the landing page |
| Sacks cone | the disc, pushed back in depth by √n |
| Sacks ball | distance ∛n, wound from pole to pole between perfect cubes, so the cubes stand on one axis |
| Ulam cube | the square spiral wrapped around cubes, shell after shell |
| Residue tower | a helix of 210 numbers a turn (30 for small fields), so primes keep to the columns coprime to it |

The cone, ball, cube and tower are this project's own choices of how to go to 3D. `src/layouts.js` has the details; a new representation is one more entry in `LAYOUTS`.

## The way between two representations

On the landing page marks travel in straight lines, so the field caves in on 1 halfway. Here the distance from 1 is always an average of the distances at the start and at the target, and only the direction turns, along the shortest arc around 1 (`src/morph.js`).

- **Moving average** (default): `(1 - t) * start + t * target`, the plain mean halfway.
- **Held at the mean**: goes to the plain mean, stays there for the middle half, then goes on to the target.
- **Straight line**: the landing page's way, to compare with.
- **Folded paper**: only between the Ulam square and the Sacks disc. The numbers are printed on a sheet that bends but does not stretch, so what the flat picture squeezes rises out of the plane as a cone with its tip at 1. Distances from 1 stay those of the square (`src/paper.js`).

A change asked for while another is running starts from where the marks are.

## Using it

Drag to turn, scroll to zoom, right-drag to move; the lamp stays in the middle of the view. Point at a mark to read it, click it to follow it and see its distance from 1. Click the red mark for the next representation. The slider above the names moves through a change by hand. The address keeps the representation (`#ulam-cube`).

## Files

- `src/numbers.js` sieve, factors, noise
- `src/layouts.js` the representations
- `src/morph.js` the way between them
- `src/paper.js` the same way on a folded sheet of paper
- `src/field.js` drawing the marks (three.js, one shader)
- `src/main.js` camera, changes, controls

## License

MIT, see [LICENSE](LICENSE).
