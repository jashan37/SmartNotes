// Lets any part of the app show an error in the banner, including code that runs outside React
// (for example the editor's paste handler).
export const ERROR_EVENT = 'smartnotes:error';

export function reportError(message) {
  window.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: message }));
}
