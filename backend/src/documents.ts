import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { Project } from "./models.js";

export const documentFolder = "cybergenix-ewm/documents";
export const maxDocumentSize = 20 * 1024 * 1024;
export const documentAccessLevels = [
  "SUPER_ADMIN_ONLY",
  "ADMIN_ONLY",
  "ALL_EMPLOYEES",
  "DEPARTMENT_ONLY",
  "PROJECT_MEMBERS",
  "SELECTED_EMPLOYEES"
] as const;

const fileTypes: Record<string, { mimeTypes: string[]; resourceType: "image" | "raw" }> = {
  pdf: { mimeTypes: ["application/pdf"], resourceType: "image" },
  png: { mimeTypes: ["image/png"], resourceType: "image" },
  jpg: { mimeTypes: ["image/jpeg"], resourceType: "image" },
  jpeg: { mimeTypes: ["image/jpeg"], resourceType: "image" },
  webp: { mimeTypes: ["image/webp"], resourceType: "image" },
  gif: { mimeTypes: ["image/gif"], resourceType: "image" },
  bmp: { mimeTypes: ["image/bmp"], resourceType: "image" },
  tif: { mimeTypes: ["image/tiff"], resourceType: "image" },
  tiff: { mimeTypes: ["image/tiff"], resourceType: "image" },
  doc: { mimeTypes: ["application/msword"], resourceType: "raw" },
  docx: { mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], resourceType: "raw" },
  xls: { mimeTypes: ["application/vnd.ms-excel"], resourceType: "raw" },
  xlsx: { mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], resourceType: "raw" },
  ppt: { mimeTypes: ["application/vnd.ms-powerpoint"], resourceType: "raw" },
  pptx: { mimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"], resourceType: "raw" },
  txt: { mimeTypes: ["text/plain"], resourceType: "raw" },
  csv: { mimeTypes: ["text/csv", "application/csv", "application/vnd.ms-excel"], resourceType: "raw" },
  rtf: { mimeTypes: ["application/rtf", "text/rtf"], resourceType: "raw" },
  odt: { mimeTypes: ["application/vnd.oasis.opendocument.text"], resourceType: "raw" },
  ods: { mimeTypes: ["application/vnd.oasis.opendocument.spreadsheet"], resourceType: "raw" }
};

export type ValidatedDocumentFile = {
  extension: string;
  mimeType: string;
  resourceType: "image" | "raw";
  safeFileName: string;
};

export function sanitizeDocumentFileName(fileName: string) {
  const leafName = fileName.replace(/\\/g, "/").split("/").pop() || "";
  return leafName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
}

export function validateDocumentFile(fileName: string, mimeType: string, size: number): ValidatedDocumentFile {
  const safeFileName = sanitizeDocumentFileName(fileName);
  const extension = safeFileName.includes(".") ? safeFileName.split(".").pop()!.toLowerCase() : "";
  const fileType = fileTypes[extension];
  const normalizedMime = mimeType.toLowerCase().split(";")[0].trim();
  if (!fileType || !fileType.mimeTypes.includes(normalizedMime)) throw new Error("Unsupported file extension or MIME type.");
  if (!safeFileName || !Number.isSafeInteger(size) || size < 1 || size > maxDocumentSize) {
    throw new Error(`File size must be between 1 byte and ${Math.floor(maxDocumentSize / 1024 / 1024)} MB.`);
  }
  return { extension, mimeType: normalizedMime, resourceType: fileType.resourceType, safeFileName };
}

export function cloudinarySettings() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env.");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return { cloudName, apiKey, apiSecret };
}

export function createSignedUploadParams(resourceType: "image" | "raw", extension: string) {
  const { cloudName, apiKey, apiSecret } = cloudinarySettings();
  const timestamp = Math.floor(Date.now() / 1000);
  const id = randomUUID();
  const publicId = resourceType === "raw" ? `${id}.${extension}` : id;
  const params = { timestamp, folder: documentFolder, public_id: publicId, type: "authenticated", overwrite: false };
  return {
    cloudName,
    apiKey,
    resourceType,
    assetPublicId: `${documentFolder}/${publicId}`,
    ...params,
    signature: cloudinary.utils.api_sign_request(params, apiSecret),
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`
  };
}

export function authenticatedCloudinaryUrl(publicId: string, resourceType: "image" | "raw", extension: string, durationSeconds = 300) {
  cloudinarySettings();
  const key = process.env.CLOUDINARY_AUTH_TOKEN_KEY;
  if (!key) throw new Error("Configure CLOUDINARY_AUTH_TOKEN_KEY to enable expiring authenticated document delivery.");
  return cloudinary.url(publicId, {
    resource_type: resourceType,
    type: "authenticated",
    secure: true,
    sign_url: true,
    ...(resourceType === "image" ? { format: extension } : {}),
    auth_token: {
      key,
      duration: durationSeconds,
      acl: `/${resourceType}/authenticated/${publicId}*`
    }
  });
}

export async function getCloudinaryAsset(publicId: string, resourceType: "image" | "raw") {
  cloudinarySettings();
  return cloudinary.api.resource(publicId, { resource_type: resourceType, type: "authenticated" });
}

export async function deleteCloudinaryAsset(publicId: string, resourceType: "image" | "raw") {
  cloudinarySettings();
  return cloudinary.uploader.destroy(publicId, { resource_type: resourceType, type: "authenticated", invalidate: true });
}

export type DocumentAccessUser = {
  id: string;
  role: string;
  department?: { toString(): string } | string;
};

export async function canAccessDocument(document: {
  uploadedBy: { toString(): string } | string;
  accessLevel: typeof documentAccessLevels[number];
  departmentId?: { toString(): string } | string;
  projectId?: { toString(): string } | string;
  allowedEmployees: Array<{ toString(): string } | string>;
}, user: DocumentAccessUser) {
  if (user.role === "SUPER_ADMIN") return true;
  if (document.accessLevel === "SUPER_ADMIN_ONLY") return false;
  if (document.uploadedBy.toString() === user.id) return true;
  if (document.accessLevel === "ADMIN_ONLY") return user.role === "ADMIN_HR";
  if (document.accessLevel === "ALL_EMPLOYEES") return true;
  if (document.accessLevel === "DEPARTMENT_ONLY") {
    return Boolean(user.department && document.departmentId && user.department.toString() === document.departmentId.toString());
  }
  if (document.accessLevel === "SELECTED_EMPLOYEES") {
    return document.allowedEmployees.some(employee => employee.toString() === user.id);
  }
  if (document.accessLevel === "PROJECT_MEMBERS" && document.projectId) {
    const project = await Project.findOne({
      _id: document.projectId,
      $or: [{ creator: user.id }, { manager: user.id }, { members: user.id }]
    }).select("_id");
    return Boolean(project);
  }
  return false;
}

export function canManageDocument(document: { uploadedBy: { toString(): string } | string }, user: DocumentAccessUser) {
  return user.role === "SUPER_ADMIN" || document.uploadedBy.toString() === user.id;
}