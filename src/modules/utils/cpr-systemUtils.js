import {
  GetCompendiaByType,
  GetCompendiumDoc,
  GetCompendiumDocs,
  GetCompendiumIdByLabel,
  GetCoreCyberware,
  GetCoreSkills,
  GetDvTables,
  GetFolder,
  GetRollTables,
  SetDvTable,
  invalidateCompendiumCache,
} from "./system/compendium-utils.js";
import { GetThemes, SetTheme } from "./system/theme-utils.js";
import { GetAttackableSkills, GetMartialArtSkills } from "./system/skill-utils.js";
import {
  DisplayMessage,
  Format,
  FormatSourceDisplay,
  FormatSourceList,
  FormatSources,
  Localize,
  SortItemListByName,
  slugify,
} from "./system/i18n-text-utils.js";
import {
  GetDefaultImage,
  GetUserSetting,
  SetUserSetting,
  getPrototypeChain,
  getUserTargetedOrSelected,
} from "./system/settings-assets-utils.js";
import {
  GetEventDatum,
  getDocTypesFromMixin,
  getMixins,
  hasMixin,
  isNumeric,
} from "./system/schema-dom-utils.js";

/**
 * Facade exposing CPR-C system utilities across modular domain blocks under
 * `utils/system/`. Preserves 100% static API backwards compatibility.
 */
export default class CPRSystemUtils {
  /* COMPENDIA AND FOLDER UTILS */
  static invalidateCompendiumCache = invalidateCompendiumCache;

  static GetCompendiaByType = GetCompendiaByType;

  static GetCompendiumDoc = GetCompendiumDoc;

  static GetCompendiumDocs = GetCompendiumDocs;

  static GetCompendiumIdByLabel = GetCompendiumIdByLabel;

  static GetCoreSkills = GetCoreSkills;

  static GetCoreCyberware = GetCoreCyberware;

  static GetDvTables = GetDvTables;

  static SetDvTable = SetDvTable;

  static GetRollTables = GetRollTables;

  static GetFolder = GetFolder;

  /* THEME UTILS */
  static GetThemes = GetThemes;

  static SetTheme = SetTheme;

  /* SKILL UTILS */
  static GetMartialArtSkills = GetMartialArtSkills;

  static GetAttackableSkills = GetAttackableSkills;

  /* MESSAGE, I18N AND STRING UTILS */
  static DisplayMessage = DisplayMessage;

  static Localize = Localize;

  static Format = Format;

  static FormatSourceList = FormatSourceList;

  static FormatSources = FormatSources;

  static FormatSourceDisplay = FormatSourceDisplay;

  static slugify = slugify;

  static SortItemListByName = SortItemListByName;

  /* USER SETTINGS AND ASSET UTILS */
  static SetUserSetting = SetUserSetting;

  static GetUserSetting = GetUserSetting;

  static GetDefaultImage = GetDefaultImage;

  static getPrototypeChain = getPrototypeChain;

  static getUserTargetedOrSelected = getUserTargetedOrSelected;

  /* SCHEMA AND DOM UTILS */
  static getDocTypesFromMixin = getDocTypesFromMixin;

  static getMixins = getMixins;

  static hasMixin = hasMixin;

  static GetEventDatum = GetEventDatum;

  static isNumeric = isNumeric;
}
