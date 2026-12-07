export function parseRouteQuery(text) {
  const query = text.replace(/^(?:hey\s+)?(?:access\s+)?assistant[,:]?\s+/i, "").trim().replace(/[?.!]+$/, "");
  const clean = (place) => place.replace(/\s+(?:by|using)\s+(?:the\s+)?(?:bus|metro|train|public transport).*$/i, "").trim();
  const fromTo = query.match(/\bfrom\s+(.+?)\s+to\s+(.+)$/i);
  if (fromTo) return { from: clean(fromTo[1]), to: clean(fromTo[2]) };

  const reverse = query.match(/\b(?:reach|get|travel|go)\s+(?:to\s+)?(.+?)\s+from\s+(.+)$/i)
    || query.match(/\btake me to\s+(.+?)\s+from\s+(.+)$/i);
  if (reverse) return { from: clean(reverse[2]), to: clean(reverse[1]) };
  return null;
}
