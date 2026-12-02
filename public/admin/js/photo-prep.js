/*
  Admin site: shrink a photo in the browser before it's uploaded for the public website.

  A phone or camera photo is often 3–8 MB; the website never shows anything that big, and the
  public site has to stay under 1 MB per page on slow Solomon Islands connections. So the photo
  is redrawn here as two JPEG copies, and only those are sent:
    - full:  longest side 1600 px (≈200–450 KB)  for large spots like the home page slideshow
    - small: longest side 800 px  (≈60–150 KB)   for phones and small spots (stored as the "thumb")
  A photo of a signed consent form is redrawn the same way (1600 px), so it stays readable but small.

  Redrawing on a canvas also drops the photo's hidden metadata (EXIF), including the GPS
  position where it was taken: photos of people's homes shouldn't carry a map pin.
  Same approach as the field app (public/field/js/photos.js), with sizes for the website.
*/
window.SRCA = window.SRCA || {};

SRCA.photoPrep = (function () {
  "use strict";

  var FULL = { max: 1600, quality: 0.8, target: 450 * 1024 };
  var SMALL = { max: 800, quality: 0.75 };
  var FORM = { max: 1600, quality: 0.7 };

  // Decode the picture, turned the right way up (cameras store the rotation in EXIF).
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
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file isn't a photo this browser can open. Try a JPEG or PNG.")); };
      img.src = url;
    });
  }

  function toJpeg(source, maxSide, quality) {
    var w = source.width, h = source.height, scale = Math.min(1, maxSide / Math.max(w, h));
    var canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve({ blob: blob, width: canvas.width, height: canvas.height });
        else reject(new Error("This browser couldn't shrink the photo."));
      }, "image/jpeg", quality);
    });
  }

  // A website photo: resolves to { full: Blob, small: Blob, width, height } (width/height of `full`).
  function prepare(file) {
    return decode(file).then(function (img) {
      return toJpeg(img, FULL.max, FULL.quality)
        .then(function (full) { return full.blob.size > FULL.target ? toJpeg(img, FULL.max, 0.65) : full; })
        .then(function (full) {
          return toJpeg(img, SMALL.max, SMALL.quality).then(function (small) {
            if (img.close) img.close(); // free the decoded image's memory
            return { full: full.blob, small: small.blob, width: full.width, height: full.height };
          });
        });
    });
  }

  // A photo of a signed consent form: resolves to a Blob.
  function prepareForm(file) {
    return decode(file).then(function (img) {
      return toJpeg(img, FORM.max, FORM.quality).then(function (r) { if (img.close) img.close(); return r.blob; });
    });
  }

  return { prepare: prepare, prepareForm: prepareForm };
})();
