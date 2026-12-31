# Troubleshooting

## The SVG has no face layer

Check that the SVG contains separate layers. Assign **Face** to the skin layer and **Hide** to the background. Split a flattened image first or use the [classic pair](maker.md#classic-pair).

## Pale hair blends into skin

Use the same solid background in both portraits. Give skin and hair distinct colors. In the fine-tuning controls, pick the true skin color on picture ① away from eyes, hair and shadows. Only the front hair should be removed in the second picture.

## Eyes do not follow the pointer

Check that both eyes are on a separate layer. Remove a fixed `pose` and check whether `track` is set to hover. If you use `data-bot-zone`, move inside the marked area.

## A saved avatar is missing

The library is specific to a site and browser profile. Changing the port, browser profile or device can change which library is visible. Download a pack before moving, then import it into the new library.

## Only a still image appears

Check WebGL availability and serve the pack over HTTP. If resources fail to load, verify the `pack` path, filename case and the root folder of your static server.
