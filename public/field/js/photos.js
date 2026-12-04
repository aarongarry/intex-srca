/*
  SR&C Field: shrink photos on the phone before they're stored or sent.

  A phone camera photo is typically 3–5 MB. Sending that over Solomon Islands mobile data
  is slow and costs the worker money, and the website never shows photos that large anyway.
  So straight after a photo is taken we make two JPEG copies:
    - full:  longest side 1920 px, ~350–700 KB (for the website and reviewers)
    - thumb: longest side 480 px,  ~30–50 KB   (for lists and slow connections)
  Dec 3: raised from 1280 px / 72% quality (~150 KB), which looked soft and blocky on the
  website and in Field Review. Still roughly a tenth of the camera original, and the upload
  runs in the background and resumes, so a bigger file costs time on the bill, not lost work.
  The original is never stored or sent. Only the copies are kept on the phone until they
  upload, then deleted to free space.

  Side benefit: redrawing the photo onto a canvas drops its metadata (EXIF), including the
  GPS position where it was taken. Photos of people's homes shouldn't carry a map pin.
*/
window.SRCA = window.SRCA || {};

SRCA.photos = (function () {
  "use strict";

  // target: if the first pass is bigger than this (a very detailed scene), try once more at
  // retryQuality. Stays well under the server's 3 MB per-photo limit (routes/field.js).
  var FULL = { max: 1920, quality: 0.86, target: 900 * 1024, retryQuality: 0.78 };
  var THUMB = { max: 480, quality: 0.78 };

  // Decode the picture, turned the right way up (phones store the rotation in EXIF).
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return decodeWithImg(file); });
    }
    return decodeWithImg(file);
  }
  function decodeWithImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file isn't a photo the phone can open.")); };
      img.src = url;
    });
  }

  function toJpeg(source, maxSide, quality) {
    var w = source.width, h = source.height, scale = Math.min(1, maxSide / Math.max(w, h));
    var canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    var ctx = canvas.getContext("2d");
    /* Shrinking a 4000 px camera photo to 1920 in one jump makes jagged edges and moiré.
       Halve it in steps first (each step averages pixels properly), then do the last resize
       with the browser's best smoothing. */
    var step = source, sw = w, sh = h;
    while (sw / 2 >= canvas.width * 1.0 && sh / 2 >= canvas.height * 1.0 && sw > canvas.width * 2) {
      var half = document.createElement("canvas");
      half.width = Math.round(sw / 2); half.height = Math.round(sh / 2);
      var hctx = half.getContext("2d");
      hctx.imageSmoothingEnabled = true; hctx.imageSmoothingQuality = "high";
      hctx.drawImage(step, 0, 0, half.width, half.height);
      step = half; sw = half.width; sh = half.height;
    }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(step, 0, 0, canvas.width, canvas.height);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve({ blob: blob, width: canvas.width, height: canvas.height });
        else reject(new Error("The phone couldn't shrink this photo."));
      }, "image/jpeg", quality);
    });
  }

  // Returns { full: Blob, thumb: Blob, width, height }.
  function prepare(file) {
    return decode(file).then(function (img) {
      return toJpeg(img, FULL.max, FULL.quality)
        .then(function (full) {
          // Very detailed photos can still be big: one more pass at lower quality.
          return full.blob.size > FULL.target ? toJpeg(img, FULL.max, FULL.retryQuality) : full;
        })
        .then(function (full) {
          return toJpeg(img, THUMB.max, THUMB.quality).then(function (thumb) {
            if (img.close) img.close(); // free the decoded image's memory (matters on cheap phones)
            return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
          });
        });
    });
  }

  return { prepare: prepare };
})();
