# 3D previews

Standalone experiments made before the 3D home page was built. They are **not part of the
website**: the server only publishes `public/`, so nothing in this folder goes live.

| Folder | What it shows |
|---|---|
| `turtle3d/` | The first test: a low-poly turtle diving through a faceted ocean to the seabed |
| `islands3d/` | The approved concept: the Solomon Islands from real elevation data, a zoom to Honiara, a smooth turtle diving and falling asleep on the seabed |

## Running one

Both load the 3D library from a CDN, so they need an internet connection.

```sh
sh previews/islands3d/get-tiles.sh          # once: downloads the elevation tiles (about 5 MB)
cd previews/islands3d && python3 -m http.server 8766
# open http://127.0.0.1:8766/  (add ?debug for a frame-rate counter)
```

`turtle3d/` has no tiles: serve its folder the same way.

The map tiles are git-ignored on purpose (third-party data, about 5 MB). The terrain credit
shown in the preview must stay wherever this data is used.
