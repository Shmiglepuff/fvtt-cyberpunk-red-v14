import { updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS,implants,remaining,tune} from "./rules.mjs";
import {slugify} from "../../modules/utils/system/i18n-text-utils.js";
import Armor from "../../modules/utils/ActorUtils.js";
import {profileOS} from "./corgo-runtime.mjs";
import {mods as additions,original} from "./corgo-logic.mjs";
import {finish} from "./corgo-actions.mjs";
export const flag=d=>d?.flags?.[ID]??{}, hack=d=>d?.flags?.[SYS]?.quickhack2077;
export const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
export const warn=s=>ui.notifications.warn(s);
export function guard(fn){return async(...args)=>{try{return await fn(...args)}catch(e){console.error(ID,e);ui.notifications.error("2077 · "+esc(e.message))}}}
const now=()=>({time:game.time.worldTime,combat:game.combat?.started?game.combat.id:null,round:game.combat?.round??0});
export const timer=seconds=>({...now(),seconds}), left=stamp=>remaining(stamp,now());
export const installed=i=>Boolean(i?.system.isInstalledInActor??i?.system.isInstalled);
export const hardware=(a,k)=>(a.itemTypes.cyberware??[]).filter(i=>flag(i).original===k&&installed(i)&&!blocked(i));
export function profile(i){
 const a=i.actor;
 return profileOS(i,tune(flag(i).original,{
  newton:hardware(a,"Newton Module").filter(x=>flag(x).pair===i.id).length,
  quantum:hardware(a,"Quantum Tuner").length&&hardware(a,"Newton Module").length,
  double:hardware(a,"Axolotl").some(x=>flag(x).pair===i.id),
  revulsor:hardware(a,"Revulsor").length,adreno:hardware(a,"Adreno-Trigger").length
 }));
}
export const deck=a=>a.itemTypes.cyberdeck?.find(d=>d.system.equipped==="equipped");
export const available=(a,key)=>a.effects.filter(e=>flag(e).implant===key&&!e.disabled&&!e.isSuppressed&&(!flag(e).stamp||left(flag(e).stamp)));
export function blocked(i){
 const a=i?.actor;
 if(!a)return false;
 const ids=new Set(a.effects.filter(e=>!e.disabled).flatMap(e=>hack(e)?.disabledCyberwareIds??(flag(e).jam?[flag(e).jam]:[])));
 const hit=id=>{if(id===i.id)return true;const host=a.items.get(id);return host?.system.installedItems?.list?.includes(i.id)};
 return [...ids].some(hit);
}
export function skill(a,k){
 const ru=game.i18n.localize("CPR.global.itemType.skill."+k);
 return a.itemTypes.skill?.find(i=>[i.name,flag(i).original,i.flags?.babele?.originalName].some(s=>s&&(s===ru||slugify(s)===k)));
}
const combatSkills={
 "Короткоствольное оружие":"handgun","Оружие ближнего боя":"meleeWeapon",
 "Рукопашный бой":"brawling","Автоогонь":"autofire","Стрельба из лука":"archery",
 "Длинноствольное оружие":"shoulderArms","Крупнокалиберное оружие":"heavyWeapons","Боевые искусства":"martialArts"
};
function matchWeapons(a){
 const known=new Map();
 for(const i of a.items){
  if(!flag(i).original||!i.system.weaponSkill)continue;
  const original=i._source.system.weaponSkill;
  const key=combatSkills[original]??slugify(original);
  if(!known.has(key))known.set(key,skill(a,key)?.name??original);
  i.system.weaponSkill=known.get(key);
 }
}
function path(a,k){
 if(["move","ref","dex","body","will","int","tech","cool"].includes(k))return "system.stats."+k+".value";
 if(["interface","universalDamageReduction","allActions","deathSavePenalty","maxHp","speed"].includes(k))return "bonuses."+k;
 return "bonuses."+(k==="initiative"?k:slugify(skill(a,k)?.name??k));
}
export async function make(a,name,mods,extra={},rounds=0,img="icons/svg/lightning.svg"){
 const cats={},situational={},changes=[];
 for(const [k,v] of Object.entries(mods)){
  if(!v)continue;
  const arts=k==="martialArts"?a.itemTypes.skill?.filter(i=>/martial arts|боев(ые|ое) искусств/i.test(i.name)):[];
  const paths=arts?.length?arts.map(i=>"bonuses."+slugify(i.name)):[path(a,k)];
  for(const key of paths){
   const j=changes.length;
   cats[j]=key.startsWith("system.")?"stat":k==="initiative"?"combat":"skill";
   situational[j]={isSituational:false,onByDefault:false};
   changes.push({key,type:"add",value:String(v),phase:"initial"});
  }
 }
 const data={name,img,system:{changes},flags:{[ID]:{...extra,owned:true},[SYS]:{changes:{cats,situational}}}};
 if(rounds)data.flags[ID].stamp=timer(rounds*3);
 const [effect]=await a.createEmbeddedDocuments("ActiveEffect",[data]);
 if(!effect)throw Error("Эффект не создан.");
 return effect;
}
// Keep other active speedware and the first-round Mox modifier when one effect ends.
function initiativeBase(a,c,skip){
 let base=c.initiative-Number(!!c.flags?.[game.system.id]?.mox);
 for(const effect of a.effects){
  const init=flag(effect).initiative;
  if(effect.id!==skip && flag(effect).owned && init?.combat===game.combat?.id && init.id===c.id && Number.isFinite(init.base))base-=init.after-init.before;
 }
 return base;
}
export async function activate(i){
 const a=i.actor,key=flag(i).original;let {rounds,delay,note,delta,os}=profile(i);
 if(!installed(i)||blocked(i))return warn("Имплант не установлен или отключён.");
 if(left(flag(i).cooldown))return warn("Имплант перезаряжается.");
 if(available(a,key).length>=(key==="RAM Upgrade"?3:1))return warn("Лимит активных имплантов.");
 if(key==="Reflex Tuner"&&a.getWoundState()!=="seriouslyWounded")return warn("Нужно тяжёлое ранение.");
 if(key==="Scar Coalescer"&&!["seriouslyWounded","mortallyWounded"].includes(a.getWoundState()))return warn("Нужно тяжёлое или смертельное ранение.");
 if(key==="Adrenaline Convertor"&&game.combat?.started&&game.combat.round>rounds)return warn("Действует только в начале боя.");
 const mods={},meta={implant:key,item:i.id,note};
 if(key==="Sandevistan"&&!os&&additions(i).includes("Sandevistan Overdrive System (SOS)")){
  const over=await foundry.applications.api.DialogV2.confirm({window:{title:"SOS · форсаж"},content:"<p>Инициатива +5 на 3 раунда и тройная перезарядка? Выберите «Нет» для обычной активации.</p>",rejectClose:false});
  if(over){rounds=rounds===40?6:3;delay*=3;delta=5;meta.note="SOS · инициатива +5"}
 }
 if(os){
  meta.os=os;
  const protectedBody=a.items.some(x=>installed(x)&&/cyberspine|киберпозвоноч/i.test(original(x)||x.name));
  const vulnerable=!protectedBody&&!await foundry.applications.api.DialogV2.confirm({window:{title:os},content:"<p>У персонажа полная замена тела (FBC) или киберпозвоночник?</p>",rejectClose:false});
  if(vulnerable&&key==="Berserk")meta.penalty=true;
  if(vulnerable&&["Falcon","Apogee","Baldur"].includes(os)){
   const r=await new Roll("1d6").evaluate();meta.loss=r.total;
  }
  if(os==="Reflex-Plus"&&!a.effects.some(e=>!e.disabled&&/synthcoke|синтко/i.test(e.name)))mods.ref=1;
 }
 if(key==="Scar Coalescer")mods.universalDamageReduction=2;
 if(key==="Kairos 6-M"){
  const list=a.itemTypes.skill??[];
  if(!list.length)return warn("В листе нет навыков.");
  const choice=await foundry.applications.api.DialogV2.prompt({
   window:{title:i.name},content:'<p>Для какой проверки вы потратили удвоенное время?</p><select name="sk">'+list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select>',
   ok:{label:"Выбрать",callback:(_,b)=>b.form.elements.sk.value},rejectClose:false
  });
  if(!choice)return;
  const sk=a.items.get(choice);mods[slugify(sk.name)]=2;meta.note=sk.name+" +2 · снимите после проверки";
 }
 if(key==="RAM Manager"){
  mods.interface=hardware(a,"RAM Reallocator").length?2:1;
  meta.note="Интерфейс +"+mods.interface+" до успеха или следующего хода";
 }
 if(key==="Adrenaline Convertor")mods.move=Math.max(0,Math.min(2,8-a.system.stats.move.value));
 const c=game.combat?.started&&game.combat.combatants.find(t=>t.actor?.uuid===a.uuid);
 if(delta){
  mods.initiative=delta;
  if(c&&Number.isFinite(c.initiative))meta.initiative={id:c.id,combat:game.combat.id,base:initiativeBase(a,c),before:c.initiative,after:c.initiative+delta};
 }
 const ef=await make(a,i.name,mods,meta,key==="Adrenaline Convertor"&&game.combat?.started?rounds+1-game.combat.round:rounds,i.img);
 try{
  if(meta.initiative)await game.combat.setInitiative(c.id,meta.initiative.after);
  if(delay)await updateFeatureFlag(i, ID, "cooldown",timer(delay));
  if(meta.loss)await a.update({"system.derivedStats.humanity.value":a.system.derivedStats.humanity.value-meta.loss});
 }catch(e){await ef.delete();throw e}
}
const writer=a=>a?.isOwner&&(game.users.activeGM??game.users.find(u=>u.active&&a.testUserPermission(u,"OWNER")))?.id===game.user.id;
const actors=()=>new Set([...game.actors,...(canvas?.tokens?.placeables??[]).map(t=>t.actor).filter(Boolean)]);
const busy=new Set();
async function clean(a){
 if(!writer(a)||busy.has(a.uuid))return;
 const bad=a.effects.filter(e=>{
  const f=flag(e);
  if(f.item&&f.implant){const i=a.items.get(f.item);if(!installed(i)||blocked(i))return true}
  return f.stamp&&!left(f.stamp);
 });
 if(!bad.length)return;
 busy.add(a.uuid);
 try{
  const expired=bad.filter(e=>!flag(e).dose);
  if(expired.length)await a.deleteEmbeddedDocuments("ActiveEffect",expired.map(e=>e.id));
  for(const e of bad.filter(x=>flag(x).dose))await finish(e);
 }finally{busy.delete(a.uuid)}
}
export function installEffects(){
 const ep=CONFIG.ActiveEffect.documentClass.prototype,base=ep.determineSuppression;
 ep.determineSuppression=function(...args){
  const res=base.apply(this,args),i=this.parent,a=i?.documentName==="Actor"?i:i?.actor;
  if(!a)return res;
  if(flag(this).managed||i!==a&&blocked(i))this.system.isSuppressed=true;
  if(flag(i).original||hack(this)){
   for(const [idx,c] of (this.system.changes??[]).entries()){
    const k=this._source.system?.changes?.[idx]?.key??c.key;
    if(k.startsWith("bonuses.")&&!["bonuses.autofire","bonuses.initiative","bonuses.deathSavePenalty","bonuses.maxHp","bonuses.singleShot","bonuses.aimedShot"].includes(k)){
     const sk=skill(a,k.slice(8));
     if(sk)c.key="bonuses."+slugify(sk.name);
    }
   }
  }
  return res;
 };
 const ap=CONFIG.Actor.documentClass.prototype,wound=ap.getWoundStateMods;
 ap.getWoundStateMods=function(...args){return available(this,"Berserk").length?0:wound.apply(this,args)};
 const sp=Armor.calculateArmorSP;
 Armor.calculateArmorSP=async function(i,l,...args){
  const v=await sp.call(this,i,l,...args);
  return v+(i?.actor&&["head","body"].includes(l)&&available(i.actor,"Scarab").length?2:0);
 };
 const prepare=ap.prepareDerivedData;
 ap.prepareDerivedData=function(...args){
  if(["character","mook"].includes(this.type))matchWeapons(this);
  const r=prepare.apply(this,args);
  for(const i of this.itemTypes.weapon??[]){
   if(!/melee/i.test(i.system.weaponType)||i._source.system.rof!==1)continue;
   if(i.system.handsReq!==2&&!i.system.isInstalled)continue;
   if(available(this,"Microrotors").length)i.system.rof=2;
  }
  return r;
 };
 const tick=guard(async()=>{for(const a of actors())if(a.effects?.some(e=>flag(e).stamp))await clean(a)});
 for(const h of ["updateWorldTime","updateCombat","ready","canvasReady"])Hooks.on(h,tick);
 for(const h of ["updateItem","deleteItem"])Hooks.on(h,guard(i=>{if(i.actor&&flag(i).original)return clean(i.actor)}));
 Hooks.on("createActiveEffect",guard(e=>{if(hack(e)?.disabledCyberwareIds)return clean(e.parent)}));
 Hooks.on("createChatMessage",guard(async m=>{
  if(!m.rolls?.some(r=>["CPRAttackRoll","CPRAimedAttackRoll","CPRAutofireRoll","CPRSuppressiveFireRoll"].includes(r.constructor.name)))return;
  const a=game.scenes.get(m.speaker?.scene)?.tokens.get(m.speaker?.token)?.actor??game.actors.get(m.speaker?.actor);
  if(!writer(a)||!m.author||!a.testUserPermission(m.author,"OWNER"))return;
  for(const e of available(a,"Optical Camo"))await e.delete();
 }));
 Hooks.on("preUpdateActor",(a,d,opt)=>{
  const hp=foundry.utils.getProperty(d,"system.derivedStats.hp.value")??d["system.derivedStats.hp.value"];
  if(Number.isFinite(hp)&&hp<a.system.derivedStats?.hp?.value){
   opt.nc77Hurt=true;
   opt.nc77Wound=a.getWoundState?.();
  }
 });
 Hooks.on("updateActor",guard(async(a,d,opt)=>{
  if(!opt.nc77Hurt||!writer(a))return;
  for(const e of available(a,"Optical Camo"))await e.delete();
  const i=hardware(a,"Scar Coalescer")[0];
  if(i&&opt.nc77Wound!==a.getWoundState()&&["seriouslyWounded","mortallyWounded"].includes(a.getWoundState())&&!left(flag(i).cooldown))await activate(i);
 }));
 Hooks.on("deleteActiveEffect",guard(async e=>{
  const a=e.parent,f=flag(e);
  if(!f.owned||a?.documentName!=="Actor"||!writer(a))return;
  const init=f.initiative,c=game.combat;
  if(init&&c?.id===init.combat&&c.combatants.get(init.id)?.actor?.uuid===a.uuid&&[2,3,4,5,6].includes(init.after-init.before)){
   const current=c.combatants.get(init.id),delta=init.after-init.before;
   if(Number.isFinite(init.base)?initiativeBase(a,current,e.id)===init.base+delta:current.initiative===init.after)await c.setInitiative(init.id,current.initiative-delta);
  }
  if(f.os==="Baldur"&&f.implant==="Berserk"&&f.stamp&&!left(f.stamp)){
   const hp=a.system.derivedStats.hp;
   if(hp.value<hp.max)await a.update({"system.derivedStats.hp.value":Math.min(hp.max,hp.value+5)});
  }
  if(f.link){
   const other=await fromUuid(f.peer);
   const p=other?.effects?.find(x=>flag(x).link===f.link&&flag(x).peer===a.uuid&&flag(x).owned);
   if(p&&other.isOwner)await p.delete();
  }
 }));
}
