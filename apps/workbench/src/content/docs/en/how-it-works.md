# How 2.5D works

An avatar starts with a front view. A depth mesh moves different parts of the artwork by different amounts as the head turns.

## Head shape and parallax

The face sits on a curved surface. Bangs sit closer to the viewer and the back hair wraps around the skull. Small rotations preserve the silhouette. Larger angles can reveal areas missing from the original drawing.

## Gaze and hair motion

The eyes move toward the pointer first and the head follows. A separate eye layer enables iris color, size and travel adjustments. Side locks swing from their roots, with the greatest motion at the tips.

## Multiple avatars

Regular web avatars share offscreen WebGL resources. When WebGL is unavailable, the component attempts to display a flat image. To supply a separate image, set `fallback`.

Read [Layers and rigging](rig.md) or try the controls in the [Maker](#/maker).
