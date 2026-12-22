// Usage: npm run test:images     uploads one sample picture, opens it on the web, then deletes it again
import { readFile } from "node:fs/promises";
import { features } from "../config/env.js";
import { removeImages, storeImages } from "../services/imageService.js";

async function main() {
  if (!features.cloudinary) throw new Error("Picture upload isn't set up yet. Fill in the three CLOUDINARY_ lines in server/.env, save the file, and run this again.");
  const buffer = await readFile(new URL("../../public/media/objects/domelamp.webp", import.meta.url));
  const [image] = await storeImages([{ buffer }]);
  try {
    const response = await fetch(image.url);
    if (!response.ok) throw new Error(`The picture was uploaded, but its web address answered with ${response.status}.`);
  } finally {
    await removeImages([image.publicId]);
  }
  console.log("Picture upload works. The sample picture was uploaded, opened and deleted again.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
