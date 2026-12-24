import { safeImg } from "../core/util.js";

export const kinds = {
  friend: "teal",
  crew: "teal",
  family: "purple",
  love: "pink",
  rival: "red",
  enemy: "red",
  betrayal: "red",
  distrust: "red",
  job: "blue",
  patron: "blue",
  debt: "amber",
  favor: "amber",
  blackmail: "amber",
  watch: "purple",
  source: "purple",
  custom: "blue",
};
export const audiences = ["gm", "public", "owners", "team", "chosen"];
export const facts = ["fact", "rumor", "theory", "falseInfo"];
export const eligible = (a) => ["character", "mook"].includes(a?.type);
export const emptyBoard = () => ({ version: 1, nodes: [], links: [] });
export const pairKey = (a, b) => [a, b].sort().join(":");
const idOk = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const validText = (s, max) => typeof s === "string" && s.length <= max;
export function imagePath(raw) {
  if (typeof raw !== "string") return "";
  const src = safeImg(raw);
  if (!src || src.includes("\\") || src.startsWith("//")) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(src)) {
    try {
      const url = new URL(src);
      return ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
        ? src
        : "";
    } catch {
      return "";
    }
  }
  return src;
}

export function validMapStore(data) {
  if (data?.version !== 2 || !Array.isArray(data.maps) || !data.maps.length)
    return false;
  const seen = new Set();
  for (const map of data.maps) {
    if (
      !idOk(map?.id) ||
      seen.has(map.id) ||
      !validText(map.name, 60) ||
      !map.name.trim() ||
      typeof map.hidden !== "boolean" ||
      !validateBoard(map)
    )
      return false;
    seen.add(map.id);
  }
  return true;
}

// Keep old single boards intact until the first successful write.
export function asMapStore(data, defaultName) {
  if (validateBoard(data))
    return {
      version: 2,
      maps: [{ ...data, id: "main", name: defaultName, hidden: false }],
    };
  return validMapStore(data) ? data : null;
}

export function projectMap(store, mapId, actors, user, team) {
  const visible = store.maps.filter(
    (map) => user && (user.isGM || !map.hidden),
  );
  const current = visible.find((m) => m.id === mapId) ?? visible[0];
  const view = current ? project(current, actors, user, team) : emptyBoard();
  view.mapId = current?.id ?? "";
  view.maps = visible.map(({ id, name, hidden }) => ({ id, name, hidden }));
  return view;
}

export function personalMap(store, id) {
  // Old clients may only address the original board, never an arbitrary fallback.
  return store.maps.find(
    (map) => map.id === (id === undefined ? "main" : id) && !map.hidden,
  );
}

export function validateBoard(board) {
  if (
    board?.version !== 1 ||
    !Array.isArray(board.nodes) ||
    !Array.isArray(board.links)
  )
    return false;
  const ids = new Set();
  for (const n of board.nodes) {
    if (
      !idOk(n?.id) ||
      ids.has(n.id) ||
      (n.picture !== undefined &&
        (n.picture !== true ||
          !n.id.startsWith("pic_") ||
          !validText(n.name, 80) ||
          !n.name.trim() ||
          !imagePath(n.img) ||
          !["linked", "public", "gm"].includes(n.access))) ||
      (n.listed !== undefined && typeof n.listed !== "boolean") ||
      ![n.x, n.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 100000)
    )
      return false;
    ids.add(n.id);
  }
  const seen = new Set();
  for (const l of board.links) {
    if (
      !idOk(l?.id) ||
      seen.has(l.id) ||
      !ids.has(l.from) ||
      !ids.has(l.to) ||
      l.from === l.to ||
      !(audiences.includes(l.scope) || l.scope === "personal") ||
      !facts.includes(l.fact) ||
      !Object.hasOwn(kinds, l.kind) ||
      typeof l.kind !== "string" ||
      !validText(l.label, 48) ||
      (!l.label.trim() && l.kind === "custom") ||
      !validText(l.note, 2000) ||
      typeof l.directed !== "boolean" ||
      !Array.isArray(l.readers) ||
      !l.readers.every(idOk) ||
      (l.scope === "personal"
        ? !idOk(l.author) || l.readers.length !== 0
        : l.author !== undefined) ||
      (l.scope === "chosen" && !l.readers.length)
    )
      return false;
    seen.add(l.id);
  }
  return true;
}

function slot(i) {
  const side = Math.floor(Math.sqrt(i)),
    k = i - side * side;
  return {
    x: (k < side ? side : 2 * side - k) * 350,
    y: (k < side ? k : side) * 240,
  };
}
export function arrange(ids) {
  return Array.from(ids, (id, i) => ({ id, ...slot(i) }));
}
export function addNode(board, id, position) {
  let pos = position;
  if (board.nodes.some((n) => n.id === id)) return;
  let i = 0;
  while (!pos) {
    // Fill a square from the centre out, reusing holes left by removals.
    const candidate = slot(i++);
    if (
      !board.nodes.some(
        (n) =>
          Math.abs(n.x - candidate.x) < 162 &&
          Math.abs(n.y - candidate.y) < 120,
      )
    )
      pos = candidate;
  }
  board.nodes.push({ id, x: pos.x, y: pos.y });
}
export function addPicture(board, id, fields, position) {
  if (board.nodes.some((n) => n.id === id)) return;
  addNode(board, id, position);
  Object.assign(board.nodes.at(-1), {
    picture: true,
    name: fields.name,
    img: fields.img,
    access: fields.access,
  });
}
export function removeNode(board, id) {
  board.nodes = board.nodes.filter((n) => n.id !== id);
  board.links = board.links.filter((l) => l.from !== id && l.to !== id);
}

