import { v2 as cloudinary } from "cloudinary";
import { env, features } from "../config/env.js";
import AppError from "../utils/AppError.js";

if (features.cloudinary) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

/** What went wrong, in words the person who set up the keys can act on. Only staff see it. */
export function explainImageProblem(error) {
  const text = String(error?.message || "");
  if (/signature/i.test(text)) return "Cloudinary refused the API secret. Copy CLOUDINARY_API_SECRET again into server/.env.";
  if (/api_key|api key/i.test(text)) return "Cloudinary doesn't know the API key. Copy CLOUDINARY_API_KEY again into server/.env.";
  if (/cloud_name|cloud name/i.test(text)) return "Cloudinary doesn't know the cloud name. Copy CLOUDINARY_CLOUD_NAME again into server/.env.";
  if (/ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|timeout/i.test(`${error?.code} ${text}`)) return "Couldn't reach Cloudinary. Check the internet connection and try again.";
  if (/file size|too large/i.test(text)) return "The picture is too large for your Cloudinary plan. Choose a smaller one.";
  return "The image service refused the upload.";
}

export async function storeImages(files) {
  if (!features.cloudinary) {
    throw new AppError(503, "Image upload isn't set up yet. Add the Cloudinary keys to server/.env, or paste an image address instead.", "NOT_CONFIGURED");
  }
  return Promise.all(
    files.map(
      (file) =>
        new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { folder: "products", resource_type: "image", allowed_formats: ["jpg", "png", "webp"], transformation: [{ width: 1600, height: 1600, crop: "limit" }] },
            (error, result) => (error ? reject(new AppError(502, explainImageProblem(error), "UPLOAD")) : resolve({ url: result.secure_url, publicId: result.public_id, alt: "" }))
          );
          stream.end(file.buffer);
        })
    )
  );
}

/** Best effort: a leftover image costs little, a failed product update costs more. */
export async function removeImages(publicIds) {
  if (!features.cloudinary) return;
  await Promise.allSettled(publicIds.filter(Boolean).map((id) => cloudinary.uploader.destroy(id)));
}
