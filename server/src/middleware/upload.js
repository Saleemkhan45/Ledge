import multer from "multer";
import AppError from "../utils/AppError.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 6, fields: 5 } });

/** Reads the file's first bytes; the name and MIME type sent by the browser can be faked. */
export function sniffImage(buffer) {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

export const uploadImages = [
  upload.array("images", 6),
  (req, res, next) => {
    if (!req.files?.length) throw new AppError(400, "Choose at least one image.", "UPLOAD");
    if (req.files.some((file) => !sniffImage(file.buffer))) {
      throw new AppError(400, "Only JPEG, PNG and WebP images are accepted.", "UPLOAD");
    }
    next();
  },
];
