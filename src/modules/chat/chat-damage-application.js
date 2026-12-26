import { damageDialog } from "../ops/battle.js";
export async function applyChatDamage(event) {
  try {
    return await damageDialog(event);
  } catch (error) {
    ui.notifications.error(error.message);
    console.error(error);
  }
}
