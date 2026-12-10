import df$ from "defuss-query";

/** The visible buttons share a single download link. Each URL lives long enough for the browser to consume it. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = df$<HTMLAnchorElement>("#demo-download").attr("href", url).attr("download", filename);
  link[0]?.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
