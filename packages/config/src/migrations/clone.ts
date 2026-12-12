/** Deep copy of a JSON value, so migration steps can never change their input. */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
