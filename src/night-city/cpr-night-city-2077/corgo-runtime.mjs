import { updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS} from "./rules.mjs";
import {flag,skill,warn,available,installed,blocked,hardware,guard,left} from "./effects.mjs";
import {humanityShift,original,children,rule,mods,project,conflict,armorPenalty,choices} from "./corgo-logic.mjs";
import {getEquippedArmors} from "../../modules/actor/blocks/actor-armor-queries.js";
import CPRChat from "../../modules/chat/cpr-chat.js";
const applying=new WeakMap();
const scoped=new WeakSet(), shots=new WeakMap(), modes=new WeakMap(), use=new WeakMap();
const changed=(o,k,wrapper)=>{if(typeof o[k]==="function")o[k]=wrapper(o[k])};
const charge=r=>r.rollCardExtraArgs?.cp2077Mode==="charged"||r.cp2077Mode==="charged";
export function turn(){
 const c=game.combat;
 return c?.started?[c.id,c.round,c.turn].join("/"):"free:"+Math.floor(game.time.worldTime);
}
const current=i=>{const x=shots.get(i);return x?.turn===turn()?x:null};
export const select=(i,options)=>{use.set(i,{options,turn:turn()});shots.delete(i)};
export function selected(i){return use.get(i)?.turn===turn()?use.get(i).options:{}}
export function ready(i){return ["weapon","cyberware","itemUpgrade"].includes(i.type)&&(original(i)||mods(i).length||children(i).some(x=>original(x)))}
export function context(i,mode="attack",damage=false){
 const a=i.actor,ammoItem=children(i).find(x=>x.type==="ammo"),loaded=original(ammoItem);
 const saved=damage?current(i):null;
 const target=game.user?.targets?.size===1?[...game.user.targets][0].actor:null;
 const armor=target?.itemTypes.armor?.filter(x=>x.system.equipped==="equipped"&&x.system.isBodyLocation)??[];
 const p=mods(i),f=flag(i),r=rule(i);
 const cfg={mode,cocked:f.cocked,folded:f.folded&&(r.fold||p.some(x=>["Folding Structure","Collapsible Frame","Flexible Grip"].includes(x))),
  justOpened:game.combat?.started&&f.unfolded===turn(),needsBolt:f.needsBolt,
  zenith:!!game.combat?.started&&(r.zenith||p.includes("Zenith"))&&f.zenith!==game.combat.id,
  tuning:flag(children(i).find(x=>original(x)==="Weapon Tuning")).tuning,armored:armor.some(x=>(x.system.bodyLocation?.sp??0)>(x.system.bodyLocation?.ablation??0)),ammo:i.system.magazine?.value,parts:p,body:(a?.getStat?.("body")??0)+Math.min(3,hardware(a,"Clutch Padding").length*(hardware(a,"Isometric Stabilizer").length?3:1)),loaded,
  shell:ammoItem?.system.variety==="shotgunShell",options:selected(i),
  sandy:!!available(a,"Sandevistan").length,camo:!!available(a,"Optical Camo").length,
  mortal:a.getWoundState?.()==="mortallyWounded",wounded:["seriouslyWounded","mortallyWounded"].includes(a.getWoundState?.())};
 if(saved&&(["damage",saved.mode].includes(mode)||saved.mode==="attack"&&mode==="aimed")){
  Object.assign(cfg,saved);
  if(mode!=="damage")cfg.mode=mode;
 }
 return cfg;
}
const processed=new WeakSet(),discharged=new WeakSet();
async function malfunction(i,r,mode,body){
 if(!discharged.has(r)||processed.has(r)||!r._evaluated||!i.isOwner||!rule(i).malfunction)return;
 processed.add(r);
 const n=original(i),fail=r.initialRoll===1;
 if(n.startsWith("Budget Arms Guillotine")){
  const chain=mode==="autofire"?(flag(i).chain??0)+1:0;
  await updateFeatureFlag(i, ID, "chain",chain);
  if(chain>2){await updateFeatureFlag(i, ID, "broken",true);warn("Третья очередь подряд. Оружие выведено из строя.")}
 }else if(n==="Budget Arms Fatality"&&fail){
  await updateFeatureFlag(i, ID, "broken",true);warn("Оружие разрушено."+ (mode==="autofire"?" После урона разыграйте травму кисти.":""));
 }else if(n==="Magnum Opus Howitzer"&&body<11||fail&&(n==="Nokota D5 Lancehead"&&mode==="charged"||n==="Midnight Arms CBT-36")){
  await updateFeatureFlag(i, ID, "jammed",true);warn("Заклинивание. Потратьте действие на устранение.");
 }
}
function patch(i){
 if(scoped.has(i))return;
 scoped.add(i);
 changed(i,"installItems",fn=>async function(arr,...args){
  if(Array.isArray(arr)){
   if(arr.some(x=>flag(x).spent)){warn("Израсходованный предмет нельзя установить повторно.");return false}
   if(original(this)==="Militech Canto Mk.6"){
    const all=[...new Set([...children(this),...arr])];
    if(["program","itemUpgrade"].some(t=>all.filter(x=>x.type===t).reduce((s,x)=>s+Number(x.system.size??1),0)>(t==="program"?8:2))){
     warn("Canto Mk.6 · 8 слотов программ и 2 аппаратных.");return false
    }
   }
   const err=conflict(this,arr);
   if(err){warn(err);return false}
  }
  return fn.call(this,arr,...args);
 });
 if(i.type==="weapon"){
  changed(i,"getMagazineCapacity",fn=>function(...args){
   const initial=fn.apply(this,args);return mods(this).includes("Kinetic Recycler")?Math.ceil(initial/2):initial;
  });
 }
 if(i.type==="skill")changed(i,"_createSkillRoll",fn=>function(a,...args){
  const r=fn.call(this,a,...args);
  const bonus=(from,keys,value)=>{if(enhanced(a,from)&&keys.some(k=>skill(a,k)?.id===this.id))r.addMod([{value,source:from,category:"skill"}])};
  bonus("Neuyou Chemskin",["conversation","personalGrooming"],1);
  bonus("Vocal Modulator",["acting","interrogation"],2);
  return r;
 });
 if(!["weapon","cyberware","itemUpgrade"].includes(i.type))return;
 changed(i,"bulletConsumption",fn=>function(r){
  if(!ready(this))return fn.call(this,r);
  const mode=modes.get(r)??(r?.constructor.name==="CPRSuppressiveFireRoll"?"suppressive":r?.constructor.name==="CPRAutofireRoll"?"autofire":r?.isAimed?"aimed":charge(r)?"charged":"attack");
  return project(original(this),context(this,mode)).cost;
 });
 changed(i,"_createAttackRoll",fn=>function(type,a,...args){
  if(flag(this).broken||flag(this).jammed)throw Error("Оружие выведено из строя. Откройте панель Корго.");
  if(flag(this).repair)throw Error("Требуется ремонт оружия.");
  if(!ready(this)&&!available(a,"Berserk").length&&!hardware(a,"Stabber").length&&!hardware(a,"Ballistic Coprocessor").length)return fn.call(this,type,a,...args);
  const n=original(this),cfg=context(this,type),x=project(n,cfg);
  if(cfg.needsBolt)throw Error("Сначала передёрните затвор в панели Корго.");
  if(x.forbidden)throw Error("Этот режим огня недоступен для текущей конфигурации.");
  const r=fn.call(this,type,a,...args);
  modes.set(r,type);
  const add=(value,source)=>{if(value)r.addMod([{value,source,category:"combat",key:"bonuses.universalAttack"}])};
  add(x.mod,n||"Корго");
  if(type==="ricochet"&&hardware(a,"Ballistic Coprocessor").length)add(1,"Баллистический сопроцессор");
  if(type==="aimed"&&cfg.sandy&&n==="Scalpel")add(1,n);
  if(this.system.isRanged&&available(a,"Berserk").some(e=>flag(e).penalty))add(-4,"Берсерк");
  if(!this.system.isRanged&&/melee/i.test(this.system.weaponType)&&hardware(a,"Stabber").length){
   const sk=skill(a,"meleeWeapon");
   if(Number(sk?.system.level)>=7||a.itemTypes.role?.some(k=>/solo|соло/i.test(k.name)&&k.system.rank>=2))add(type==="aimed"?2:1,"Stabber");
  }
  if(x.noFumble)r.ignoreCritFail=true;
  const roll=r.roll;
  r.roll=async function(...params){
   const val=await roll.apply(this,params);
   await malfunction(i,this,type,cfg.body);
   const latest=current(i);
   if(latest&&latest.mode===type&&cfg.loaded.startsWith("Overpressure")&&this.initialRoll===10)latest.overpressure=Math.max(0,this.criticalRoll);
   return val;
  };
  return r;
 });
 changed(i,"dischargeItem",fn=>async function(r){
  if(!ready(this))return fn.call(this,r);
  const mode=modes.get(r)??(charge(r)?"charged":"attack"),cfg=context(this,mode),x=project(original(this),cfg);
  if(x.forbidden||cfg.ammo<x.cost||x.cost<1)throw Error("Нужно патронов — "+Math.max(1,x.cost)+". В магазине — "+cfg.ammo+".");
  const result=await fn.call(this,r);
  shots.set(this,{...cfg,turn:turn(),overpressure:cfg.loaded.startsWith("Overpressure")&&r.initialRoll===10?Math.max(0,r.criticalRoll):0});
  use.delete(this);
  const spend={};
  if(cfg.cocked&&cfg.parts.includes("Cocking Lever"))spend.cocked=false;
  if(rule(this).bolt)spend.needsBolt=true;
  if(cfg.zenith&&!["autofire","aimed","suppressive"].includes(mode))spend.zenith=game.combat.id;
  if(Object.keys(spend).length)await this.update({["flags."+ID]:spend});
  discharged.add(r);await malfunction(this,r,mode,cfg.body);
  if(cfg.loaded.startsWith("Overpressure")&&this.system.quality==="poor"){
   await updateFeatureFlag(this, ID, "repair",true);warn("Оружие повреждено усиленным боеприпасом. Необходим ремонт.");
  }
  return result;
 });
 changed(i,"_createDamageRoll",fn=>function(type,a,...args){
  if(!ready(this))return fn.call(this,type,a,...args);
  const n=original(this),cfg=context(this,type,true),x=project(n,cfg);
  const r=fn.call(this,type,a,...args),extra=r.rollCardExtraArgs;
  const raw=r.singleShotFormula??r.baseDamageFormula;
  const formula=project(n,{...cfg,formula:raw}).formula;
  const baseCrit={...r.critConfig};
  if(cfg.parts.includes("Swiss Cheese")&&this.system.weaponTechType==="power"&&baseCrit.bonus>=5)baseCrit.bonus-=5;
  if(x.crit&&baseCrit.count!==0)baseCrit.threshold=Math.min(baseCrit.threshold||6,x.crit);
  if(x.one&&baseCrit.count)baseCrit.count=1;
  if(x.noCrit){baseCrit.count=0;baseCrit.bonus=0}
  if(baseCrit.bonus>0)baseCrit.bonus+=x.bonus;
  Object.assign(r.critConfig,baseCrit); r.bonusDamage=baseCrit.bonus;
  r.singleShotFormula=formula;
  if(!r.isAutofire)r.formula=formula;
  if(x.cap)r.autofireMultiplierMax=x.cap;
  if(x.min>1)r.autofireMultiplier=Math.max(x.min,r.autofireMultiplier);
  const af=r.setAutofire;
  r.setAutofire=function(...params){
   if(x.singleAF&&!x.noCrit)this.critConfig.count=1;
   af.apply(this,params);
   if(x.autoDie)this.formula=x.autoDie;
   if(x.min>1)this.autofireMultiplier=Math.max(x.min,this.autofireMultiplier);
  };
  const cancel=r.unsetAutofire;
  r.unsetAutofire=function(...params){Object.assign(this.critConfig,baseCrit);return cancel.apply(this,params)};
  if(r.isAutofire)r.setAutofire();
  if(x.autoDie==="1d6+1d10"){
   const compute=r._computeBase;
   r._computeBase=function(){
    const total=compute.call(this);
    return this.isAutofire?total+Number(this.dice[1]?.total??0)*this.autofireMultiplier:total;
   };
  }
  if(x.flat)r.addMod([{value:x.flat,source:"Weapon Tuning",category:"combat"}]);
  if(cfg.parts.includes("Swiss Cheese")){
   const roll=r.roll;
   let applied=false;
   r.roll=async function(...args){
    const value=await roll.apply(this,args);
    if(!applied&&this.wasCritSuccess()&&extra.ablationValue>0){extra.ablationValue++;applied=true}
    return value;
   };
  }
  if(cfg.overpressure)r.addMod([{value:cfg.overpressure,source:"Усиленный боеприпас",category:"combat"}]);
  extra.ablationValue=x.noSP?0:Math.max(Number(extra.ablationValue??1),x.ap?2:0)+x.ab;
  if(x.half)extra.ignoreArmorPercent=Math.max(50,extra.ignoreArmorPercent??0);
  if(x.ignore)extra.ignoreBelowSP=Math.max(extra.ignoreBelowSP||0,x.ignore);
  if(!this.system.isRanged)use.delete(this);
  return r;
 });
}
export function profileOS(i,base){
 const k=original(i),os=mods(i).find(n=>ruleByName(n)==="os");
 if(!os||!["Berserk","Sandevistan"].includes(k))return base;
 const values={"Berserker":[5],"Baldur":[4],"Matterhorn":[10],"Brawler":[5],"Professional":[3,3],"Falcon":[3,4],"Warp Dancer":[4,3],"Reflex-Plus":[5,3],"Apogee":[3,6]};
 const hit=Object.entries(values).find(([name])=>os.includes("'"+name+"'"));
 if(!hit)return base;
 const [name,[rounds,delta]]=hit;
 if((k==="Berserk")!==!delta)return base;
 return {...base,os:name,rounds:rounds*(base.rounds===40?2:1),delta,delay:name==="Apogee"?Math.max(3,Math.round(base.delay/60)):base.delay,note:name+" · "+(delta?"инициатива +"+delta:"без штрафов ранений")};
}
import {data} from "./corgo-data.mjs";
const ruleByName=n=>data[n]?.kind;
const enhanced=(a,name)=>(a.itemTypes.cyberware??[]).filter(i=>installed(i)&&!blocked(i)&&mods(i).includes(name)).length;
const hasDose=(a,n)=>a.effects.some(e=>flag(e).dose===n&&!e.disabled&&left(flag(e).stamp));
const combatMark=()=>game.combat?.started?game.combat.id+"/"+game.combat.round:null;
// Only replace known stock values. Do not write a migration over customized equipment.
function bookValues(i,create=false){
 const r=rule(i),s=i.system;
 if(!r.page)return;
 const changes={"system.source.page":r.page};
 for(const [path,[old,value]] of Object.entries(r.adjust??{})){
  const now=foundry.utils.getProperty(s,path);
  if(JSON.stringify(now)!==JSON.stringify(old))continue;
  if(["weaponType","ammoVariety"].includes(path)&&s.magazine?.value>0)continue;
  changes["system."+path]=foundry.utils.deepClone(value);
 }
 if(create)i.updateSource(changes);
 else for(const [path,value]of Object.entries(changes))foundry.utils.setProperty(i,path,value);
}
export function installRuntime(){
 const proto=CONFIG.Actor.documentClass.prototype;
 changed(proto,"prepareDerivedData",fn=>function(...args){
  const res=fn.apply(this,args);
  if(!["character","mook"].includes(this.type))return res;
  const shift=humanityShift(this.itemTypes.cyberware??[]);
  if(shift&&this.bonuses)this.bonuses.maxHumanity=(this.bonuses.maxHumanity??0)+shift;
  for(const i of this.items){
   if(i.system.installedItems||["skill","weapon"].includes(i.type))patch(i);
   const n=original(i),s=i.system;
   if(n&&s.source)bookValues(i);
   if(n==="Weapon Tuning"&&s.modifiers?.slots&&flag(i).tuning?.[1]==="A")s.modifiers.slots.value=1;
   if(["Zenith","Gaki Sniping Scope"].includes(n)&&s.modifiers?.attackmod)s.modifiers.attackmod.value=0;
   if(i.type!=="weapon")continue;
   const p=mods(i);
   if(p.includes("Chainsaw Grip"))s.handsReq=2;
   if(s.concealable&&flag(i).folded&&(rule(i).fold||p.some(k=>["Collapsible Frame","Flexible Grip"].includes(k))||p.includes("Folding Structure")&&!p.some(k=>/Drum Mag|Belt Box/.test(k))))s.concealable.concealable=true;
   if(p.includes("Mag Coupler")&&s.concealable)s.concealable.concealable=false;
   if(p.includes("Rapid Fire")&&i._source.system.rof===1)s.rof=2;
   if(n.startsWith("Eagletech Neo-Hunter")&&s.magazine?.value===0)s.rof=1;
   if(p.includes("Reweighted")){s.handsReq=1;if(s.concealable)s.concealable.concealable=false}
   if(p.includes("Sawn Off")&&s.concealable)s.concealable.concealable=true;
   if(p.includes("Shotgun Rechamber")&&!s.isInstalled)s.handsReq=2;
   if(p.some(k=>k.startsWith("Belt Box")||k.startsWith("Backpack Magazine"))&&s.concealable)s.concealable.concealable=false;
  }
  return res;
 });
 changed(proto,"getArmorPenaltyMods",fn=>function(stat,...args){
  if(!["ref","dex","move"].includes(stat))return fn.call(this,stat,...args);
  const eq=[...new Set([...getEquippedArmors(this,"head"),...getEquippedArmors(this,"body")])];
  const weight=(this.itemTypes.weapon??[]).some(i=>i.system.equipped==="equipped"&&children(i).some(x=>original(x)==="Weapon Tuning"&&flag(x).tuning?.[3]==="B"))?1:0;
  const native=eq.some(i=>original(i)||mods(i).length)?-Math.max(0,...eq.map(i=>armorPenalty(i,stat))):fn.call(this,stat,...args);
  const frame=stat!=="dex"&&this.itemTypes.gear?.some(i=>original(i)==="Wolfpack Linear Frame"&&i.system.equipped==="equipped"&&flag(i).linkedFrame);
  const relief=frame?(eq.some(i=>/metal.?gear|металгир/i.test(i.name))?1:2):0;
  const guts=stat==="move"&&this.itemTypes.weapon?.some(i=>original(i).startsWith("Guts (")&&i.system.equipped==="equipped")?Math.max(0,Math.min(2,this.system.stats.move.value-4)):0;
  const pack=stat!=="ref"&&this.system.stats.body.value<13&&this.itemTypes.weapon?.some(x=>x.system.equipped==="equipped"&&mods(x).some(n=>n.startsWith("Backpack Magazine")))?1:0;
  return Math.min(0,native-weight-guts+relief)-pack;
 });
 changed(proto,"getWoundStateMods",fn=>function(...args){
  if(this.getWoundState?.()==="seriouslyWounded"&&hasDose(this,"S-KEEF"))return 0;
  if(this.getWoundState?.()==="mortallyWounded"&&enhanced(this,"Painducer"))return Math.max(-2,fn.apply(this,args));
  return fn.apply(this,args);
 });
 changed(proto,"calcMaxHp",fn=>function(...args){
  const base=fn.apply(this,args),body=this.system.stats?.body?.value,will=this.system.stats?.will?.value;
  if(!Number.isFinite(body)||!Number.isFinite(will))return base;
  let ignore=0;
  for(const e of this.effects){
   if(e.disabled||![flag(e).dose,flag(e).addiction].includes("Ol' Donkey"))continue;
   for(const c of e.system.changes??[])if(c.key==="system.stats.body.value")ignore+=Number(c.value);
  }
  return base+5*(Math.ceil((body+will-ignore)/2)-Math.ceil((body+will)/2)+Math.min(2,enhanced(this,"Epimorphic Skeleton")));
 });
 changed(CPRChat,"RenderDamageApplicationCard",fn=>function(card){
  const job=applying.get(card.actor);
  if(!job)return fn.call(this,card);
  job.taken=card.totalDamageDealt>0;
  if(job.baldur&&card.hpReduction>0){
   const hpReduction=Math.max(0,job.before-card.actor.system.derivedStats.hp.value);
   card={...card,hpReduction,totalDamageReduction:(card.totalDamageReduction||0)+Math.max(0,card.hpReduction-hpReduction)};
  }
  return fn.call(this,card);
 });
 changed(proto,"_applyDamage",fn=>async function(raw,bonus,loc,ablation,variety,ignore,...args){
  const active=available(this,"Berserk"),armor=["head","body"].includes(loc)?getEquippedArmors(this,loc):[];
  if(loc==="brain"&&hasDose(this,"RAM Nugs"))raw=Math.max(0,raw-2);
  if(loc!=="brain"&&active.some(e=>flag(e).os==="Brawler"))raw=Math.max(0,raw-2);
  if(hasDose(this,"Blue Butter"))bonus=0;
  if(armor.some(x=>mods(x).includes("SkinProtect")))ablation=Math.max(0,ablation-1);
  if(ignore===50&&armor.some(x=>mods(x).includes("Neofiber")))ignore=0;
  const mark=combatMark(),changes={},baldur=active.some(e=>flag(e).os==="Baldur");
  let restore=0;
  if(loc!=="brain"&&hardware(this,"Chitin").length)restore+=bonus>0?4:2;
  if(game.combat?.started&&game.combat.round===1&&enhanced(this,"Defenzikov"))restore+=2;
  if(mark&&hasDose(this,"AssKick")&&flag(this).assKickRound!==mark){
   changes["flags."+ID+".assKickRound"]=mark;restore+=bonus>0?2:1;
  }
  if(mark&&active.some(e=>flag(e).os==="Matterhorn")&&flag(this).matterRound!==mark){
   changes["flags."+ID+".matterRound"]=mark;restore+=Math.ceil(this.getStat("body")/2);
  }
  if(!restore&&!baldur)return fn.call(this,raw,bonus,loc,ablation,variety,ignore,...args);
  if(applying.has(this))throw Error("Дождитесь завершения предыдущего расчёта урона.");
  const job={before:this.system.derivedStats.hp.value,taken:false,baldur};
  applying.set(this,job);
  try{
   // CPR 0.102.0 reads universal DR synchronously before its first await.
   // Include this hit only, preserving the user's choice of other reductions.
   const form=args[2]??{},bonuses=this.bonuses,prev=bonuses.universalDamageReduction;
   const had=Object.hasOwn(bonuses,"universalDamageReduction");
   let result;
   try{
    bonuses.universalDamageReduction=restore+(form.damageReductionAE?Number(prev||0):0);
    args[2]={...form,damageReductionAE:true};
    result=fn.call(this,raw,bonus,loc,ablation,variety,ignore,...args);
   }finally{
    if(had)bonuses.universalDamageReduction=prev;else delete bonuses.universalDamageReduction;
   }
   const done=await result;
   if(job.taken&&Object.keys(changes).length&&this.isOwner)await this.update(changes);
   return done;
  }finally{applying.delete(this)}
 });
 Hooks.on("preUpdateItem",(i,d,opt)=>{
  if(i.type!=="armor"||!i.actor)return;
  for(const k of ["bodyLocation","headLocation"]){
   const path="system."+k+".ablation",v=foundry.utils.getProperty(d,path)??d[path];
   if(v>i.system[k]?.ablation&&mods(i).includes("Reactive Armor Panels"))opt.corgoPanel=true;
  }
 });
 Hooks.on("updateItem",guard(async(i,d,opt,user)=>{
  if(!opt.corgoPanel||user!==game.user.id||!i.actor?.isOwner)return;
  const part=children(i).find(x=>original(x)==="Reactive Armor Panels");
  if(!part)return;
  await i.uninstallItems([part]);await updateFeatureFlag(part, ID, "spent",true);
  warn("Реактивная панель сработала. Она снята и помечена как израсходованная.");
 }));
 Hooks.on("preCreateItem",(i)=>{
  if(i.parent?.documentName==="Actor"&&original(i))bookValues(i,true);
 });
 Hooks.on("preUpdateActor",(a,d,opt)=>{
  if(opt?.corgoBypass||!a.effects?.size)return;
  const key="system.derivedStats.hp.value",v=foundry.utils.getProperty(d,key)??d[key],hp=a.system.derivedStats?.hp?.value;
  if(!Number.isFinite(v)||v>=hp)return;
  const active=available(a,"Berserk");
  if(active.some(e=>flag(e).os==="Baldur")){
   const adjusted=hp-Math.ceil((hp-v)/2);
   if(Object.hasOwn(d,key))d[key]=adjusted;else foundry.utils.setProperty(d,key,adjusted);
  }
 });
}
