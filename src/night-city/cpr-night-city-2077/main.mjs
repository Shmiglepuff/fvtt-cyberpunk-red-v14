import { helmetIssue } from "../../modules/automation/rules.js";
import { feature, updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS,implants,programs} from "./rules.mjs";
import {installEffects,flag,hack,deck,activate,installed,blocked,left,warn,guard,esc,profile} from "./effects.mjs";
import {openDeck,stop,attach} from "./deck.mjs";

import {installRuntime,select} from "./corgo-runtime.mjs";
import {original,rule,project} from "./corgo-logic.mjs";
import {take,finish,checkSkill,machine,hit,link} from "./corgo-actions.mjs";
import {equipment,openEquipment,bindSheets} from "./corgo-panel.mjs";
let catalog;
async function upgrade(a){
 catalog??=await (await fetch(foundry.utils.getRoute("systems/cyberpunk-red-core/night-city/" + ID + "/catalog.json"))).json();
 const changes=[],effects=[];
 for(const i of a.items){
  if(flag(i).original)continue;
  const source=i._stats?.compendiumSource??i.flags?.core?.sourceId??"";
  let key=source.startsWith("Compendium."+ID+".")?source.slice(("Compendium."+ID+".").length):null;
  if(!catalog[key]&&["Corgo's 77 Collection V3","Quickhacks Revised V3"].includes(i.system.source?.book)){
   const matches=Object.entries(catalog).filter(([,v])=>v[0]===i.type&&v[1]===i.name);
   if(matches.length===1)key=matches[0][0];
  }
  if(!catalog[key]||catalog[key][0]!==i.type)continue;
  const pack=key.startsWith("quick.")?"nightcity_quick":"corgo_items";
  const ref=await fromUuid("Compendium."+SYS+"."+pack+".Item."+key.split(".").at(-1));
  if(!ref)continue;
  const update={_id:i.id,["flags."+ID]:flag(ref),"flags.babele.originalName":flag(ref).original};
  if(i.name===flag(ref).original)update.name=ref.name;
  if(ref.system.description?.value)update["system.description.value"]=ref.system.description.value;
  if(ref.system.source?.book)update["system.source.book"]=ref.system.source.book;
  changes.push(update);
  for(const ef of i.effects){
   const orig=ref.effects.get(ef.id)??(ref.effects.size===1&&i.effects.size===1?ref.effects.contents[0]:null);
   if(orig)effects.push([ef,{name:orig.name,...(flag(orig).managed?{disabled:true,["flags."+ID+".managed"]:true}:{})}]);
  }
 }
 if(!changes.length)return ui.notifications.info("Предметов старой версии не найдено.");
 if(!await foundry.applications.api.DialogV2.confirm({window:{title:"Обновить предметы?"},content:"<p>Предметов из прошлой версии · "+changes.length+". Будут заменены их описания, включая ваши правки. Свои названия, боезапас, износ и установленные модули сохранятся.</p>",rejectClose:false}))return;
 await a.updateEmbeddedDocuments("Item",changes);
 for(const [e,p] of effects)await e.update(p);
 ui.notifications.info("Обновлено предметов · "+changes.length);
}
const seconds=s=>s>=60?Math.floor(s/60)+" мин "+s%60+" с":s+" с";
const opens=new Map();
async function bindMod(i){
 const options=i.actor.itemTypes.cyberware.filter(x=>installed(x)&&Object.hasOwn(implants,flag(x).original)&&implants[flag(x).original][1]>0);
 const choice=await foundry.applications.api.DialogV2.prompt({window:{title:i.name},
  content:"<p>Выберите установленный имплант для усиления.</p><select name='item'><option value=''>Снять привязку</option>"+options.map(x=>'<option value="'+esc(x.id)+'" '+(flag(i).pair===x.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+"</select>",
  ok:{label:"Сохранить",callback:(_,b)=>b.form.elements.item.value},rejectClose:false});
 if(choice!=null)await updateFeatureFlag(i, ID, "pair",choice);
}
async function panel(a){
 if(!a.isOwner||a.compendium)return;
 if(opens.has(a.uuid))return opens.get(a.uuid).bringToFront();
 let root,busy=false;
 const draw=()=>{
  if(!root?.isConnected)return;
  const actions=[];
  const btn=(name,fn,cls="")=>'<button type="button" class="'+cls+'" data-nc="'+(actions.push(fn)-1)+'">'+esc(name)+'</button>';
  const row=(i,note,cta)=>'<div class="nc77-row"><img src="'+esc(i.img)+'" alt=""><div><strong>'+esc(i.name)+'</strong><small>'+esc(note)+'</small></div>'+cta+'</div>';
  const group=(title,rows)=>rows?'<h3>'+title+'</h3>'+rows:"";
  let active="",hardware="",software="",passive="",decks="";
  const d=deck(a),list=d?.system.installedItems?.list??[];
  if(!d)for(const cd of a.itemTypes.cyberdeck??[]){
   decks+=row(cd,game.i18n.localize("CPR.cityTools.stored"),btn(game.i18n.localize("CPR.cityTools.equip"),async()=>{
    const {setItemEquipState}=await import("../../modules/actor/sheet/blocks/character/character-equipment.js");
    await setItemEquipState(a,cd,"equipped");
   },"go"));
  }
  for(const ef of a.effects){
   const f=flag(ef),h=hack(ef);
   if(!f.owned&&!h)continue;
   const t=f.stamp?" · "+seconds(left(f.stamp)):"";
   const cta=f.link&&!f.source?"":btn(h?.isFire?"Потушить":f.jam?"Перезапуск":f.link?"Снять · 1 СД":"Снять",()=>f.dose?finish(ef):stop(a,ef));
   active+=row(ef,(ef.disabled?"Отключено · ":"")+(f.note??"Эффект скрипта")+t,cta);
  }
  for(const i of a.items){
   const f=flag(i),key=f.original;
   if(!key)continue;
   if(i.type==="cyberware"&&Object.hasOwn(implants,key)){
    const delay=left(f.cooldown),on=a.effects.some(e=>flag(e).item===i.id);
    const reason=!installed(i)?"Не установлен":blocked(i)?"Отключён скриптом":on?"Активен":delay?"Зарядка · "+seconds(delay):"";
    const cfg=profile(i);
    const detail=cfg.note+(cfg.rounds?" · "+cfg.rounds+" р. · зарядка "+seconds(cfg.delay):"");
    hardware+=row(i,detail,reason?'<span>'+reason+'</span>':btn("Включить",()=>activate(i),"go"));
   }
   if(i.type==="cyberware"&&["Newton Module","Axolotl"].includes(key)&&installed(i)){
    const linked=a.items.get(f.pair);
    hardware+=row(i,(key==="Axolotl"?"Длительность ×2":"Перезарядка ×½")+" · "+(linked?.name??"выберите имплант"),btn("Привязать",()=>bindMod(i)));
   }
   if(i.type==="cyberware"&&installed(i)&&["Revulsor","Adreno-Trigger","Quantum Tuner","RAM Reallocator","Feen-X"].includes(key)){
    const info={"Revulsor":"Усиливает настройщик рефлексов","Adreno-Trigger":"Продлевает действие преобразователя адреналина","Quantum Tuner":"С модулем Ньютона вдвое сокращает перезарядку","RAM Reallocator":"Усиливает диспетчер памяти","Feen-X":"Вдвое снижает штрафы ранений при запуске скриптов"};
    hardware+=row(i,info[key],blocked(i)?"Отключён":"Пассивно");
   }
   if(f.script){
    const q=programs.find(p=>p.key===f.script);
    const elsewhere=a.itemTypes.cyberdeck?.some(cd=>cd!==d&&cd.system.installedItems?.list?.includes(i.id));
    const status=f.recovery?"Восстановить в деке":left(f.cooldown)?seconds(left(f.cooldown)):"В деке";
    software+=row(i,"СЛ "+q?.dv+" · "+i.system.size+" сл. · "+q?.tag,list.includes(i.id)?btn(status,()=>openDeck(a),"go"):!d||elsewhere?'<span>'+(elsewhere?"В другой деке":"Нет деки")+'</span>':btn("Установить",async()=>{if(await d.installItems([i]))openDeck(a)?.refreshUi()}));
   }
   for(const e of i.effects){
    if(flag(e).managed||i.type==="drug"&&rule(i).seconds&&e.disabled)continue;
    const issue=e.isSuppressed && helmetIssue(i);
    const hint=e.disabled?"Выключен":issue?game.i18n.localize(issue):e.isSuppressed?"Не действует · проверьте установку или экипировку":"Включён";
    const bonus=e.changes.map(c=>{
     if(!c.key.startsWith("bonuses."))return "";
     const key="CPR.global.itemType.skill."+c.key.slice(8);
     if(!game.i18n.has(key))return "";
     const value=Number(c.value);
     return game.i18n.localize(key)+(Number.isFinite(value)&&c.mode===CONST.ACTIVE_EFFECT_MODES.ADD?" "+(value>0?"+":"")+value:"");
    }).filter(Boolean).join(", ");
    const note=[e.name!==i.name?e.name:"",bonus,hint].filter(Boolean).join(" · ");
    passive+=row(i,note,btn(e.disabled?"Включить":"Выключить",()=>e.update({disabled:!e.disabled})));
   }
  }
  const pos=root.scrollTop;
  root.innerHTML='<header><div><b>'+esc(a.name)+'</b><small>'+esc(d?.name??"Нет экипированной кибердеки")+'</small></div>'+btn("Кибердека",()=>openDeck(a),"go")+'</header>'+
   '<div class="cv3-entry">'+btn("Коллекция Корго · "+a.items.filter(i=>original(i)).length+" предм.",()=>openEquipment(a),"go")+'</div>'+
   group(game.i18n.localize("CPR.cityTools.decks"),decks)+group("Действующие эффекты",active)+group("Импланты",hardware)+group("Скрипты",software)+group("Эффекты предметов",passive)+
   (!active&&!hardware&&!software&&!passive?'<p>Перетащите имплант или скрипт из сборника 2077 на лист. Имплант нужно установить, кибердеку — экипировать.</p>':"")+
   '<footer>'+btn("Обновить предметы версии 1.0",()=>upgrade(a))+btn("Обновить панель",draw)+'</footer>';
  root.scrollTop=pos;
  root.onclick=guard(async e=>{
   const el=e.target.closest("[data-nc]");if(!el||busy)return;
   e.preventDefault();e.stopPropagation();busy=true;el.disabled=true;
   try{await actions[el.dataset.nc]()}finally{busy=false;draw()}
  });
 };
 const hooks=[];
 try{
  return await foundry.applications.api.DialogV2.wait({
   window:{title:"2077 · Импланты и скрипты",resizable:true},position:{width:520},
   classes:['cpr-2077'],content:'<div class="nc77-panel"></div>',buttons:[{action:"close",label:"Закрыть"}],rejectClose:false,
   render:(_,dlg)=>{
    root=dlg.element.querySelector(".nc77-panel");opens.set(a.uuid,dlg);draw();
    if(!hooks.length)for(const h of ["updateWorldTime","updateCombat","createActiveEffect","deleteActiveEffect","updateActiveEffect","createItem","deleteItem","updateItem","updateActor"]){
     hooks.push([h,Hooks.on(h,x=>{if(!busy&&(!x?.documentName||x===a||x.actor===a||x.parent===a||x.documentName==="Combat"))draw()})]);
    }
   }
  });
 }finally{
  opens.delete(a.uuid);for(const [h,id] of hooks)Hooks.off(h,id);
 }
}
export function sheet(app){
 const a=app.actor,root=app.element;
 if(!a?.isOwner||a.compendium||!["character","mook"].includes(a.type)||!root?.querySelector)return;
 const header=root.querySelector(".window-header")??root.querySelector(".cpr-hud-breach-left")??root.querySelector(".window-content");
 if(!header||header.querySelector(".nc77-launch"))return;
 const b=document.createElement("button");b.type="button";b.className="nc77-launch";
 b.title="Импланты, скрипты и эффекты";b.innerHTML='<i class="fa-solid fa-microchip"></i> 2077';
 b.onclick=guard(e=>{e.preventDefault();e.stopPropagation();return panel(a)});
 header.insertBefore(b,header.querySelector(':scope > [data-action="close"]'));
}
export function register(){
for(const type of ["CPRCharacterActorSheet","CPRMookActorSheet"])Hooks.on("render"+type,sheet);
Hooks.once("setup",()=>{
 if(game.system.id!==SYS)return;
 installEffects();
 const extended=game.settings.get(SYS,"nightCityCorgoRuntime");
 if(extended)installRuntime();
 bindSheets();
 feature(ID).api={panel,openDeck,attach,upgrade,extended,corgo:{equipment,select,take,finish,checkSkill,machine,hit,link,original,rule,project}};
});

}
