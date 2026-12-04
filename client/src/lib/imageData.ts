const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the image file."));
    reader.onerror = () => reject(new Error("Image read failed. Please try again."));
    reader.readAsDataURL(file);
  });
}

/** Read small images as-is; rasterize and compress larger images for browser-local storage. */
export async function readImageDataUrl(file: File, maxDataUrlChars = 280_000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > MAX_INPUT_BYTES) throw new Error("The image file is too large. Choose an image smaller than 15 MB.");

  const estimatedDataUrlLength = Math.ceil(file.size / 3) * 4 + 128;
  if (estimatedDataUrlLength <= maxDataUrlChars) return readAsDataUrl(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Invalid image dimensions. Choose another image.");

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot process the image. Choose a smaller JPG, PNG, or WebP image.");
    const testData = canvas.toDataURL("image/webp", 0.8);
    if (!testData.startsWith("data:image/webp")) {
      throw new Error("This browser does not support image compression. Use a smaller image file.");
    }

    let scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    let quality = 0.84;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/webp", quality);
      if (dataUrl.length <= maxDataUrlChars) return dataUrl;
      if (quality > 0.56) quality = Math.max(0.56, quality - 0.08);
      else { scale *= 0.82; quality = 0.82; }
    }
    throw new Error("The compressed image is still too large. Use a lower-resolution image.");
  } catch (error) {
    if (error instanceof Error && error.message) throw error;
    throw new Error("Could not process this image. Use JPG, PNG, or WebP format.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export async function readVideoDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("video/")) throw new Error("Please choose a video file.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error("The video file is too large. Choose a video smaller than 25 MB.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => resolve(video.duration);
      video.onerror = () => reject(new Error("Could not read the video duration. Choose another MP4 or WebM video."));
      video.src = objectUrl;
    });
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Could not read the video duration. Choose another video file.");
    if (duration > 300) throw new Error("Video duration cannot exceed 5 minutes.");
    return readAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
