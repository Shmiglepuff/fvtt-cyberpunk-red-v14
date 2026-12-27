import { updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS} from "./rules.mjs";
import {deck,flag,esc,make,guard,warn,timer,left} from "./effects.mjs";
import {original} from "./corgo-logic.mjs";
import {applyQuickhackToTargetActor,promptTargetItemSelection,resolveTargetActorDoc} from "../../modules/apps/netrunning/netrunning-effects.js";
const equipped=a=>original(deck(a))==="Militech Canto Mk.6";
const own=a=>a?.documentName==="Actor"&&a.isOwner&&["character","mook"].includes(a.type);
const measure=(a,b)=>{
 const x=canvas?.tokens?.get(a.tokenId)?.center??resolveTargetActorDoc(a)?.getActiveTokens()?.[0]?.center;
 const y=canvas?.tokens?.get(b.tokenId)?.center??resolveTargetActorDoc(b)?.getActiveTokens()?.[0]?.center;
 return x&&y?canvas.grid.measurePath([x,y]).distance:Infinity;
};
export function gatewayPlan(targets,wound=""){
 const seriously=wound==="seriouslyWounded";
 return {dv:10+Math.min(2,Math.max(0,targets-1))*2,damage:seriously?"8d6":"6d6",move:seriously?"2d6":"1d6",prone:seriously,save:wound==="mortallyWounded"};
}
const ask=async (title,content)=>foundry.applications.api.DialogV2.confirm({window:{title},content,rejectClose:false});
const loss=(a,hp,hum)=>a.update({"system.derivedStats.hp.value":a.system.derivedStats.hp.value-hp,"system.derivedStats.humanity.value":a.system.derivedStats.humanity.value-hum});
const post=(a,content,rolls,meta={})=>ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),content,rolls,flags:{[ID]:meta}},{messageMode:game.settings.get("core","messageMode")});
const pending=new Set();
async function cast(app){
 const a=app.actor,vm=app._buildViewModel(),t=vm.activeTarget;
 if(!own(a)||!equipped(a)||vm.interfaceRank<1||!t||!["DETECTED","STEALTH"].includes(t.status))return warn("Выберите подключённый нейропорт.");
 if(t.isVirtual||!resolveTargetActorDoc(t))return warn("Для Врат нужен персонаж на сцене.");
 if(t.quickhackUsedThisTurn)return warn("Попытка по этой цели уже использована.");
 const extras=(vm.targets??[]).filter(x=>!x.isVirtual&&x.id!==t.id&&["STEALTH","DETECTED"].includes(x.status)&&measure(t,x)<=20);
 const opt='<option value="">Не распространять</option>'+extras.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
 const f=await foundry.applications.api.DialogV2.prompt({
  window:{title:"Canto · Врата Чёрного заслона"},
  content:"<p>Первая цель · <b>"+esc(t.name)+"</b>. Подтвердите установку деки в порт нейропорта. Каждая попытка стоит 1 СД, 1d6 ПЗ и 1d6 Человечности. Заслоны игнорируются.</p>"+
   '<label>Через раунд · СЛ 12<select name="second">'+opt+'</select></label><label>Через два раунда · СЛ 14<select name="third">'+opt+'</select></label>'+
   (vm.netActions<1?"<p>Сверх лимита · ещё −2 Человечности.</p>":""),
  ok:{label:"Бросок",callback:(_,b)=>Object.fromEntries(new FormData(b.form))},rejectClose:false
 });
 if(!f)return;
 if(f.third&&(!f.second||f.second===f.third))return warn("Выберите дополнительные цели последовательно, без повторов.");
 const list=[t,...[f.second,f.third].filter(Boolean).map(id=>extras.find(x=>x.id===id))];
 const targets=list.map(x=>resolveTargetActorDoc(x));
 if(targets.some(x=>!x||x.uuid===a.uuid)||new Set(targets.map(x=>x.uuid)).size!==targets.length)return warn("Выберите разных персонажей.");
 const {dv}=gatewayPlan(targets.length),r=await app._rollD10("Врата · СЛ "+dv);
 if(!r)return;
 const s=app._getPersistedState();
 if(!equipped(a)||s.connections[t.id]?.quickhackUsedThisTurn)return;
 const total=Number(vm.checkMod)+Number(vm.interfaceRank)+r.meta.total+Number(await app._consumePendingLuck()||0);
 const hp=await new Roll("1d6").evaluate(),hum=await new Roll("1d6").evaluate(),extra=s.netActions>0?0:2;
 const c=s.connections[t.id]??={status:t.status,breachedIds:[],effects:[]};
 c.quickhackUsedThisTurn=true;
 if(total>dv)c.status="DETECTED";
 s.netActions=Math.max(0,s.netActions-1);
 await app._savePersistedState(s);
 await loss(a,hp.total,hum.total+extra);
 await post(a,"<b>Врата Чёрного заслона</b> · "+total+" против СЛ "+dv+" · "+(total>dv?"успех":"неудача")+"<p>ПЗ −"+hp.total+" · ЧЕЛ −"+(hum.total+extra)+"</p>",[r.roll,hp,hum]);
 if(total<=dv)return;
 for(const [j,b] of targets.entries()){
  await post(a,"<b>Canto → "+esc(b.name)+"</b><p>"+(j?"Задержка · "+j+" р.":"Первая цель")+" · урон, снижение СКО и короткое замыкание. Подтверждает ГМ или общий владелец.</p>",[],{gateway:{runner:a.uuid,target:b.uuid,stamp:timer(j*3),index:j}});
 }
}
export function gatewayButton(app,root){
 root.querySelector(".cv3-canto")?.remove();
 if(!equipped(app.actor))return;
 const b=document.createElement("button");b.type="button";b.className="cv3-canto cpr-nd-qh-card is-tier-simple";
 b.textContent="Canto · Врата Чёрного заслона · СЛ 10–14";
 b.onclick=guard(async e=>{
  e.preventDefault();e.stopPropagation();b.disabled=true;
  try{await app._runGuarded(()=>cast(app))}finally{b.disabled=false;app.refreshUi()}
 });
 root.prepend(b);
}
export function gatewayCard(message,root){
 const job=flag(message).gateway;
 if(!job||!message.author||!root?.querySelector)return;
 const parent=root.querySelector(".message-content")??root;
 if(flag(message).done){parent.insertAdjacentHTML("beforeend","<b>Эффект разыгран</b>");return}
 if(!game.user.isGM&&!message.isAuthor)return;
 const btn=document.createElement("button");btn.type="button";btn.textContent="Разыграть последствия";
 btn.onclick=guard(async()=>{
  if(pending.has(message.id)||flag(message).done)return;
  pending.add(message.id);btn.disabled=true;
  try{
   const a=await fromUuid(job.runner),b=await fromUuid(job.target);
   if(!own(a)||!own(b)||!a.testUserPermission(message.author,"OWNER")||!a.itemTypes.cyberdeck?.some(i=>original(i)==="Militech Canto Mk.6"))return warn("Требуется подтверждение ГМ и персонаж с Canto.");
   if(!game.user.isGM&&game.users.activeGM)return warn("По подключённым целям решение подтверждает активный ГМ.");
   if(left(job.stamp)>0)return warn("До следующей волны · "+left(job.stamp)+" с");
   const p=gatewayPlan(1,b.getWoundState());
   if(!await ask("Врата Чёрного заслона","<p>"+esc(a.name)+" → <b>"+esc(b.name)+"</b></p><p>"+p.damage+" ПЗ в обход брони, 1d6 ЧЕЛ и −"+p.move+" СКО на три раунда. Проверьте право атаки и дальность.</p>"))return;
   const choice=await promptTargetItemSelection({mode:"shortCircuit",targetActor:b});
   if(!choice?.ids?.length&&!await ask("Короткое замыкание","<p>Разрешить остальные последствия без отключения имплантов?</p>"))return;
   const hp=await new Roll(p.damage).evaluate(),hum=await new Roll("1d6").evaluate(),move=await new Roll(p.move).evaluate();
   const crit=hp.dice[0].results.filter(x=>x.result===6).length>=2;
   if(flag(message).done)return;
   await updateFeatureFlag(message, ID, "done",true);
   try{await loss(b,hp.total,hum.total)}catch(err){await updateFeatureFlag(message, ID, "done", null);throw err}
   const value=Math.min(Math.max(0,b.system.stats.move.value),move.total);
   await make(b,"Врата · СКО −"+value,{move:-value},{note:"Снижение скорости на 3 раунда"},3);
   if(choice?.ids?.length)await applyQuickhackToTargetActor({targetActor:b,quickhackId:"shortCircuit",runnerActorId:a.id,selectedCyberwareIds:choice.ids.slice(0,3),selectedCyberwareNames:choice.names?.slice(0,3)??[]});
   if(p.prone&&CONFIG.statusEffects.some(e=>e.id==="prone"))await b.toggleStatusEffect("prone",{active:true});
   const lines=[crit?"ГМ · травма мозга без бонусного урона":"",p.prone?"Сбит с ног":"",p.save?"ГМ · немедленный спасбросок смерти со штрафом +10":""].filter(Boolean);
   await post(b,"<b>Врата</b> · ПЗ −"+hp.total+" · ЧЕЛ −"+hum.total+" · СКО −"+value+"<p>"+lines.join("<br>")+"</p>",[hp,hum,move]);
  }finally{btn.disabled=false;pending.delete(message.id)}
 });
 parent.append(btn);
}
