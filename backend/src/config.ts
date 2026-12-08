import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotenv({ path: path.join(backendDirectory, ".env") });
loadDotenv({ path: path.resolve(backendDirectory, "..", ".env") });

export function getMongoUri() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || /<[^>]+>/.test(uri)) {
    throw new Error("Set a real MONGODB_URI in backend/.env or the workspace-root .env; do not use the .env.example placeholders.");
  }
  return uri;
}
