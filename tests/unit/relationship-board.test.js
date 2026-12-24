import { describe, it, expect } from "vitest";
import {
  characterMap,
  geometry,
  neighborhood,
  point,
} from "../../src/modules/gm-console/relations/map-layout.js";
import {
  addNode,
  addPicture,
  imagePath,
  asMapStore,
  validMapStore,
  projectMap,
  personalMap,
  emptyBoard,
  project,
  validateBoard,
  removeNode,
  pairKey,
  changePersonal,
  personalChoices,
  sheetRelations,
  filterSheetRelations,
  sheetLinkType,
} from "../../src/modules/gm-console/relations/model.js";
function fixture() {
  const board = emptyBoard();
  const actors = new Map();
  for (const id of ["A", "B", "C"]) {
    addNode(board, id);
    actors.set(id, {
      id,
      type: id === "A" ? "character" : "mook",
      img: id + ".png",
      name: "Person " + id,
      hasPlayerOwner: id === "A",
      testUserPermission: (u, p) =>
        u.id === "owner" && id === "A" && p === "OWNER",
    });
  }
  const link = {
    id: "work",
    kind: "job",
    fact: "fact",
    scope: "public",
    from: "A",
    to: "B",
    label: "",
    note: "",
    readers: [],
    directed: false,
  };
  board.links.push(
    link,
    {
      ...link,
      id: "debt",
      kind: "debt",
      scope: "owners",
      from: "B",
      to: "A",
      directed: true,
    },
    { ...link, id: "private", scope: "chosen", readers: ["reader", "other"] },
    {
      ...link,
      id: "secret",
      kind: "watch",
      scope: "gm",
      note: "hidden",
      from: "C",
    },
    { ...link, id: "crew", scope: "team" },
  );
  return { board, actors };
}
describe("Relationship board", () => {
  it("keeps a personal relationship with its author, independently of participants and co-owners", () => {
    const { board, actors } = fixture();
    const owner = { id: "owner", active: true };
    const other = { id: "second", active: true };
    const send = (user, request) =>
      changePersonal(board, actors, user, [], request, () => "created");
    const create = {
      ...board.links[0],
      action: "create",
      author: other.id,
      readers: [other.id],
      scope: "public",
      note: "private note",
    };
    actors.get("A").testUserPermission = () => true;
    actors.get("B").testUserPermission = (u) => u.id === other.id;
    expect(send(owner, create)).toEqual({ id: "created", from: "A", to: "B" });
    expect(validateBoard(board)).toBe(true);
    expect(board.links.at(-1)).toMatchObject({
      scope: "personal",
      author: owner.id,
      readers: [],
    });
    expect(JSON.stringify(project(board, actors, other))).not.toContain(
      "private note",
    );
    expect(project(board, actors, owner).links.at(-1).note).toBe(
      "private note",
    );
    expect(project(board, actors, { isGM: true }).links.at(-1).author).toBe(
      owner.id,
    );
    const edit = { ...create, action: "edit", id: "created", note: "changed" };
    expect(send(other, edit)).toBeNull();
    expect(send(owner, { ...edit, id: "work" })).toBeNull();
    expect(send(owner, edit)).toBeTruthy();
    expect(board.links.at(-1).note).toBe("changed");
    actors.get("A").testUserPermission = (u) => u.id === other.id;
    expect(send(owner, edit)).toBeNull();
    expect(JSON.stringify(project(board, actors, other))).not.toContain(
      "changed",
    );
    expect(send(other, { action: "delete", id: "created" })).toBeNull();
    expect(send(owner, { action: "delete", id: "created" })).toBeTruthy();
    expect(board.links).toHaveLength(5);
  });
  it("allows disclosed contacts from an empty board without revealing GM-only records", () => {
    const { actors } = fixture();
    const board = emptyBoard(),
      user = { id: "owner", active: true };
    addNode(board, "C");
    const item = {
      from: "A",
      to: "C",
      kind: "custom",
      label: "Partner",
      note: "text",
      directed: true,
      fact: "rumor",
      action: "create",
    };
    const save = (delta) =>
      changePersonal(
        board,
        actors,
        user,
        [],
        { ...item, ...delta },
        () => "personal",
      );
    expect(save({})).toBeNull();
    board.nodes[0].listed = true;
    const view = project(board, actors, user);
    expect(view.nodes).toEqual([]);
    expect(
      personalChoices(view, actors, user).targets.map(([id]) => id),
    ).toEqual(["C", "A"]);
    for (const delta of [
      { from: "B" },
      { to: "B" },
      { to: "A" },
      { note: "a".repeat(2001) },
      { fact: "secret" },
      { label: " " },
      { kind: "unknown" },
    ])
      expect(save(delta)).toBeNull();
    expect(board.nodes).toHaveLength(1);
    expect(save({})).toBeTruthy();
    expect(validateBoard(board)).toBe(true);
    expect(project(board, actors, { id: "reader" }).nodes).toHaveLength(0);
    const imported = structuredClone(board);
    imported.links[0].scope = "public";
    expect(validateBoard(imported)).toBe(false);
    delete board.links[0].author;
    expect(validateBoard(board)).toBe(false);
  });
  it("accepts an accessible sheet without advertising any GM-only names", () => {
    const { actors } = fixture(),
      user = { id: "owner", active: true };
    actors.get("B").testUserPermission = (_user, level) => level === "LIMITED";
    const { sources, targets } = personalChoices(emptyBoard(), actors, user);
    expect(sources.map(([id]) => id)).toEqual(["A"]);
    expect(targets.map(([id]) => id)).toEqual(["A", "B"]);
  });
  it("selects only visible links, independent of direction or multiplicity", () => {
    const { board, actors } = fixture();
    const ids = (id) =>
      project(board, actors, { id }, ["A"]).links.map((l) => l.id);
    expect(ids("owner")).toEqual(["work", "debt", "crew"]);
    expect(ids("reader")).toEqual(["work", "private"]);
    expect(ids("stranger")).toEqual(["work"]);
    expect(project(board, actors, { isGM: true }).links).toHaveLength(5);
    expect(project(board, actors, null)).toEqual(emptyBoard());
    expect(pairKey("B", "A")).toBe(pairKey("A", "B"));
  });
  it("omits hidden actors, saved positions, recipients and sheet data", () => {
    const { board, actors } = fixture();
    board.nodes[0].x = 4871;
    actors.get("A").system = { secret: "classified" };
    const result = project(board, actors, { id: "reader" });
    expect(result.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(JSON.stringify(result)).not.toMatch(
      /hidden|4871|other|readers|classified|C.png/,
    );
    expect(board.nodes[0].x).toBe(4871);
  });
  it("reads portrait and name live, deduplicates adds, removes only related links", () => {
    const { board, actors } = fixture();
    addNode(board, "A");
    expect(board.nodes).toHaveLength(3);
    const a = actors.get("A");
    a.img = "арт.webp";
    a.name = "Новый";
    expect(project(board, actors, { id: "reader" }).nodes[0]).toMatchObject({
      name: a.name,
      img: a.img,
    });
    expect(board.nodes[0]).not.toHaveProperty("img");
    removeNode(board, "A");
    expect(board.links.map((l) => l.id)).toEqual(["secret"]);
    expect(actors.has("A")).toBe(true);
    actors.delete("C");
    expect(project(board, actors, { isGM: true }).links).toHaveLength(0);
  });
  it("rejects malformed or ambiguous imports", () => {
    const { board } = fixture();
    expect(validateBoard(board)).toBe(true);
    for (const delta of [
      { scope: "x" },
      { id: "crew" },
      { scope: "chosen", readers: [] },
      { to: "A" },
      { to: "deleted" },
      { kind: "constructor" },
      { kind: "custom", label: " " },
    ])
      expect(
        validateBoard({
          ...board,
          links: [{ ...board.links[0], ...delta }, ...board.links.slice(1)],
        }),
      ).toBe(false);
    expect(
      validateBoard({ ...board, nodes: [...board.nodes, board.nodes[0]] }),
    ).toBe(false);
  });
});

describe("multiple maps and picture nodes", () => {
  it("reads legacy boards and round trips all maps without merging identical actors", () => {
    const { board, actors } = fixture();
    const original = structuredClone(board);
    const store = asMapStore(board, "Original");
    const extra = { ...emptyBoard(), id: "next", name: "B", hidden: false };
    store.maps.push(extra);
    addNode(extra, "A", { x: 111, y: 222 });
    expect(board).toEqual(original);
    const copy = asMapStore(JSON.parse(JSON.stringify(store)), "Main");
    expect(copy).toEqual(store);
    expect(projectMap(copy, "next", actors, { isGM: true }).links).toEqual([]);
    expect(projectMap(copy, "main", actors, { isGM: true }).links).toEqual(
      original.links,
    );
    expect(validMapStore({ ...store, maps: [extra, extra] })).toBe(false);
    expect(validMapStore({ ...store, maps: [] })).toBe(false);
  });
  it("omits hidden maps and refuses stale personal writes instead of writing to a fallback", () => {
    const { board, actors } = fixture();
    const store = asMapStore(board, "Private map");
    store.maps[0].hidden = true;
    const owner = { id: "owner" };
    expect(projectMap(store, "main", actors, owner)).toMatchObject({
      mapId: "",
      maps: [],
      links: [],
      nodes: [],
    });
    store.maps.push({
      ...emptyBoard(),
      id: "safe",
      name: "Other",
      hidden: false,
    });
    const view = projectMap(store, "main", actors, owner);
    expect(view.mapId).toBe("safe");
    expect(JSON.stringify(view)).not.toContain("Private map");
    expect(personalMap(store, "main")).toBeUndefined();
    expect(personalMap(store, "deleted")).toBeUndefined();
    expect(personalMap(store, undefined)).toBeUndefined();
    expect(personalMap(store, "safe")).toBe(store.maps[1]);
  });
  it("shares linked pictures only through visible links, supports private links and removes all incident edges", () => {
    const { board, actors } = fixture();
    const owner = { id: "owner", active: true };
    addPicture(board, "pic_x", {
      name: "Evidence",
      img: "icons/x.webp",
      access: "linked",
    });
    const pic = board.nodes.at(-1);
    board.links.push({
      ...board.links[0],
      id: "only",
      scope: "chosen",
      readers: ["owner"],
      to: pic.id,
    });
    expect(validateBoard(board)).toBe(true);
    expect(
      JSON.stringify(project(board, actors, { id: "other" })),
    ).not.toContain("Evidence");
    const req = { ...board.links[0], to: pic.id, action: "create" };
    expect(
      changePersonal(board, actors, owner, [], req, () => "mine"),
    ).toBeTruthy();
    expect(project(board, actors, owner).nodes.at(-1)).toMatchObject({
      picture: true,
      name: "Evidence",
    });
    pic.access = "gm";
    expect(
      changePersonal(board, actors, owner, [], req, () => "again"),
    ).toBeNull();
    expect(JSON.stringify(project(board, actors, owner))).not.toContain(
      "pic_x",
    );
    expect(project(board, actors, { isGM: true }).nodes.at(-1)).toEqual(pic);
    removeNode(board, pic.id);
    expect(board.links).toHaveLength(5);
  });
  it("shows a publicly listed picture without requiring an actor or a connection", () => {
    const board = emptyBoard();
    addPicture(board, "pic_1", {
      img: "https://example.org/a.png",
      name: "HQ",
      access: "public",
    });
    expect(project(board, new Map(), { id: "player" }).nodes[0].name).toBe(
      "HQ",
    );
    for (const bad of [
      "",
      "data:text/html,test",
      "javascript:bad()",
      "file:///tmp/foo",
      "//bad",
      null,
    ]) {
      expect(imagePath(bad)).toBe("");
      board.nodes[0].img = bad;
      expect(validateBoard(board)).toBe(false);
    }
  });
});

describe("relationship map", () => {
  it("uses only the filtered character's participants and never copies the master layout", () => {
    const { board, actors } = fixture();
    const view = project(board, actors, { id: "reader" });
    const people = new Map(view.nodes.map((n) => [n.id, n]));
    const links = filterSheetRelations(sheetRelations(view, "A"), {
      visibility: "shared",
    });
    const map = characterMap("A", people, links);
    expect(map.links.map((l) => l.id)).toEqual(["private"]);
    expect(map.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(map.nodes[1].img).toBe("B.png");
    expect(map.nodes[1].x).not.toEqual(people.get("B").x);
    expect(JSON.stringify(map)).not.toContain("hidden");
  });
  it("keeps reverse, mutual and parallel links distinct and bends one without changing the others", () => {
    const { board, actors } = fixture();
    const view = project(board, actors, { id: "owner" }, ["A"]);
    const geo = (bends) =>
      geometry(view.nodes, view.links, bends, (l) => l.kind);
    const initial = geo(new Map());
    expect(initial).toHaveLength(3);
    expect(new Set(initial.map((g) => g.box.y)).size).toBe(3);
    const bent = geo(new Map([["debt", 110]]));
    expect(bent[0].ctrl).toEqual(initial[0].ctrl);
    expect(bent[1].ctrl).not.toEqual(initial[1].ctrl);
    expect(bent[1].box).toMatchObject(point(bent[1], 0.5));
    expect(bent[1].start.x).toBeGreaterThan(bent[1].end.x);
    expect(bent[0].start.x).toBeLessThan(bent[0].end.x);
  });
  it("highlights only immediate neighbors or links inside a selection", () => {
    const { board } = fixture();
    expect([...neighborhood(board.links, ["A"]).nodes]).toEqual(["A", "B"]);
    expect([...neighborhood(board.links, ["B", "C"]).edges]).toEqual([
      "secret",
    ]);
  });
});

describe("personal connections on character sheets", () => {
  it("combines type and visibility only within the viewer's sheet links", () => {
    const { board, actors } = fixture();
    board.links.push({
      ...board.links[0],
      id: "mine",
      scope: "personal",
      author: "owner",
    });
    const links = sheetRelations(
      project(board, actors, { id: "owner" }, ["A"]),
      "A",
    );
    const ids = (kind, visibility) =>
      filterSheetRelations(links, { kind, visibility }).map((l) => l.id);
    expect(ids()).toEqual(["work", "debt", "crew", "mine"]);
    expect(ids("job")).toEqual(["work", "crew", "mine"]);
    expect(ids("", "shared")).toEqual(["debt", "crew"]);
    expect(ids("job", "personal")).toEqual(["mine"]);
    expect(ids("job", "public")).toEqual(["work"]);
    expect(ids("job", "shared")).toEqual(["crew"]);
    expect(ids("debt", "public")).toEqual([]);
    const chosen = sheetRelations(
      project(board, actors, { id: "reader" }),
      "A",
    );
    expect(
      filterSheetRelations(chosen, { visibility: "shared" }).map((l) => l.id),
    ).toEqual(["private"]);
  });

  it("filters custom relationship names independently of built-in types and each other", () => {
    const links = [
      { kind: "custom", label: "job" },
      { kind: "custom", label: "Old contact" },
      { kind: "job" },
    ];
    expect(
      filterSheetRelations(links, { kind: sheetLinkType(links[0]) }),
    ).toEqual([links[0]]);
    expect(filterSheetRelations(links, { kind: "job" })).toEqual([links[2]]);
  });

  it("shows both directions of visible shared links and only outgoing personal links", () => {
    const { board, actors } = fixture();
    const personal = { ...board.links[0], scope: "personal", author: "owner" };
    board.links = [
      ...board.links,
      { ...board.links[0], id: "unrelated", from: "B", to: "C" },
      { ...board.links[0], id: "hidden", scope: "gm" },
      { ...personal, id: "first" },
      { ...personal, id: "second", kind: "debt" },
      { ...personal, id: "other", author: "another" },
      { ...personal, id: "incoming", from: "B", to: "A" },
    ];
    const ids = (user, team) =>
      sheetRelations(project(board, actors, user, team), "A").map((l) => l.id);
    expect(ids({ id: "owner" })).toEqual(["work", "debt", "first", "second"]);
    expect(ids({ id: "owner" }, ["A"])).toContain("crew");
    expect(ids({ id: "another" })).toEqual(["work", "other"]);
    expect(ids({ id: "reader" })).toEqual(["work", "private"]);
    expect(ids({ isGM: true })).toEqual([
      "work",
      "debt",
      "private",
      "crew",
      "first",
      "second",
      "other",
    ]);
  });

  it("rejects personal edits and deletes on all shared links, even for an owner and chosen reader", () => {
    const { board, actors } = fixture();
    const user = { id: "owner", active: true };
    board.links.find((l) => l.scope === "chosen").readers.push(user.id);
    const before = structuredClone(board);
    const visible = sheetRelations(project(board, actors, user, ["A"]), "A");
    expect(visible).toHaveLength(4);
    for (const { id } of visible) {
      for (const action of ["edit", "delete"]) {
        expect(
          changePersonal(board, actors, user, ["A"], {
            ...board.links[0],
            id,
            action,
            note: "edited",
          }),
        ).toBeNull();
      }
    }
    expect(board).toEqual(before);
  });
});
