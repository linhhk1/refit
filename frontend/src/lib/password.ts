/** The backend's password rule: at least 8 characters, with letters and digits. */
export const passwordOk = (v: string) => v.length >= 8 && /\d/.test(v) && /[a-zA-Z]/.test(v);

/** The change-password meter: how many of its 3 bars light up, and the words beside them. */
export function passwordStrength(v: string): { bars: 0 | 1 | 2 | 3; label: string } {
  if (v.length < 8) return { bars: 0, label: "Quá ngắn" };
  if (!passwordOk(v)) return { bars: 1, label: "Cần có cả chữ và số" };
  return v.length >= 12 || /[^a-zA-Z0-9]/.test(v) ? { bars: 3, label: "Mạnh" } : { bars: 2, label: "Khá" };
}
