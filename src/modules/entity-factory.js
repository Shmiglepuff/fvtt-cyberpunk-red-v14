// Actors
import CPRActor from "./actor/cpr-actor.js";
import CPRBlackIceActor from "./actor/cpr-black-ice.js";
import CPRCharacterActor from "./actor/cpr-character.js";
import CPRContainerActor from "./actor/cpr-container.js";
import CPRDemonActor from "./actor/cpr-demon.js";
import CPRMookActor from "./actor/cpr-mook.js";
import CPRItem from "./item/cpr-item.js";

// Items
import CPRAmmoItem from "./item/types/cpr-ammo.js";
import CPRArmorItem from "./item/types/cpr-armor.js";
import CPRClothingItem from "./item/types/cpr-clothing.js";
import CPRCyberdeckItem from "./item/types/cpr-cyberdeck.js";
import CPRCyberwareItem from "./item/types/cpr-cyberware.js";
import CPRDrugItem from "./item/types/cpr-drug.js";
import CPRGearItem from "./item/types/cpr-gear.js";
import CPRCriticalInjuryItem from "./item/types/cpr-injury.js";
import CPRNetArchItem from "./item/types/cpr-netarch.js";
import CPRProgramItem from "./item/types/cpr-program.js";
import CPRRoleItem from "./item/types/cpr-role.js";
import CPRSkillItem from "./item/types/cpr-skill.js";
import CPRUpgradeItem from "./item/types/cpr-upgrade.js";
import CPRVehicleItem from "./item/types/cpr-vehicle.js";
import CPRWeaponItem from "./item/types/cpr-weapon.js";

// Utilities
import { validateOverride } from "./system/overrides.js";

/**
 * Proxy factory dispatching Foundry Document instantiation/creation to the
 * concrete Cyberpunk RED Actor/Item subclass matching `data.type`.
 *
 * Installs `validateOverride` once per subclass prototype at factory creation
 * time (avoiding repeated prototype mutation & V8 IC invalidation per `new`).
 */
function factory(entities, baseClass) {
  for (const EntityClass of Object.values(entities)) {
    EntityClass.prototype.validate = validateOverride;
  }

  return new Proxy(baseClass, {
    construct: (_target, args) => {
      const [data, options] = args;
      const type = data?.type;
      const Constructor = entities[type];
      if (!Constructor) {
        throw new Error(`Unsupported Entity type for create(): ${type}`);
      }
      return new Constructor(data, options);
    },
    get: (target, prop, receiver) => {
      switch (prop) {
        case "create":
          return (data, options) => {
            if (Array.isArray(data)) {
              return baseClass.createDocuments(data, options);
            }
            const type = data?.type;
            const Constructor = entities[type];
            if (!Constructor) {
              throw new Error(`Unsupported Entity type for create(): ${type}`);
            }
            return Constructor.create(data, options);
          };
        case Symbol.hasInstance:
          return (instance) => {
            if (!instance || typeof instance !== "object") return false;
            const Constr = entities[instance.type];
            return Constr ? instance instanceof Constr : false;
          };
        default:
          return Reflect.get(target, prop, receiver);
      }
    },
  });
}

const actorTypes = {
  blackIce: CPRBlackIceActor,
  character: CPRCharacterActor,
  container: CPRContainerActor,
  demon: CPRDemonActor,
  mook: CPRMookActor,
};
export const actorConstructor = factory(actorTypes, CPRActor);

const itemTypes = {
  ammo: CPRAmmoItem,
  armor: CPRArmorItem,
  clothing: CPRClothingItem,
  criticalInjury: CPRCriticalInjuryItem,
  cyberdeck: CPRCyberdeckItem,
  cyberware: CPRCyberwareItem,
  drug: CPRDrugItem,
  gear: CPRGearItem,
  itemUpgrade: CPRUpgradeItem,
  netarch: CPRNetArchItem,
  program: CPRProgramItem,
  role: CPRRoleItem,
  skill: CPRSkillItem,
  vehicle: CPRVehicleItem,
  weapon: CPRWeaponItem,
};
export const itemConstructor = factory(itemTypes, CPRItem);
