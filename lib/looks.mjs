// What the photos of a home show. A program cannot tell a furnished room from an empty one, so people look and write it in data/looks.json.
const ids = (h) => [h.id, ...(h.links || []).map((l) => l.id)];
export const lookOf = (looks, h) => ['full', 'some', 'outside', 'empty'].find((k) => ids(h).some((id) => looks[k]?.includes(id))) || null;
export const noteOf = (looks, h) => ids(h).map((id) => looks.notes?.[id]).find(Boolean) || '';
