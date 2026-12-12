import { v2 as cloudinary } from "cloudinary";
import { logger } from "./logger.js";

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim()
    && process.env.CLOUDINARY_API_KEY?.trim()
    && process.env.CLOUDINARY_API_SECRET?.trim(),
  );
}

function configureCloudinary() {
  if (!isCloudinaryConfigured()) {
    throw Object.assign(
      new Error("Image uploads need CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env."),
      { status: 503 },
    );
  }
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
    api_key: process.env.CLOUDINARY_API_KEY.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
    secure: true,
  });
}

export async function verifyCloudinaryConnection() {
  if (!isCloudinaryConfigured()) {
    logger.warn("Cloudinary is not configured in backend/.env. Image uploads are disabled.");
    return { configured: false, connected: false };
  }
  try {
    configureCloudinary();
    await cloudinary.api.ping();
    logger.info("Cloudinary connection verified.");
    return { configured: true, connected: true };
  } catch (error) {
    logger.warn("Cloudinary credentials configured, but connection check failed.", {
      error: error?.message || "Ping failed",
    });
    return { configured: true, connected: false };
  }
}

export function uploadImageBuffer(buffer, { folder = "pulseworks/tasks", allowedFormats = ["jpg", "jpeg", "png", "webp", "gif"] } = {}) {
  configureCloudinary();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder,
      resource_type: "image",
      allowed_formats: allowedFormats,
    }, (error, result) => {
      if (error) {
        return reject(Object.assign(new Error("Cloudinary could not upload this image."), { status: 502, cause: error }));
      }
      return resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(buffer);
  });
}

export async function destroyCloudinaryAsset(publicId, resourceType = "image") {
  if (!publicId || !isCloudinaryConfigured()) return;
  configureCloudinary();
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}
