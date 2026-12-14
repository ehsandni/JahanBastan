/** Keep valid zero values. Ignore empty or unannounced catalog fields. */
export function hasDetail<T>(value: T): value is NonNullable<T> {
  if (value == null) return false;
  const text = String(value).replace(/[\s\u200c-\u200f]+/g, "");
  return !!text && !/^(?:[-–—]+|نامشخص|اعلامنشده(?:است)?|اعلاممیشود|ثبتنشده(?:است)?|n\/a)[.۔]?$/i.test(text);
}
