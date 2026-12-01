/*
  SR&C Field: shrink photos on the phone before they're stored or sent.

  A phone camera photo is typically 3–5 MB. Sending that over Solomon Islands mobile data
  is slow and costs the worker money, and the website never shows photos that large anyway.
  So straight after a photo is taken we make two JPEG copies:
    - full:  longest side 1280 px, ~120–250 KB  (for the website and reviewers)
    - thumb: longest side 320 px,  ~15–25 KB   (for lists and slow connections)
  The original is never stored or sent. Only the copies are kept on the phone until they
  upload, then deleted to free space.

  Side benefit: redrawing the photo onto a canvas drops its metadata (EXIF), including the
  GPS position where it was taken. Photos of people's homes shouldn't carry a map pin.
*/
window.SRCA = window.SRCA || {};

SRCA.photos = (function () {
  "use strict";

  var FULL = { max: 1280, quality: 0.72, target: 300 * 1024 };
  var THUMB = { max: 320, quality: 0.6 };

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
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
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
          return full.blob.size > FULL.target ? toJpeg(img, FULL.max, 0.55) : full;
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
