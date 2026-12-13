export const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

export async function api(path: string, options: RequestInit = {}) {
  const response = await fetch(`${apiBaseUrl}/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Request failed") as Error & { code?: string };
    error.code = data.code;
    throw error;
  }
  return data;
}
