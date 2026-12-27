import { updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS} from "./rules.mjs";
import {flag,skill,warn,available,installed,blocked,hardware,guard,left,timer,esc,make,deck} from "./effects.mjs";
import {original,children,rule,mods,machineDamage} from "./corgo-logic.mjs";
import {data} from "./corgo-data.mjs";

const names=["athletics","endurance","concentration","perception","stealth","evasion","weaponsTech","firstAid","basicTech","cybertech","persuasion","demolitions","criminology","landVehicleTech","medicalTech","humanPerception","concealRevealObject","brawling","airVehicleTech","driveLandVehicle","handgun","tactics","archery","resistTortureOrDrugs","electronicsSecurityTech","surgery"];
export const keyFor=k=>names.find(n=>n.toLowerCase()===k.toLowerCase())??k;
export function getSkill(a,k){
 if(k.startsWith("@"))return a.items.get(k.slice(1));
 const key=keyFor(k);
 return skill(a,key)??a.itemTypes.skill?.find(i=>[i.name,i.flags?.babele?.originalName].some(x=>x?.replace(/[^a-z]/gi,"").toLowerCase()===key.toLowerCase()));
}
export async function chat(a,txt,rolls=[]){
 const msg={speaker:ChatMessage.getSpeaker({actor:a}),content:'<section class="cv3-chat">'+txt+'</section>',rolls};
 return ChatMessage.create(msg,{messageMode:game.settings.get("core","messageMode")});
}
const own=a=>{if(!a?.isOwner||a.compendium)throw Error("Нужны права владельца.")};
export async function checkSkill(a,key,dv,mod=0,base=null,title=""){
 own(a);
 const sk=getSkill(a,key);
 if(!sk&&base==null)throw Error("У персонажа нет нужного навыка. Выберите его в списке.");
 let roll;
 if(base!=null)roll=await new Roll("1d10red").evaluate();
 else{
  roll=sk.createRoll("skill",a);
  if(keyFor(key)==="resistTortureOrDrugs"&&hardware(a,"SuperKidney").length)roll.ignoreCritFail=true;
  await roll.roll();
 }
 const total=(base==null?roll.resultTotal:Number(base)+roll.total)+Number(mod);
 if(!Number.isFinite(total)||!Number.isFinite(+dv))throw Error("Не удалось вычислить проверку.");
 await chat(a,'<b>'+esc(title||sk?.name||key)+'</b><br>'+esc(base==null?sk.name:key)+' · '+total+' против СЛ '+dv+' · <b>'+(total>dv?'успех':'неудача')+'</b>'+(mod?' ('+(mod>0?'+':'')+mod+')':''),[roll]);
 return {total,success:total>dv,margin:total-dv};
}
const effect=(a,k,n)=>a.effects.find(e=>flag(e)[k]===n);
const active=(a,n)=>effect(a,"dose",n);
const stats=["dex","body","will","tech","cool","int","ref","move"];
export function drugStats(k,a,secondary=false){
 const r=Object.entries(data).find(([name])=>name===k)?.[1];
 if(!r?.seconds)return {};
 const d=(key)=>Number(a.system.stats[key].value);
 const changes=secondary?{
  "AssKick":{athletics:-2,concentration:-2,endurance:-2,perception:-2,stealth:-2,tactics:-2},
  "Blue Butter":{int:-2,cool:-2},"Deep Dive":{int:-1,cool:-1},Glitter:{int:-2,tech:-2,deathSavePenalty:1},
  Jellytricity:{dex:-2},Juice:{cool:-2,ref:-1,body:-2,move:-2},"Ol' Donkey":{body:-3},
  Phant:{acting:-2,concentration:-2,conversation:-2,deduction:-2,humanPerception:-2,persuasion:-2},
  "RAM Nugs":{tech:-2},RPM:{ref:-2},"S-KEEF":{ref:-2},Superjet:{int:-2},
  "Dendritic Protoplasma Supplier":{int:-4},"Military-Grade Lactic Acid Recyclers":{endurance:-4,athletics:-4,dex:-2,move:-2},"Prototype Pseudoembryonic Cell Builder":{body:-2}
 }:{
  "AssKick":{cool:-2,tech:-2},Jellytricity:{dex:Math.max(0,Math.min(1,8-d("dex")))},Juice:{body:3},
  "Ol' Donkey":{move:-1,ref:-1,body:Math.max(0,Math.min(3,11-d("body")))},Phant:{deathSavePenalty:1},
  "RAM Nugs":{dex:-2,move:-2},"Military-Grade Lactic Acid Recyclers":{endurance:4,athletics:4,resistTortureOrDrugs:2},
  "Prototype Pseudoembryonic Cell Builder":{maxHp:10}
 };
 const result=changes[k]??{};
 for(const [key,value]of Object.entries(result))if(stats.includes(key)&&value<0){
  result[key]=Math.max(value,Math.min(0,(/^Dendritic|^Military-Grade/.test(k)?2:1)-d(key)));
 }
 return result;
}
const meter=(a,x)=>a.system.derivedStats[x];
async function humanity(a,delta){
 const h=meter(a,"humanity");
 if(!h||!Number.isFinite(h.value)||!Number.isFinite(delta))throw Error("Проверьте Человечность персонажа.");
 const next=Math.min(h.max,h.value+delta);
 if(next!==h.value)await a.update({"system.derivedStats.humanity.value":next});
 return next-h.value;
}
async function recalcHP(a,n){
 if(!["Juice","Prototype Pseudoembryonic Cell Builder"].includes(n)||!a.calcMaxHp)return;
 const hp=meter(a,"hp"),max=a.calcMaxHp();
 if(max>0&&hp.max!==max)await a.update({"system.derivedStats.hp.max":max,"system.derivedStats.hp.value":Math.min(hp.value,max)},{corgoBypass:true});
}
const working=new Set();
export async function take(i,{spiked=false,month=30,delivery=false}={}){
 const a=i.actor,n=original(i),r=rule(i);
 own(a);
 if(!r.seconds||i.type!=="drug"||working.has(a.uuid))throw Error("Эта доза недоступна.");
 if(active(a,n))throw Error(n==="Juice"?"Риск передозировки. Требуется решение ведущего.":"Препарат уже действует.");
 if(i.system.amount<1)throw Error("Дозы закончились.");
 if(n==="Juice"&&game.combat?.started)throw Error("Нужно 24 часа вне боя.");
 if(n==="S-KEEF"&&!delivery&&!a.items.some(x=>original(x)==="MaxDoc Inhaler"))throw Error("Требуется ингалятор или аэрозоль.");
 if(i.effects.some(e=>!e.disabled))throw Error("Сначала отключите вручную включённый эффект этой карточки.");
 const recent=(flag(a).bounce??[]).filter(s=>left(s)>0);
 if(r.heal&&recent.length>=2)throw Error("Уже использованы две дозы за сутки.");
 const dep=effect(a,"addiction",n);
 const duration=r.seconds===2592000?Math.min(31,Math.max(28,Math.round(Number(month)||30)))*86400:r.seconds;
 const meta={dose:n,stamp:timer(duration),dv:r.dv?(r.dv+(spiked?2:0)):0,itemId:i.id,note:r.dv?"После действия — проверка СЛ "+(r.dv+(spiked?2:0)):"Временное действие"};
 working.add(a.uuid);
 let created,consumed=false,paused=[];
 try{
  if(dep&&!dep.disabled&&!["Deep Dive","RPM","Superjet","Phant"].includes(n))paused.push(dep);
  if(n==="Superjet")paused.push(...a.effects.filter(e=>flag(e).dose&&!e.disabled));
  if(paused.length){
   meta.pause=paused.map(e=>e.id);
   await a.updateEmbeddedDocuments("ActiveEffect",paused.map(e=>({_id:e.id,disabled:true})));
  }
  const values=drugStats(n,a);
  if(n==="Juice"&&dep)Object.assign(values,{cool:-2,ref:-1});
  if(n==="Dendritic Protoplasma Supplier"&&Object.values(a.getFlag(SYS,"netrunning2070")?.connections??{}).some(c=>["STEALTH","DETECTED"].includes(c.status)))values.int=2;
  const rolls=[];
  if(["S-KEEF","Glitter","Juice","Immunosuppressant"].includes(n)){
   const die=await new Roll("1d6").evaluate();rolls.push(die);
   meta.delta=n==="Immunosuppressant"?Math.min(meter(a,"humanity").max-meter(a,"humanity").value,die.total):-die.total;
  }
  created=await make(a,i.name,values,meta,0,i.img);
  const changes={items:[{_id:i.id,"system.amount":i.system.amount-1}]};
  if(meta.delta)changes["system.derivedStats.humanity.value"]=meter(a,"humanity").value+meta.delta;
  if(r.heal){
   const hp=meter(a,"hp");changes["system.derivedStats.hp.value"]=Math.min(hp.max,hp.value+r.heal);
   changes["flags."+ID+".bounce"]=[...recent,timer(86400)];
  }
  await a.update(changes);
  consumed=true;
  await recalcHP(a,n);
  await chat(a,'<b>'+esc(i.name)+'</b> · −1 доза · '+(duration<60?duration+" с":duration/60+" мин")+(r.heal?" · до +5 ПЗ":"")+(meta.delta?" · Человечность "+(meta.delta>0?"+":"")+meta.delta:""),rolls);
  if(n==="Blue Butter"&&!a.items.some(x=>installed(x)&&/cyberspine|киберпозвоноч/i.test(original(x)||x.name))){
   const result=await checkSkill(a,"resistTortureOrDrugs",17,0,null,n);
   if(!result.success)await updateFeatureFlag(created, ID, "note","Травма позвоночника без бонусного урона до конца действия");
  }
  return created;
 }catch(err){
  if(!consumed){
   if(created)await created.delete();
   if(paused.length)await a.updateEmbeddedDocuments("ActiveEffect",paused.filter(e=>a.effects.has(e.id)).map(e=>({_id:e.id,disabled:false})));
  }
  throw err;
 }finally{working.delete(a.uuid)}
}
export async function finish(e,{skip=false}={}){
 const a=e.parent,f=flag(e),n=f.dose;
 own(a);
 if(!n||!data[n]?.seconds||!a.effects.has(e.id)||working.has(a.uuid))return;
 working.add(a.uuid);
 try{
  const dv=data[n].dv;
  if(!e.disabled)await e.update({disabled:true});
  if(f.pause?.length){
   const restore=f.pause.map(k=>a.effects.get(k)).filter(x=>x&&(flag(x).dose||flag(x).addiction===n)&&x.disabled);
   if(restore.length)await a.updateEmbeddedDocuments("ActiveEffect",restore.map(x=>({_id:x.id,disabled:false})));
  }
  let failed=false;
  if(dv&&!skip){
   const result=f.secondaryTotal==null?await checkSkill(a,"resistTortureOrDrugs",dv+(f.dv===dv+2?2:0),0,null,n):{total:f.secondaryTotal};
   failed=result.total<=(f.dv===dv+2?dv+2:dv);
   if(f.secondaryTotal==null)await updateFeatureFlag(e, ID, "secondaryTotal",result.total);
  }
  if(failed&&!effect(a,"addiction",n)){
   await make(a,"Зависимость · "+n,drugStats(n,a,true),{addiction:n,note:"До лечения зависимости"},0,e.img);
  }
  if(!flag(e).settled){
   let delta=0;
   if(!failed&&["Glitter","S-KEEF"].includes(n)||n==="Immunosuppressant")delta=-Math.max(-6,Math.min(6,f.delta??0));
   if(failed){
    if(n==="RPM")delta=-3;
    if(n==="Superjet")delta=-2;
    if(n==="Phant"||n==="Blue Butter"&&a.effects.some(x=>/berserker|black lace|ч[её]рн.{1,4}кружев/i.test(x.name))){
     delta=-(await new Roll("1d6").evaluate()).total;
    }
   }
   if(delta)await humanity(a,delta);
   await updateFeatureFlag(e, ID, "settled",true);
  }
  await e.delete();await recalcHP(a,n);
  await chat(a,"<b>"+esc(n)+"</b> · "+(failed?"Вторичный эффект и зависимость":skip?"Действие снято вручную":"Действие завершено"));
 }finally{working.delete(a.uuid)}
}
export function machine(i){
 const s=i.system,r=rule(i),v=flag(i).machine??{},links=(flag(i).links??[]).map(k=>i.actor.items.get(k)).filter(Boolean);
 const parts=links.map(original),bulwark=parts.filter(n=>n==="BULWARK ARMOR").length,spMax=2*bulwark+Math.max(r.sp||0,parts.includes("LIGHT ARMORED CHASSIS")?10:0);
 const max=r.hp??s.sdp??0,boost=((parts.includes("IMPROVED ENGINE")&&!r.engine?1:0)+(parts.includes("TURBOCHARGED")&&!r.turbo?1:0))*(max<=50?10:max<=100?5:2)-5*Math.max(0,bulwark-(r.bulwark?0:1));
 return {max,hp:Math.min(v.hp??max,max),spMax,sp:Math.max(0,spMax-(v.loss??0)),move:Math.max(bulwark?8:0,(r.move??s.speedCombat??0)+boost),seats:parts.includes("COMBAT SIDECAR")?Math.max(2,s.seats-1):s.seats,boost,links};
}
export async function hit(i,params){
 own(i.actor);
 const {max,hp,sp,spMax}=machine(i);
 if(!max||![params.raw,params.ablate,params.bonus].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000))throw Error("Нужны неотрицательные целые значения.");
 const parts=machine(i).links;
 if(rule(i).stalwart||parts.some(x=>original(x)==="STALWART SHELL"))params.ablate=Math.max(0,params.ablate-1);
 const reactive=parts.find(x=>original(x)==="REACTIVE ARMOR"&&!flag(x).spent);
 if(params.explosive&&reactive){
  await updateFeatureFlag(reactive, ID, "spent",true);
  if(!params.direct){params.raw=0;params.bonus=0}
 }
 const result=machineDamage({...params,hp,sp});
 await updateFeatureFlag(i, ID, "machine",{hp:result.hp,loss:spMax-result.sp});
 await chat(i.actor,"<b>"+esc(i.name)+"</b> · −"+result.loss+" · "+result.hp+" / "+max+" · SP "+result.sp+(params.immune?" · иммунитет к травме":""));
 return result;
}
export async function link(i,h){
 const a=i.actor;own(a);
 if(h?.actor!==a||i.type!=="itemUpgrade"||h.type!=="vehicle"||rule(i).pack!=="garage-mods")throw Error("Неверная пара.");
 const prev=(flag(h).links??[]).filter(k=>a.items.has(k));
 if(prev.includes(i.id))return updateFeatureFlag(h, ID, "links",prev.filter(k=>k!==i.id));
 if(a.itemTypes.vehicle.some(x=>flag(x).links?.includes(i.id)))throw Error("Уже установлено на другой машине.");
 const names=prev.map(k=>original(a.items.get(k))),key=original(i);
 if(["BULWARK ARMOR","STALWART SHELL"].includes(key)&&!rule(h).hull&&!names.includes("LIGHT ARMORED CHASSIS"))throw Error("Сначала требуется бронированное шасси.");
 if(key==="TURBOCHARGED"&&!rule(h).engine&&!names.includes("IMPROVED ENGINE"))throw Error("Требуется улучшенный двигатель.");
 if(key==="REACTIVE ARMOR"&&names.filter(n=>n===key).length>=2)throw Error("Максимум два блока.");
 if(prev.some(k=>original(a.items.get(k))===key&&!["BULWARK ARMOR","REACTIVE ARMOR"].includes(key)||rule(i).kind==="car"&&rule(a.items.get(k)).kind==="car"))throw Error("Это место занято.");
 return updateFeatureFlag(h, ID, "links",[...prev,i.id]);
}
