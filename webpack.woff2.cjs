// The ES2022 build targets browsers with WOFF2 support. Avoid embedding
// all three formats of every KaTeX font in the same JavaScript file.
module.exports = function woff2Only(css) {
  return css.replace(
    /(format\("woff2"\)),url\([^)]+\.woff\) format\("woff"\),url\([^)]+\.ttf\) format\("truetype"\)/g,
    "$1",
  );
};
