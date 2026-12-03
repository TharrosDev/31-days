import { useEffect } from "react";

// Next's metadata <title> can land after the first effect and overwrite it, so the title is set again shortly after.
export function useDocumentTitle(title) {
  useEffect(() => {
    if (title === null) return;
    document.title = title;
    const id = window.setTimeout(() => (document.title = title), 500);
    return () => window.clearTimeout(id);
  }, [title]);
}
