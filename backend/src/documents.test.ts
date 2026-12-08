import { describe, expect, it, vi } from "vitest";
import { canAccessDocument, createSignedUploadParams, documentFolder, maxDocumentSize, sanitizeDocumentFileName, validateDocumentFile } from "./documents.js";

describe("document upload validation", () => {
  it("allows a supported PDF and routes it through the image resource for preview", () => {
    expect(validateDocumentFile("quarterly.pdf", "application/pdf", 1024)).toMatchObject({
      extension: "pdf",
      resourceType: "image",
      mimeType: "application/pdf"
    });
  });

  it("rejects executable extensions, mismatched MIME types and files over the limit", () => {
    expect(() => validateDocumentFile("payload.exe", "application/octet-stream", 1024)).toThrow();
    expect(() => validateDocumentFile("report.pdf", "text/plain", 1024)).toThrow();
    expect(() => validateDocumentFile("large.pdf", "application/pdf", maxDocumentSize + 1)).toThrow();
  });

  it("strips path components from saved file names", () => {
    expect(sanitizeDocumentFileName("C:\\private\\report.pdf")).toBe("report.pdf");
  });

  it("keeps the Cloudinary folder in the asset ID while signing the upload ID", () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
    vi.stubEnv("CLOUDINARY_API_KEY", "test-key");
    vi.stubEnv("CLOUDINARY_API_SECRET", "test-secret");
    try {
      const signed = createSignedUploadParams("raw", "txt");
      expect(signed.public_id).toMatch(/^[0-9a-f-]+\.txt$/i);
      expect(signed.assetPublicId).toBe(`${documentFolder}/${signed.public_id}`);
      expect(signed.folder).toBe(documentFolder);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("document access decisions", () => {
  const document = {
    uploadedBy: "uploader",
    accessLevel: "SELECTED_EMPLOYEES" as const,
    allowedEmployees: ["uploader", "allowed"]
  };

  it("allows only selected employees and the uploader for selected access", async () => {
    await expect(canAccessDocument(document, { id: "allowed", role: "EMPLOYEE" })).resolves.toBe(true);
    await expect(canAccessDocument(document, { id: "outsider", role: "EMPLOYEE" })).resolves.toBe(false);
    await expect(canAccessDocument(document, { id: "uploader", role: "EMPLOYEE" })).resolves.toBe(true);
  });

  it("reserves Super Admin-only documents for Super Admin", async () => {
    const restricted = { ...document, accessLevel: "SUPER_ADMIN_ONLY" as const };
    await expect(canAccessDocument(restricted, { id: "uploader", role: "EMPLOYEE" })).resolves.toBe(false);
    await expect(canAccessDocument(restricted, { id: "admin", role: "SUPER_ADMIN" })).resolves.toBe(true);
  });

  it("grants department access only to matching department members", async () => {
    const restricted = { ...document, accessLevel: "DEPARTMENT_ONLY" as const, departmentId: "dept-1" };
    await expect(canAccessDocument(restricted, { id: "other", role: "EMPLOYEE", department: "dept-1" })).resolves.toBe(true);
    await expect(canAccessDocument(restricted, { id: "other", role: "EMPLOYEE", department: "dept-2" })).resolves.toBe(false);
  });
});
