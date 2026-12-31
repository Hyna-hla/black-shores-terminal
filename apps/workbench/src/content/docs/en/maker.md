# Six-layer avatar guide

Start with a layered SVG or two portraits in the [Maker](#/maker). Move the pointer to check the head turn, then adjust the eyes, hair and accessories.

## Choose a workflow

| Available material | Mode | Next step |
| --- | --- | --- |
| A layered `.svg` with transparency | **Layered SVG** | Check each layer assignment |
| Two aligned portraits | **Classic pair** | Remove the bangs and side locks from the second |
| An exported `.json` pack | **Local library** | Choose **Import .json** to edit it |

Choose **Skip to upload** if your files are ready. Starting with a single illustration? Pick a preset that matches the hairstyle, then copy the two prompts to prepare a portrait and a layered file.

> [!TIP]
> **Check the silhouette first.** Leave space around the hair tips, headwear and chin. These areas can extend past the edge during a head turn.

## Layered SVG

Drop, select or paste a file. The Maker reads the layers in file order and lists the frontmost layer first. Choose a role to update the preview.

### Assign the six layers

| Role | Example SVG ID | Contents |
| --- | --- | --- |
| Back extra | `backExtra` | Halo or rear ribbon |
| Back hair | `back-hair` | Main hair silhouette behind the face |
| Face | `face` | Skin, ears and blush, without eyes |
| Eyes | `eyes` | Both eyes aligned with the face |
| Front hair | `bangs` | Bangs and side locks |
| Front extra | `frontExtra` | Veil, hair clips or crown |

Keep at least one **Face** layer. Multiple layers can share a role. Choose **Hide** for unwanted layers and backgrounds. Wrapping a flat image in an SVG still gives you only one layer.

### Check transparency

Switch between the checkerboard, light and dark backdrops in the preview. Dark backgrounds reveal pale edges, while light backgrounds show gaps in dark outlines. Press the selected backdrop again to follow the site theme.

## Classic pair

1. Keep the full front view in the first portrait. Remove only the bangs and side locks in the second. Match canvas size, position and skin tone. Use a solid green background (`#00FF00`) for clear separation from pale hair and skin.
2. Add both images and choose **Build avatar**. If front and back hair blend together, supply a third image with the front hair recolored magenta.
3. To correct a skin detection error, choose **Pick on picture ①** and click an evenly lit area of skin. Avoid blush and hair shadows.

## Fine-tune and check

Start with turn range and head size. Look at all four corners before tuning eyes and side locks. Use **Crown anchor** for rigid accessories or **Veil sway** for soft fabric. An **Unsaved** badge means your latest edits are still local to the editor.

Choose **Check nine angles** to inspect clipped edges and dark areas beneath the chin. If a check flags a problem, reduce the head size or turn range, then examine the edges. See [Troubleshooting](pitfalls.md).

## Save and export

**Save locally** stores the avatar in the current site's browser storage. Download a `.json` pack to move it to another device or to the desktop pet. Export runs the angle check too. You can still download a flagged pack.

Serve the pack and `bot-avatar.js` together over HTTP. Replace the sample filename with the name of your download.

```html
<script src="bot-avatar.js"></script>
<bot-avatar pack="mika.json" track="page"
            style="width: 200px"></bot-avatar>
```

For conversation lists, see [Tracking and the component API](api.md).
