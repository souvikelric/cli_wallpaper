const fs = require("node:fs");
const path = require("node:path");
const { getTerminalSize } = require("./terminal_layout");

const wallpapersDirectory = path.join(__dirname, "wallpapers");
const wallpaperNames = fs
  .readdirSync(wallpapersDirectory)
  .filter((fileName) => /\.(png|jpe?g)$/i.test(fileName))
  .sort();

const createWallpaperImageLoader = (renderImage) => {
  let cachedImage;
  let cachedKey;
  let latestRequestId = 0;
  const pendingImages = new Map();

  return async (key, imagePath, options) => {
    const requestId = ++latestRequestId;
    if (cachedKey === key) {
      return cachedImage;
    }

    let imagePromise = pendingImages.get(key);
    if (!imagePromise) {
      imagePromise = Promise.resolve().then(() =>
        renderImage(imagePath, options),
      );
      pendingImages.set(key, imagePromise);
    }

    try {
      const image = await imagePromise;
      if (requestId === latestRequestId) {
        cachedImage = image;
        cachedKey = key;
      }
      return image;
    } finally {
      if (pendingImages.get(key) === imagePromise) {
        pendingImages.delete(key);
      }
    }
  };
};

const loadImage = createWallpaperImageLoader(async (imagePath, options) => {
  const { default: terminalImage } = await import("terminal-image");
  return terminalImage.file(imagePath, options);
});

const loadWallpaper = async (wallpaperIndex = 0) => {
  if (wallpaperNames.length === 0) {
    throw new Error("No PNG or JPEG wallpaper was found.");
  }

  const selectedIndex =
    ((wallpaperIndex % wallpaperNames.length) + wallpaperNames.length) %
    wallpaperNames.length;
  const imageName = wallpaperNames[selectedIndex];
  const imagePath = path.join(wallpapersDirectory, imageName);
  const { columns, rows } = getTerminalSize();
  const imageRows = Math.max(1, rows - 1);
  const size = `${columns}x${imageRows}`;
  const cacheKey = `${selectedIndex}:${size}`;
  const image = await loadImage(cacheKey, imagePath, {
    width: columns,
    height: imageRows,
    preserveAspectRatio: false,
    preferNativeRender: false,
  });

  return {
    image,
    name: imageName,
    index: selectedIndex,
    columns,
    rows: imageRows,
  };
};

const renderWallpaper = (image) => {
  process.stdout.write("\x1b[H");
  process.stdout.write(image);
};

module.exports = {
  createWallpaperImageLoader,
  getWallpaperCount: () => wallpaperNames.length,
  loadWallpaper,
  renderWallpaper,
};