// Only the authenticated query sender (or the GM's local preview) selects a view.
// Do not forward the master layout, other recipients, or unfiltered Actor data.
export function project(board, actors, viewer, team = []) {
  const result = emptyBoard();
  if (!viewer) return result;
  const gm = viewer.isGM;
  const pictures = new Map(
    board.nodes.filter((n) => n.picture).map((n) => [n.id, n]),
  );
  const available = (id) =>
    pictures.has(id)
      ? gm || pictures.get(id).access !== "gm"
      : eligible(actors.get(id));
  const owns = (id) =>
    !pictures.has(id) && !!actors.get(id)?.testUserPermission(viewer, "OWNER");
  const visible = (l) => {
    if (gm) return true;
    switch (l.scope) {
      case "public":
        return true;
      case "owners":
        return owns(l.from) || owns(l.to);
      case "team":
        return team.some(owns);
      case "chosen":
        return l.readers.includes(viewer.id);
      case "personal":
        return l.author === viewer.id;
      default:
        return false;
    }
  };
  const shown = new Set();
  for (const l of board.links) {
    if (!available(l.from) || !available(l.to) || !visible(l)) continue;
    const { id, from, to, kind, label, directed, note, scope, fact } = l;
    result.links.push(
      gm ? l : { id, from, to, kind, label, directed, note, scope, fact },
    );
    shown.add(from);
    shown.add(to);
  }
  if (gm)
    result.nodes = board.nodes
      .filter((n) => available(n.id))
      .map((n) => ({ ...n }));
  else {
    for (const n of pictures.values())
      if (n.access === "public") shown.add(n.id);
    result.nodes = arrange(shown);
    // Sharing a name for the picker does not publish a node or any of its links.
    const listed = board.nodes
      .filter(
        (n) => !n.picture && n.listed === true && eligible(actors.get(n.id)),
      )
      .map((n) => ({ id: n.id, name: actors.get(n.id).name }));
    if (listed.length) result.listed = listed;
  }
  for (const n of result.nodes) {
    const picture = pictures.get(n.id);
    if (picture) {
      Object.assign(n, { picture: true, img: picture.img, name: picture.name });
      continue;
    }
    const actor = actors.get(n.id);
    n.name = actor.name;
    n.img = actor.img;
    n.pc = actor.hasPlayerOwner;
  }
  return result;
}

export function canSpeakAs(actor, user) {
  return (
    eligible(actor) &&
    !!user &&
    !user.isGM &&
    actor.testUserPermission(user, "OWNER")
  );
}

// Use the same rules in the form and again against the GM's current data.
export function personalChoices(view, actors, user) {
  const known = new Map(
    [...(view.listed ?? []), ...view.nodes].map((n) => [n.id, n.name]),
  );
  const sources = [];
  for (const a of actors.values()) {
    if (!eligible(a)) continue;
    const own = canSpeakAs(a, user);
    if (own) sources.push([a.id, a.name]);
    if (own || a.testUserPermission(user, "LIMITED")) known.set(a.id, a.name);
  }
  return { sources, targets: [...known] };
}

// Player projections already omit other authors' private links and all author IDs.
export function sheetRelations(view, actorId) {
  return view.links.filter(({ scope, from, to }) =>
    scope === "personal"
      ? from === actorId
      : scope !== "gm" &&
        audiences.includes(scope) &&
        (from === actorId || to === actorId),
  );
}

export const sheetLinkType = (link) =>
  link.kind === "custom" ? `custom:${link.label}` : link.kind;

export function filterSheetRelations(links, { kind, visibility }) {
  return links.filter((link) => {
    if (kind && sheetLinkType(link) !== kind) return false;
    if (visibility === "shared")
      return ["owners", "team", "chosen"].includes(link.scope);
    return !visibility || link.scope === visibility;
  });
}

export function changePersonal(board, actors, user, team, request, makeId) {
  if (!user?.active || user.isGM || !idOk(user.id) || !request) return null;
  const { action, id } = request;
  const index = board.links.findIndex(
    (l) => l.id === id && l.scope === "personal" && l.author === user.id,
  );
  if (action === "delete") {
    if (index < 0) return null;
    board.links.splice(index, 1);
    return { id };
  }
  if (action !== "create" && (action !== "edit" || index < 0)) return null;
  const { from, to, kind, directed, note, fact, label } = request;
  if (
    !idOk(from) ||
    !idOk(to) ||
    from === to ||
    !canSpeakAs(actors.get(from), user) ||
    (!eligible(actors.get(to)) &&
      !board.nodes.some((n) => n.picture && n.id === to)) ||
    typeof kind !== "string" ||
    !Object.hasOwn(kinds, kind) ||
    !facts.includes(fact) ||
    typeof directed !== "boolean" ||
    !validText(note, 2000) ||
    !validText(label, 48) ||
    (kind === "custom" && !label.trim())
  )
    return null;
  const visible = project(board, actors, user, team);
  if (
    !personalChoices(visible, actors, user).targets.some(
      ([target]) => to === target,
    )
  )
    return null;
  // Neither identity, visibility, nor a new record ID can be set by the sender.
  const link = {
    id: action === "create" ? makeId() : id,
    from,
    to,
    kind,
    directed,
    fact,
    note: note.trim(),
    label: kind === "custom" ? label.trim() : "",
    scope: "personal",
    author: user.id,
    readers: [],
  };
  addNode(board, from);
  addNode(board, to);
  if (action === "create") board.links.push(link);
  else board.links[index] = link;
  return { id: link.id, from, to };
}
