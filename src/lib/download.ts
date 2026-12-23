/** Saves a file the server sent (its bytes and its name) to the administrator's computer. */
export function downloadFile(name: string, bytes: Uint8Array, type: string): void {
  // Copied: the bytes may be a view of a larger or shared buffer.
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The browser has taken the address by then.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
