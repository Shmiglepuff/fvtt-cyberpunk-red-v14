// Map and picture controls adapted from Vedmak's relation-map-ui (4b6d4005).
import { esc as e } from "../core/util.js";
import { ask, options, confirmAction } from "./forms.js";
import { addPicture, emptyBoard, imagePath } from "./model.js";
import { saveMaps, saveBoard } from "./store.js";
import { t } from "./labels.js";

export function mapSelector(maps, id, disabled = false) {
  if (!maps?.length) return "";
  return `<select class="rb-maps" aria-label="${t("map")}" ${disabled ? "disabled" : ""}>${options(
    maps.map((m) => [m.id, (m.hidden ? "🔒 " : "") + m.name]),
    id,
  )}</select>`;
}

export async function mapDialog(old) {
  const form = await ask(
    old ? "mapSettings" : "createMap",
    `<label>${t("mapName")}<input type="text" name="mapName" maxlength="60" required autofocus value="${e(old?.name)}"></label>
    <label class="rb-check"><input type="checkbox" name="hidden" ${old?.hidden ? "checked" : ""}> ${t("hideMap")}</label>
    <small>${t("mapHint")}</small>`,
  );
  if (!form) return;
  const name = form.get("mapName").trim(),
    hidden = form.has("hidden");
  if (!name) throw Error(t("mapName"));
  const id = old?.id ?? foundry.utils.randomID();
  return saveMaps(({ maps }) => {
    if (
      maps.some(
        (m) => m.id !== id && m.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error(t("mapExists"));
    if (old) {
      const map = maps.find((m) => m.id === id);
      if (!map) throw Error(t("mapMissing"));
      Object.assign(map, { name, hidden });
    } else maps.push({ ...emptyBoard(), id, name, hidden });
    return id;
  });
}
export async function deleteMap(map) {
  if (
    !(await confirmAction("deleteMap", `«${map.name}». ${t("deleteMapHint")}`))
  )
    return;
  await saveMaps(({ maps }) => {
    const i = maps.findIndex((m) => m.id === map.id);
    if (i < 0 || maps.length < 2) throw Error(t("lastMap"));
    maps.splice(i, 1);
  });
}

function title(src) {
  let name = src.split(/[?#]/)[0].split("/").pop();
  try {
    name = decodeURIComponent(name);
  } catch {
    /* Keep the original file name. */
  }
  return (
    name
      .replace(/\.[a-z0-9]+$/i, "")
      .trim()
      .slice(0, 80) || t("picture")
  );
}
async function upload(file) {
  if (!game.user.can("FILES_UPLOAD")) throw Error(t("noUpload"));
  if (
    !file.type.startsWith("image/") ||
    !file.name.match(/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i)
  )
    throw Error(t("badImage"));
  const picker = foundry.applications.apps.FilePicker.implementation;
  const parent = `worlds/${game.world.id}`,
    dir = parent + "/relation-map";
  const listing = await picker.browse("data", parent);
  if (!listing.dirs.includes(dir)) await picker.createDirectory("data", dir);
  const unique = new File(
    [file],
    foundry.utils.randomID() + "." + file.name.split(".").pop().toLowerCase(),
    { type: file.type },
  );
  const result = await picker.upload(
    "data",
    dir,
    unique,
    {},
    { notify: false },
  );
  if (!result?.path) throw Error(t("badImage"));
  return result.path;
}
export async function pictureDialog(mapId, old, seed = {}, point) {
  const src = old?.img ?? seed.src ?? "";
  const name = old?.name ?? seed.name ?? (src ? title(src) : "");
  const content = `<div class="rb-picture-form">
    <div class="rb-image-preview"><i class="fa-solid fa-image"></i><img alt="" data-preview hidden></div>
    <label>${t("name")}<input type="text" name="caption" maxlength="80" value="${e(name)}" autofocus></label>
    <label>${t("imagePath")}<span class="rb-row"><input type="text" name="src" maxlength="500" value="${e(src)}" placeholder="icons/…  /  https://…"><button type="button" class="rb-browse" aria-label="${t("browse")}"><i class="fa-solid fa-folder-open"></i></button></span></label>
    <label>${t("file")}<input name="file" type="file" accept="image/*"></label>
    <label>${t("access")}<select name="access">${options(
      ["linked", "public", "gm"].map((v) => [v, t(v)]),
      old?.access ?? "linked",
    )}</select></label>
    <small>${t("imageHint")}</small></div>`;
  let localURL;
  const data = await ask(
    old ? "editImage" : "addImage",
    content,
    "save",
    (el) => {
      const path = el.querySelector('[name="src"]'),
        file = el.querySelector('[name="file"]'),
        preview = el.querySelector("[data-preview]");
      const update = () => {
        if (localURL) URL.revokeObjectURL(localURL);
        localURL = file.files.length ? URL.createObjectURL(file.files[0]) : "";
        const url = localURL || imagePath(path.value);
        preview.hidden = !url;
        if (url) preview.src = url;
        else preview.removeAttribute("src");
        el.querySelector('[data-action="apply"]').disabled =
          !url && !file.files.length;
      };
      path.onchange = () => {
        file.value = "";
        update();
      };
      file.onchange = () => {
        if (file.files.length) path.value = "";
        update();
      };
      el.querySelector(".rb-browse").onclick = () => {
        const Picker = foundry.applications.apps.FilePicker.implementation;
        new Picker({
          type: "image",
          current: path.value,
          callback: (p) => {
            path.value = p;
            path.onchange();
          },
        }).render({ force: true });
      };
      path.oninput = () => {
        el.querySelector('[data-action="apply"]').disabled =
          !imagePath(path.value) && !file.files.length;
      };
      update();
    },
  ).finally(() => {
    if (localURL) URL.revokeObjectURL(localURL);
  });
  if (!data) return;
  const file = data.get("file");
  const img = imagePath(file?.size ? await upload(file) : data.get("src"));
  if (!img) throw Error(t("badImage"));
  const fields = {
    img,
    name: data.get("caption").trim() || title(file?.size ? file.name : img),
    access: data.get("access"),
  };
  return saveBoard(mapId, (board) => {
    const id = old?.id ?? "pic_" + foundry.utils.randomID();
    if (old) {
      const n = board.nodes.find((n) => n.picture && n.id === id);
      if (!n) throw Error(t("mapMissing"));
      Object.assign(n, fields);
    } else addPicture(board, id, fields, point);
    return id;
  });
}

export async function dropPictures(mapId, files, point) {
  const ids = [];
  for (const file of files) {
    const img = await upload(file),
      id = "pic_" + foundry.utils.randomID();
    const x = point.x + (ids.length % 4) * 170,
      y = point.y + Math.floor(ids.length / 4) * 144;
    await saveBoard(mapId, (board) =>
      addPicture(
        board,
        id,
        { img, name: title(file.name), access: "linked" },
        { x, y },
      ),
    );
    ids.push(id);
  }
  return ids;
}
