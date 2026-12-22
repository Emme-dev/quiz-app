// Each quiz asks this many questions, or fewer if a category is small.
export const QUIZ_LENGTH = 10;

export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

export function toId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw httpError(404, 'We could not find that page.');
  return id;
}

export const field = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export const showDate = (ms) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });

export function showTime(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}
