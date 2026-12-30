import {has as fitted93,slot as slot93,items as modules93,turn as round93,meta as state93} from "../../modules/automation/c93/profiles.js";
import { updateFeatureFlag, withFeature } from "../../modules/night-city/registry.js";
import {ID,SYS,programs,check,resolve,support} from "./rules.mjs";
import {deck,flag,esc,make,guard,warn,timer,left,available,skill,hardware,activate} from "./effects.mjs";
import Deck from "../../modules/apps/netrunning/cpr-netrunning-deck.js";
import {applyQuickhackDirectDamage as damage,applyQuickhackToTargetActor as native,promptTargetItemSelection as choose,resolveTargetActorDoc} from "../../modules/apps/netrunning/netrunning-effects.js";
import {slugify} from "../../modules/utils/system/i18n-text-utils.js";
export const openDeck=a=>Deck.open(a);
const netdriver=a=>flag(deck(a)).original==="NetWatch Netdriver Mk.1";
const damageDice=(a,n)=>netdriver(a)?(n+1)+"d6dl1":n+"d6";
const netBonus=a=>({"NetWatch Netdriver Mk.1":1,"Militech Canto Mk.6":1,"Militech Paraline":-1})[flag(deck(a)).original]??0;
const prog=i=>programs.find(p=>p.key===flag(i).script);
const slots=d=>d?.system.installedItems?.list??[];
const chat=(a,content,rolls=[])=>ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),content:'<section class="nc77-chat">'+content+'</section>',rolls},{messageMode:game.settings.get("core","messageMode")});
const prompt=(title,content,cb)=>foundry.applications.api.DialogV2.prompt({window:{title},content,ok:{label:"Применить",callback:(_,btn)=>cb(new FormData(btn.form))},rejectClose:false});
const ask=async(title,list)=>{
 if(!list.length)return null;
 return prompt(title,'<select name="item">'+list.map(([id,n])=>'<option value="'+esc(id)+'">'+esc(n)+'</option>').join("")+'</select>',f=>f.get("item"));
};
function blocked(a,q,item){
 return q.support&&a.effects.some(e=>flag(e).program===item.id&&flag(e).source);
}
async function pair(a,b,q,i){
 if(a.uuid===b.uuid||blocked(a,q,i))throw Error("Нужен другой союзник и свободная программа.");
 let value;
 if(q.i===12)value=await ask(q.name,[["handgun","Пистолеты"],["shoulderArms","Длинноствольное оружие"],["archery","Стрельба из лука"],["brawling","Драка"]]);
 if(q.i===13){
  const max=Math.min(3,Math.abs(b.getArmorPenaltyMods("move")));
  if(!max)throw Error("У цели нет штрафа за броню.");
  value=await prompt(q.name,'<p>Перенесите до трёх пунктов штрафа на нетраннера.</p>'+["ref","dex","move"].map((k,j)=>'<label>'+["РЕА","ЛОВ","СКО"][j]+'<input name="'+k+'" type="number" min="0" max="'+max+'" value="1"></label>').join(""),f=>Object.fromEntries(f));
 }
 if([12,13].includes(q.i)&&!value)return false;
 const [bonus,penalty]=support(q.i,value);
 const link=foundry.utils.randomID(),meta={link,program:i.id,note:q.tag,script:q.i};
 const e=await make(a,q.name+" → "+b.name,penalty,{...meta,peer:b.uuid,source:true},0,i.img);
 try{await make(b,q.name+" ← "+a.name,bonus,{...meta,peer:a.uuid},0,i.img)}catch(err){await e.delete();throw err}
 return true;
}
export async function stop(a,e){
 const f=flag(e);
 if(f.link){
  if(!f.source)return warn("Поддержку отключает нетраннер из своего листа.");
  const old=a.getFlag(SYS,"netrunning2070")?.netActions;
  if(!Number.isFinite(old)||old<1)return warn("Нужно сетевое действие. Откройте кибердеку и начните ход.");
  await a.update({["flags."+SYS+".netrunning2070.netActions"]:old-1});
  Deck.refreshAllOpen(a.id);
 }
 await e.delete();
}
async function nearby(b){
 if(!canvas?.ready)return [];
 const t=b.token?.object??b.getActiveTokens()?.[0];
 if(!t)return [];
 const seen=new Set([b.uuid]);
 const opts=canvas.tokens.placeables.filter(v=>v.actor?.isOwner&&v.actor.system.derivedStats?.hp&&v.actor.uuid!==b.uuid)
  .map(v=>({a:v.actor,d:canvas.grid.measurePath([t.center,v.center]).distance})).filter(v=>v.d<=8).sort((x,y)=>x.d-y.d).filter(v=>!seen.has(v.a.uuid)&&seen.add(v.a.uuid));
 if(!opts.length)return [];
 const result=await prompt("Заражение",'<p>Отметьте до двух ближайших противников в пределах 8 м.</p>'+opts.map(({a,d},j)=>'<p><label><input type="checkbox" name="victim" value="'+j+'"> '+esc(a.name)+' · '+d.toFixed(1)+' м</label></p>').join(""),f=>f.getAll("victim").slice(0,2).map(i=>opts[i].a.uuid));
 return opts.filter(v=>result?.includes(v.a.uuid)).map(v=>v.a);
}
async function apply(a,b,q,i){
 if(!a.isOwner||!b.isOwner||!i||prog(i)!==q)throw Error("Проверьте права на персонажей и наличие программы.");
 if(q.support)return pair(a,b,q,i);
 const rolls=[];
 const roll=async f=>{const r=await new Roll(f).evaluate();rolls.push(r);return r.total};
 let note=q.tag;
 if(q.native){
  const mode={6:"shortCircuit",8:"shardEject",14:"malfunction"}[q.i];
  const pick=mode?await choose({mode,targetActor:b}):null;
  if(mode&&!pick?.ids?.length){warn("Подходящие устройства не выбраны.");return false}
  const synapse=q.i===16?await new Roll(damageDice(a,3)).evaluate():null;
  const extraValue=q.i===10?await roll("1d6"):synapse?.total??null;
  if(synapse&&fitted93(a,62)&&synapse.dice[0].results.filter(r=>r.active&&r.result===6).length>=2){
   const {hit}=await import("../../modules/ops/impact.js");
   await hit(b,{location:"brain",bio:true,bonusDamage:5,damage:synapse.total,ablation:0,ignoreArmorPercent:100,ignoreBelowSP:0,damageLethal:true},{},null,()=>{});
   await chat(a,"Критическая травма головы • "+esc(b.name),[synapse]);return true;
  }
  const {createdEffect}=await native({targetActor:b,quickhackId:q.native,runnerActorId:a.id,extraValue,selectedCyberwareIds:pick?.ids,selectedCyberwareNames:pick?.names,limbKind:pick?.limbKind,shardId:pick?.ids?.[0]});
  if(createdEffect){
   const rounds=(q.i===5?0:q.i===22&&flag(deck(a)).original==="Segotari Joystick"?2:[15,22].includes(q.i)?1:20)*(netdriver(a)?2:1);
   const data={owned:true,note,script:q.i};
   if(rounds)data.stamp=timer(rounds*3);
   await createdEffect.update({["flags."+ID]:data,name:q.name+(pick?.names?.length?" · "+pick.names.join(", "):"")+(q.i===10?" · −"+extraValue:""),...(rounds?{"duration.value":game.combat?.started?rounds:rounds*3}:{})});
  }
  if(extraValue)note=(q.i===10?"СКО −":"ПЗ −")+extraValue;
 }else if(q.i===1){
  const n=await roll(damageDice(a,1));await damage(b,n);note="ПЗ −"+n;
 }else if(q.i===17){
  const others=await nearby(b);
  const notes=[];
  for(const victim of [b,...others]){
   const sk=skill(victim,"resistTortureOrDrugs");
   const k=sk?slugify(sk.name):"resistTortureOrDrugs";
   const total=await roll("1d10red")+Number(victim.getStat("will"))+Number(sk?.system.level??0)+Number(victim.bonuses?.[k]??0)+victim.getWoundStateMods();
   const n=total>16?0:await roll(damageDice(a,victim===b?2:1));
   if(n)await damage(victim,n);
   notes.push(victim.name+" · "+total+" против СЛ 16 · ПЗ −"+n);
  }
  note=notes.join(" / ");
 }else{
  let jam=null;
  if(q.i===7){
   jam=await ask("Выберите электронное оружие",b.itemTypes.weapon.map(w=>[w.id,w.name]));
   if(!jam){warn("Оружие не выбрано.");return false}
   const weapon=b.items.get(jam);
   note=weapon.name+" · перезапустите за действие, затем экипируйте";
   if(weapon.system.equipped==="equipped")await weapon.update({"system.equipped":"carried"});
  }
  if(q.i===18)note="Нетраннер и ещё "+await roll("1d6")+" чел. не воспринимаются как угроза";
  if(q.i===25)note="Срабатываний боезапаса · "+await roll("1d6")+". Выберите боеприпасы и примените их урон.";
  const n=({0:1200,9:1,18:20,23:1,24:3,25:1})[q.i]??0;
  const old=b.effects.find(e=>flag(e).script===q.i&&flag(e).jam===jam);
  if(old)await old.delete();
  await make(b,q.name+(jam?" · "+b.items.get(jam).name:""),{},{note,jam,script:q.i},n,i.img);
 }
 if(rolls.length)await chat(a,"<b>"+esc(q.name)+" → "+esc(b.name)+"</b><p>"+esc(note)+"</p>",rolls);
 return true;
}
async function request(a,b,q,i){
 const whisper=ChatMessage.getWhisperRecipients("GM").map(u=>u.id);
 if(!whisper.length)throw Error("В мире нет ведущего.");
 await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),whisper,content:"<b>2077 · "+esc(q.name)+"</b><p>"+esc(a.name)+" → "+esc(b.name)+"</p><p>"+esc(q.tag)+"</p>",flags:{[ID]:{request:{a:a.uuid,b:b.uuid,i:i.id,q:q.i}}}});
}
function renderRequest(m,el){
 const r=flag(m).request,q=programs[r?.q];
 if(!game.user.isGM||!r||!q||!m.whisper?.includes(game.user.id))return;
 const root=el.querySelector(".message-content")??el;
 if(flag(m).done){root.insertAdjacentHTML("beforeend","<b>Применено</b>");return}
 const btn=document.createElement("button");
 btn.type="button";btn.textContent="Проверить и применить";
 btn.onclick=guard(async()=>{
  if(btn.disabled||flag(m).done)return;
  btn.disabled=true;
  try{
   const a=await fromUuid(r.a),b=await fromUuid(r.b),i=a?.items?.get(r.i);
   if(a?.documentName!=="Actor"||b?.documentName!=="Actor"||!a.testUserPermission(m.author,"OWNER")||prog(i)!==q||!slots(deck(a)).includes(i.id))throw Error("Не удалось подтвердить программу или владельца.");
   if(!await foundry.applications.api.DialogV2.confirm({window:{title:"Применить скрипт?"},content:"<p>"+esc(a.name)+" → "+esc(b.name)+"</p><b>"+esc(q.name)+"</b><p>"+esc(q.tag)+"</p>",rejectClose:false}))return;
   if(flag(m).done)return;
   await updateFeatureFlag(m, ID, "done",true);
   try{if(!await apply(a,b,q,i))await updateFeatureFlag(m, ID, "done", null)}catch(err){ui.notifications.warn("Проверьте лист перед повторным применением.");throw err}
  }finally{btn.disabled=false}
 });
 root.append(btn);
}
async function combine(a,d,t,vm,q){
  if(flag(d).original!=="Tetratronic Rippler"||![5,16].includes(q.i))return null;
  const options=slots(d).map(id=>a.items.get(id)).filter(item=>{
   const second=prog(item);
   if(!second||second.i===q.i||second.dv>8||flag(item).recovery||left(flag(item).cooldown)||blocked(a,second,item))return false;
   return !check({vm,t:{...t,quickhackUsedThisTurn:false},q:second,blocked:false,cooldown:0});
  });
  if(!options.length)return null;
  const id=await ask("Rippler · при провале не сработают оба скрипта",[["","Только "+q.name],...options.map(item=>[item.id,prog(item).name+" · СЛ "+prog(item).dv])]);
  return options.find(item=>item.id===id);
}
function nearbyConnection(a,b){
 if(!canvas?.ready||a.isVirtual||b.isVirtual)return null;
 const x=canvas.tokens.get(a.tokenId)?.center??resolveTargetActorDoc(a)?.getActiveTokens()?.[0]?.center;
 const y=canvas.tokens.get(b.tokenId)?.center??resolveTargetActorDoc(b)?.getActiveTokens()?.[0]?.center;
 if(!x||!y)return null;
 return canvas.grid.measurePath([x,y]).distance;
}
async function repeatViral(app,i,q,first){
 const a=app.actor,d=deck(a),vm=app._buildViewModel();
 if(flag(d).original!=="Raven Microcybernetics Mk.3 Viral"||left(flag(d).viral)||flag(i).recovery||blocked(a,q,i))return;
 const others=[];
 for(const t of vm.targets??[]){
  if(t.id===first.id||check({vm:{...vm,netActions:1},t,q,blocked:false,cooldown:0}))continue;
  const dist=nearbyConnection(first,t);
  if(dist!=null&&dist<=12)others.push([t.id,t.name+" · "+dist.toFixed(1)+" м"]);
 }
 if(!others.length)return;
 const id=await ask("Viral · ещё одна попытка без затрат СД",[["","Пропустить"],...others]);
 if(!id)return;
 const prev=app.activeTargetId;
 try{
  app.activeTargetId=id;
  const t=app._buildViewModel().activeTarget;
  const distance=t&&nearbyConnection(first,t);
  if(t?.id===id&&distance!=null&&distance<=12)await run(app,i,q,true);
 }finally{app.activeTargetId=prev}
}
async function run(app,i,q,viral=false){
 const a=app.actor,d=deck(a),vm=app._buildViewModel(),t=vm.activeTarget;
 if(!d||!slots(d).includes(i.id))return warn("Установите программу в экипированную деку.");
 if(flag(i).recovery){
  const s=app._getPersistedState(),n=flag(i).recovery==="physical"?0:2;
  if(s.netActions<n)return warn("Для восстановления нужны два сетевых действия.");
  if(!n&&!await foundry.applications.api.DialogV2.confirm({window:{title:"Восстановить программу?"},content:"<p>Потратьте одно физическое действие.</p>",rejectClose:false}))return;
  s.netActions-=n;
  await app._savePersistedState(s);await updateFeatureFlag(i, ID, "recovery", null);return;
 }
 const wire93=state93(a).freeHack;
 const direct93=wire93?.turn===round93()&&wire93.id===q.native&&t&&!t.isVirtual&&resolveTargetActorDoc(t)?.uuid===wire93.target;
 if(q.native&&modules93(a,106).some(v=>slot93(v).quickhack===q.native)&&!direct93)return warn("Скрипт загружен в моноструну");
 const used=app._getPersistedState().connections[t?.id]?.revUsed??[];
 const attempt={vm:viral||direct93?{...vm,netActions:1}:vm,t,q,blocked:false,cooldown:viral?0:left(flag(i).cooldown),extra:available(a,"RAM Upgrade").length,used};
 const err=check(attempt);
 const nugs=a.effects.find(e=>flag(e).dose==="RAM Nugs"&&!e.disabled&&left(flag(e).stamp));
 let paid=false;
 if(nugs&&!viral&&err==="Лимит попыток по цели"&&!left(flag(nugs).spentAt)&&!check({...attempt,extra:attempt.extra+1})){
  paid=await foundry.applications.api.DialogV2.confirm({window:{title:"RAM Nugs"},content:"<p>Потратить 2 Человечности на дополнительный взлом за сетевое действие?</p>",rejectClose:false});
 }
 let biotech=false;
 const previous=app._getPersistedState().connections[t?.id]?.biotech;
 if(!paid&&err==="Лимит попыток по цели"&&flag(d).original==="Biotech Mk.4"&&previous===q.i&&vm.netActions>=1&&!left(flag(d).retry)&&!left(flag(i).cooldown)){
  biotech=await foundry.applications.api.DialogV2.confirm({window:{title:"Biotech Mk.4"},content:"<p>Повторить попытку с −1 за сетевое действие?</p>",rejectClose:false});
 }
 if(err&&!biotech&&!paid)return warn(err);
 const b=t.isVirtual?null:resolveTargetActorDoc(t);
 if(!t.isVirtual&&!b)return warn("Цель больше недоступна.");
 if(blocked(a,q,i))return warn("Сначала отключите поддержку в панели 2077.");
 if(q.support&&a.uuid===b?.uuid)return warn("Выберите союзника.");
 const pairItem=await combine(a,d,t,vm,q),other=prog(pairItem);
 const hit=await app._rollD10(q.name+" · СЛ "+q.dv);
 if(!hit)return;
 const pairRoll=other?await app._rollD10(other.name+" · СЛ "+other.dv,"",{allowLuck:false}):null;
 if(other&&!pairRoll)return;
 if(viral)await updateFeatureFlag(d, ID, "viral",timer(3));
 if(paid){
  const human=a.system.derivedStats.humanity;
  await a.update({"system.derivedStats.humanity.value":human.value-2});
  await updateFeatureFlag(nugs, ID, "spentAt",timer(3));
 }
 const luck=await app._consumePendingLuck(),price=d.system.price?.market??500;
 const quality=flag(d).quality??(flag(d).original?(price<500?"poor":price>500?"excellent":"normal"):d.system.quality);
 const feen=hardware(a,"Feen-X")[0];
 const mod=vm.checkMod+luck-(biotech?1:0)+(feen?Math.trunc(-a.getWoundStateMods()/2):0);
 const meta=feen&&hit.meta.first===1&&!left(flag(feen).cooldown)?{...hit.meta,total:1}:hit.meta;
 if(meta!==hit.meta)await updateFeatureFlag(feen, ID, "cooldown",timer(3));
 const result=resolve(q,meta,vm.interfaceRank,mod,quality,flag(d).original);
 const additional=other?resolve(other,pairRoll.meta,vm.interfaceRank,mod-luck,quality,flag(d).original):null;
 if(additional&&!additional.success)result.success=false;
 if(direct93){await a.update({["flags."+SYS+".six.loadout.freeHack"]:null});result.cost=0}
 if(viral)result.cost=0;
 const s=app._getPersistedState(),c=s.connections[t.id]??={status:t.status,breachedIds:[],effects:[]};
 for(const old of Object.values(s.connections))delete old.biotech;
 if(biotech)await updateFeatureFlag(d, ID, "retry",timer(3));
 if(!biotech&&flag(d).original==="Biotech Mk.4"&&q.dv>=10&&!result.success&&q.dv-result.total<=2&&!result.recovery)c.biotech=q.i;
 c.revUsed=[...(c.quickhackUsedThisTurn?(used.length?used:[-1]):[]),q.i,...(other?[other.i]:[])];c.quickhackUsedThisTurn=true;
 if(result.success&&!q.support&&![0,15,18].includes(q.i))c.status="DETECTED";
 s.netActions=Math.max(0,s.netActions-result.cost);
 const rolls=[hit.roll,...(pairRoll?[pairRoll.roll]:[])],gm=b&&(!b.isOwner||q.i===17&&!game.user.isGM);
 if(result.success&&t.isVirtual){
  if([1,16].includes(q.i)){
   const r=await new Roll(damageDice(a,q.i===1?1:3)).evaluate();rolls.push(r);c.virtualHp=Math.max(0,t.hp-r.total);
  }else c.effects=[...(c.effects??[]),{id:q.native??q.key,label:q.name,remaining:q.support?"∞":(([15,22,23].includes(q.i)?1:q.i===24?3:20)*(netdriver(a)?2:1))+"r",isFire:q.i===5,isKO:q.i===26}];
 }
 if(other&&result.success&&t.isVirtual){
  if(other.i===1){
   const zap=await new Roll("1d6").evaluate();rolls.push(zap);c.virtualHp=Math.max(0,(c.virtualHp??t.hp)-zap.total);
  }else c.effects=[...(c.effects??[]),{id:other.native??other.key,label:other.name,remaining:other.support?"∞":"20r",isFire:other.i===5}];
 }
 if(additional?.recovery)await updateFeatureFlag(pairItem, ID, "recovery",additional.recovery);
 await app._savePersistedState(s);
 const ram=hardware(a,"RAM Manager")[0];
 if(result.success){
  for(const e of available(a,"RAM Manager"))await e.delete();
 }else if(ram&&!left(flag(ram).cooldown)&&!available(a,"RAM Manager").length)await activate(ram);
 if(q.dv===12)await updateFeatureFlag(i, ID, "cooldown",timer(30));
 if(result.recovery)await updateFeatureFlag(i, ID, "recovery",result.recovery);
 const line=esc(a.name)+" → "+esc(t.name)+"<br><b>"+q.name+" · "+result.total+" против СЛ "+q.dv+" · "+(result.success?"успех":"неудача")+"</b><p>Интерфейс "+vm.interfaceRank+" · кубик "+meta.total+" · модификатор "+(mod+result.bonus)+" · действий −"+result.cost+"</p>";
 await chat(a,line+(other?"<p>Rippler · "+esc(other.name)+" · "+additional.total+" против СЛ "+other.dv+" · "+(result.success?"оба сработали":"оба отменены")+"</p>":"")+(result.success?"<p>"+esc(q.tag)+(gm?" · требуется подтверждение ведущего":"")+"</p>":"")+(result.recovery?"<b>Восстановите программу</b>":""),rolls);
 if(result.success&&b){
  if(gm)await request(a,b,q,i);
  else if(!await apply(a,b,q,i))ui.notifications.info("Проверка выполнена. Эффект не применён.");
  if(other){
   if(gm)await request(a,b,other,pairItem);
   else await apply(a,b,other,pairItem);
  }
 }
 if(!viral&&result.success)await repeatViral(app,i,q,t);
}
const wrapped=new WeakSet();
function deckActions(app){
 const readState=app._getPersistedState.bind(app),saveState=app._savePersistedState.bind(app);
 app._getPersistedState=()=>{
  const state=readState(),bonus=netBonus(app.actor);
  if(!bonus)return state;
  state.maxNetActions=Math.max(1,state.maxNetActions+bonus);
  const old=app.actor.getFlag(SYS,"netrunning2070")?.netActions;
  state.netActions=typeof old==="number"?Math.min(state.maxNetActions,Math.max(0,old)):state.maxNetActions;
  return state;
 };
 let resetting=false;
 app._savePersistedState=async s=>{
  if(resetting&&netBonus(app.actor)){
   s.netActions=Math.max(1,s.netActions+netBonus(app.actor));resetting=false;
   for(const c of Object.values(s.connections??{}))delete c.biotech;
  }
  return saveState(s);
 };
 const hasScripts=()=>slots(deck(app.actor)).some(k=>prog(app.actor.items.get(k)));
 if(typeof app._handleNewTurn==="function"){
  const next=app._handleNewTurn.bind(app);
  app._handleNewTurn=async(...args)=>{
   let r;resetting=true;try{r=await next(...args)}finally{resetting=false}
   if(!game.combat?.started&&app.actor.isOwner){
    const d=deck(app.actor);
    if(flag(d).viral)await updateFeatureFlag(d, ID, "viral", null);
    if(flag(d).retry)await updateFeatureFlag(d, ID, "retry", null);
    for(const e of app.actor.effects)if(flag(e).dose==="RAM Nugs"&&flag(e).spentAt)await updateFeatureFlag(e, ID, "spentAt", null);
    for(const k of ["RAM Upgrade","RAM Manager"])for(const e of available(app.actor,k))await e.delete();
   }
   return r;
  };
 }
 if(typeof app._handleJackIn==="function"){
  const jack=app._handleJackIn.bind(app);
  app._handleJackIn=async(...args)=>{
   const name=flag(deck(app.actor)).original;
   const bonus=({"Arasaka Shadow Mk.5":1,"Arasaka Ninja":2,"Polska Redhanded":2,"Nu-Tek Deck’d Out":-1})[name];
   if(!bonus)return jack(...args);
   const vm=app._buildViewModel();
   if(!vm.activeTarget||app._getPersistedState().connections[vm.activeTarget.id]?.status)return jack(...args);
   const original=app._buildViewModel;
   let first=true;
   app._buildViewModel=function(...a){
    const model=original.apply(this,a);
    if(first){first=false;model.checkMod+=bonus}
    return model;
   };
   try{return await jack(...args)}finally{app._buildViewModel=original}
  };
 }
 if(typeof app._handleBreach==="function"){
  const breach=app._handleBreach.bind(app);
  app._handleBreach=async(...args)=>{
   if(!hasScripts())return breach(...args);
   const vm=app._buildViewModel(),t=vm.activeTarget;
   const walls=t?.floors?.filter(x=>x.type==="passwall"&&!x.breached)??[];
   const r=await breach(...args);
   if(!t||!walls.length)return r;
   const state=app._getPersistedState(),c=state.connections[t.id];
   if(!c||state.netActions!==vm.netActions-1)return r;
   const success=walls.some(w=>c.breachedIds?.includes(w.id));
   const ram=hardware(app.actor,"RAM Manager")[0];
   if(success){
    for(const e of available(app.actor,"RAM Manager"))await e.delete();
    if(walls.length===1){
     state.netActions++;
     await app._savePersistedState(state);
     ui.notifications.info("Последний заслон пройден · возвращено сетевое действие.");
    }
   }else if(ram&&!left(flag(ram).cooldown)&&!available(app.actor,"RAM Manager").length)await activate(ram);
   app.refreshUi();
   return r;
  };
 }
}
import {gatewayButton,gatewayCard} from "./corgo-canto.mjs";
Hooks.on("renderChatMessageHTML",withFeature("cpr-night-city-2077", gatewayCard));
function cards(app){
 const root=app.element?.querySelector(".cpr-nd-qh-grid");
 if(!root)return;
 gatewayButton(app,root);
 root.querySelectorAll(".nc77-card").forEach(x=>x.remove());
 root.querySelectorAll("[data-nc77-hidden]").forEach(x=>{x.style.removeProperty("display");delete x.dataset.nc77Hidden});
 const a=app.actor,d=deck(a);
 const list=slots(d).map(id=>a.items.get(id)).filter(i=>i&&prog(i)).sort((i,j)=>prog(j).i-prog(i).i);
 for(const i of list){
  const q=prog(i),f=flag(i),time=left(f.cooldown);
  const old=q.native&&root.querySelector('[data-quickhack-id="'+q.native+'"]');
  if(old){old.style.display="none";old.dataset.nc77Hidden="1"}
  const btn=document.createElement("button");btn.type="button";
  btn.className="cpr-nd-qh-card is-tier-simple nc77-card";
  const tip=f.recovery?"Восстановить · "+(f.recovery==="net"?"2 сет. действия":"1 физ. действие"):time?"Перезарядка · "+time+" с":q.tag;
  btn.title=tip;
  btn.innerHTML='<div class="cpr-nd-qh-top"><span class="cpr-nd-qh-name">'+q.name+'</span><span class="cpr-nd-qh-dv">СЛ '+q.dv+'</span></div><div class="cpr-nd-qh-tag">Ревизия · '+tip+'</div>';
  btn.onclick=guard(async e=>{e.preventDefault();e.stopPropagation();try{await app._runGuarded(()=>run(app,i,q))}finally{app.refreshUi()}});
  root.prepend(btn);
 }
}
export function attach(app){
 if(!wrapped.has(app)){
  deckActions(app);
  const refresh=app.refreshUi.bind(app);
  app.refreshUi=(...args)=>{const r=refresh(...args);cards(app);return r};
  wrapped.add(app);
 }
 cards(app);
}
Hooks.on("renderChatMessageHTML",withFeature("cpr-night-city-2077", renderRequest));
Hooks.on("renderCPRNetrunningDeckApp",withFeature("cpr-night-city-2077", attach));
