# Layers and rigging

A pack stores artwork in `layers` and motion parameters in `rig`. Start with the resting pose, then check head turns and the motion of accessories.

## Six-layer structure

Check `backExtra`, `back`, `face`, `eyes`, `hair` and `frontExtra` from back to front. Both accessory layers are optional. The separate `flat` image provides a static fallback.

## Head and eyes

Depth changes head volume. Bangs depth adjusts parallax between hair and face. If gaps appear as the head turns, try a smaller turn range, then inspect the edges of the bangs and face layers.

A separate eye layer supports manual tinting. With two detected colors, use the left and right pickers as seen on screen. Setting both colors manually hides the brightness slider until automatic detection is restored.

## Foreground accessories

Use `veil` for light fabric and ribbons, or `crown` for accessories that should stay anchored. The physics and opacity controls appear when a foreground layer is available.
