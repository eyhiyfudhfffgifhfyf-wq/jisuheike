const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("无法读取图片文件。"));
    reader.onerror = () => reject(new Error("读取图片失败，请重试。"));
    reader.readAsDataURL(file);
  });
}

/** Read small images as-is; rasterize and compress larger images for browser-local storage. */
export async function readImageDataUrl(file: File, maxDataUrlChars = 280_000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("请选择图片文件。");
  if (file.size > MAX_INPUT_BYTES) throw new Error("图片文件过大，请选择小于 15 MB 的图片。");

  const estimatedDataUrlLength = Math.ceil(file.size / 3) * 4 + 128;
  if (estimatedDataUrlLength <= maxDataUrlChars) return readAsDataUrl(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("图片尺寸无效，请换一张图片。");

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法处理图片，请选择较小的 JPG、PNG 或 WebP 图片。");
    const testData = canvas.toDataURL("image/webp", 0.8);
    if (!testData.startsWith("data:image/webp")) {
      throw new Error("当前浏览器不支持图片压缩；请改用较小的图片文件。");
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
    throw new Error("压缩后图片仍过大，请换用分辨率较低的图片。");
  } catch (error) {
    if (error instanceof Error && error.message) throw error;
    throw new Error("无法处理该图片，请换用 JPG、PNG 或 WebP 格式。");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export async function readVideoDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("video/")) throw new Error("请选择视频文件。");
  if (file.size > MAX_VIDEO_BYTES) throw new Error("视频文件过大，请选择小于 25 MB 的视频。");
  const objectUrl = URL.createObjectURL(file);
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => resolve(video.duration);
      video.onerror = () => reject(new Error("无法读取视频时长，请换一个 MP4 或 WebM 视频。"));
      video.src = objectUrl;
    });
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取视频时长，请换一个视频文件。");
    if (duration > 300) throw new Error("视频时长不能超过 5 分钟。");
    return readAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
