import { feature } from "../../../modules/night-city/registry.js";
/**
 * Entrypoint for `cpr-agent-net` — Night City Agent OS & CitiNet for Foundry VTT v14.
 */

import { APP_ROUTES, MODULE_ID } from "./data/constants.js";
import { npcSide } from "./state/citi-dm.js";
import { registerModuleSettings } from "./settings.js";
import { registerKeybindings, registerUiHooks } from "./hooks.js";
import {
  dispatchAction,
  ensureStarterPackSeeded,
  getActivePersona,
  getLiveDirectory,
  getWorldState,
  markChatRead,
  onHoloCallEvent,
  onStateChange,
  onToastEvent,
  onTypingChange,
  registerSocketListener,
  setActivePersona,
  startHoloCall,
} from "./state/socket-sync.js";
import agentPhoneApp from "./ui/phone-app.js";
import { configureTopBar, syncTopBarButton } from "./ui/top-bar.js";
import hudNotifications from "./ui/hud-notifications.js";
import holoCallHud from "./ui/holo-call-hud.js";
import { received,sharedClue } from "./ui/story.js";
import { flagOf } from "./state/darknet.js";
import { updateMarketViews } from "./ui/darknet.js";
import holoSynth from "./audio/holo-synth.js";

export function register() {
  registerModuleSettings();
  registerKeybindings();
  registerUiHooks();

  configureTopBar({
    onToggle: () => agentPhoneApp.toggle(),
    isOpen: () => agentPhoneApp.isOpen,
  });

  const mod = feature(MODULE_ID);
  if (mod) {
    mod.api = Object.freeze({
      open: (route, params) => agentPhoneApp.open(route, params),
      openNetwatch: async () => game.user.isGM && (await import("./ui/netwatch.js")).openNetwatch(agentPhoneApp),
      close: () => agentPhoneApp.close(),
      toggle: () => agentPhoneApp.toggle(),
      openChat: (chatId) => agentPhoneApp.open(APP_ROUTES.CHAT_THREAD, { chatId }),
      openCitiNet: (postId) => agentPhoneApp.open(APP_ROUTES.CITINET, postId ? { postId } : {}),
      openNews: () => agentPhoneApp.open(APP_ROUTES.NEWS),
      openDarknet: () => agentPhoneApp.open(APP_ROUTES.DARKNET),
      getContacts: () => getLiveDirectory(),
      getWorldState: () => getWorldState(),
      getActivePersona: () => getActivePersona(),
      setActivePersona: (id) => setActivePersona(id),
      dispatch: (action, payload) => dispatchAction(action, payload),
      startHoloCall: (opts) => startHoloCall(opts),
    });
  }


Hooks.once("ready", async () => {
  registerSocketListener();
  for(const hook of ["updateChatMessage","deleteChatMessage"]){
    Hooks.on(hook, message=>{
      if(flagOf(message) && message.whisper?.includes(game.user.id)){
        updateMarketViews(agentPhoneApp,message,hook);
      }
    });
  }
  Hooks.on("createChatMessage", (message) => {
    const move = flagOf(message);
    if (move && message.whisper?.includes(game.user.id)) {
      if (["sell","buy","agree"].includes(move.kind) && !move.channel && game.user.isGM &&
          game.users.activeGM?.id === game.user.id && message.isContentVisible && !message.author?.isGM) {
        void dispatchAction("market", move.kind==="agree" ? { op: "match", messageId: message.id } : {op:"contest",id:message.id})
          .catch(err => globalThis.ui?.notifications?.warn("Торг · " + err.message));
      }
      updateMarketViews(agentPhoneApp, message, "createChatMessage");
    }
    if(sharedClue(message) && agentPhoneApp.route===APP_ROUTES.STORY)agentPhoneApp.refresh();
    const info=received(message);
    if(!info)return;
    holoCallHud.handleCallEvent({callId:info.callId,phase:"line",senderName:info.name,text:info.line});
    if(agentPhoneApp.route===APP_ROUTES.STORY)agentPhoneApp.refresh();
  });
  await ensureStarterPackSeeded();
  holoSynth.preloadRingtone();

  hudNotifications.init({
    onNavigate: (route, params) => agentPhoneApp.open(route, params),
  });

  const viewedChat=()=>agentPhoneApp.route===APP_ROUTES.CHAT_THREAD ? agentPhoneApp.activeChatId
    : agentPhoneApp.modal?.op==="private" ? agentPhoneApp.modal.chatId : "";
  let seenMessage="";
  onStateChange(() => {
    agentPhoneApp.refresh();
    const id=agentPhoneApp.isOpen && viewedChat();
    if(id){
      const chat=getWorldState().chats.find(c=>c.id===id);
      const npc=npcSide(chat);
      const last=chat?.messages?.at(-1);
      if(npc && last && last.id!==seenMessage){
        const me=game.user.isGM?npc:getActivePersona().id;
        if(chat.memberIds.includes(me) && last.senderId!==me && last.timestamp>(chat.readBy?.[me]||0)){
          seenMessage=last.id;
          void markChatRead(id);
        }
      }
    }
    holoCallHud.syncDockSide();
    hudNotifications.relayout();
  });

  onTypingChange((chatId) => {
    if (agentPhoneApp.isOpen && agentPhoneApp.activeChatId === chatId) {
      agentPhoneApp.refresh();
    }
  });

  onToastEvent((evt) => {
    hudNotifications.handleIncomingToast(evt, {
      isPhoneOpen: agentPhoneApp.isOpen,
      activeChatId: viewedChat(),
    });
    syncTopBarButton();
  });

  onHoloCallEvent((evt) => {
    holoCallHud.handleCallEvent(evt);
    if (evt?.callId && evt.phase !== "line") agentPhoneApp.recordCall(evt);
  });

  syncTopBarButton();
});

}
