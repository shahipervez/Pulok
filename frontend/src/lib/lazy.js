import { lazy } from "react";

/**
 * React.lazy that tries the import once more after a short pause. Safari aborts in-flight chunk/CSS preloads when you
 * navigate, which makes the first import fail although the file is fine; the retry then succeeds. A file that is
 * really gone (an old chunk after a new deploy) fails twice and reaches the ErrorBoundary, which reloads the site once.
 */
export function lazyRetry(factory, pause = 400) {
  return lazy(() => factory().catch(() => new Promise((ok) => setTimeout(ok, pause)).then(factory)));
}
