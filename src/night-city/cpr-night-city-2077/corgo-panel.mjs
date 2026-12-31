import { updateFeatureFlag } from "../../modules/night-city/registry.js";
import {ID,SYS,implants} from "./rules.mjs";
import {flag,guard,esc,warn,skill,left,timer,activate,installed,blocked,make,deck} from "./effects.mjs";
import {choices,original,children,rule,mods,project,armorPenalty,conflict} from "./corgo-logic.mjs";
import {context,select,selected,turn} from "./corgo-runtime.mjs";
import {checkSkill,take,finish,chat,hit,link,machine,getSkill} from "./corgo-actions.mjs";
import {openDeck} from "./deck.mjs";
import {coverage} from "./corgo-audit.mjs";
const dialog=()=>foundry.applications.api.DialogV2;
const ask=(title,body,ok="Подтвердить")=>dialog().prompt({window:{title},content:body,ok:{label:ok,callback:(_,btn)=>Object.fromEntries(new FormData(btn.form))},rejectClose:false});
const num=(name,caption,value,min=0,max=9999)=>'<label class="form-group">'+esc(caption)+' <input name="'+name+'" type="number" step="1" min="'+min+'" max="'+max+'" required value="'+value+'"></label>';
const tick=(name,text,checked=false)=>'<label class="cv3-tick"><input name="'+name+'" type="checkbox" '+(checked?"checked":"")+'>'+esc(text)+'</label>';
const opts=(name,rows)=>'<select name="'+name+'">'+rows.map(([k,t])=>'<option value="'+esc(k)+'">'+esc(t)+'</option>').join("")+'</select>';
const badge=t=>'<span class="cv3-tag">'+esc(t)+'</span>';
const metric=(k,v)=>'<div><strong>'+esc(v)+'</strong><small>'+esc(k)+'</small></div>';
const title={host:"Оружие с обвесом Корго",weapons:"Оружие","iconic-weapons":"Культовое оружие","weapon-mods":"Моды","weapon-attachments":"Обвесы",armor:"Броня","armor-upgrades":"Улучшения брони",ammo:"Боеприпасы",gear:"Снаряжение","iconic-gear":"Культовое снаряжение",cyberware:"Импланты","iconic-cyberware":"Культовые импланты","cyberware-upgrades":"Улучшения имплантов","operating-systems":"ОС",garage:"Транспорт","garage-mods":"Оснащение транспорта",drones:"Дроны и турели"};
const time=x=>x>=86400?Math.round(x/8640)/10+" дн.":x>=3600?Math.round(x/360)/10+" ч":x>=60?Math.ceil(x/60)+" мин":x+" с";
async function check(a,k,dv,caption){
 const actors=[a,...Array.from(game.user.targets??[]).map(t=>t.actor).filter(b=>b&&b!==a&&b.isOwner)];
 const f=await ask(caption,opts("actor",actors.map((b,j)=>[j,b.name]))+num("dv","СЛ",dv,0,100)+num("mod","Модификатор",0,-60,60),"Проверка");
 if(!f)return;
 const b=actors[f.actor],item=getSkill(b,k);
 if(!item||k==="craft"){
  const s=await ask(caption,opts("skill",b.itemTypes.skill.map(x=>[x.id,x.name]).sort((a,b)=>a[1].localeCompare(b[1])))+num("tech","Дополнительная база",0,-30,30),"Бросить");
  if(!s)return;
  return checkSkill(b,"@"+s.skill,+f.dv,+f.mod+Number(s.tech),null,caption);
 }
 return checkSkill(b,k,+f.dv,+f.mod,null,caption);
}
export async function damage(i){
 const u=machine(i),isDrone=!!rule(i).hp;
 const f=await ask(i.name,num("raw","Урон до брони",0)+num("ablate","Потеря SP при пробитии",1)+tick("half","Учитывать половину SP")+(isDrone?tick("head","Прицельно в голову")+num("bonus","Бонус за травму",0)+opts("injury",[["normal","Нет иммунитета"],...["Челюсть","Лёгкое","Сотрясение","Череп","Трахея","Ухо","Позвоночник","Разрыв мышцы","Хлыстовая травма"].map(t=>["immune",t+" · иммунитет"])])+"<p>Корго, стр. 153. При иммунитете эффект и бонус отменяются, повторного броска нет.</p>":tick("explosive","Взрыв · использовать реактивную защиту")+tick("direct","Эпицентр в клетке машины")+"<p>Только урон корпусу. Стекло и пассажиры считаются отдельно.</p>"),"Применить");
 if(f)await hit(i,{raw:+f.raw,ablate:+f.ablate,head:!!f.head,half:!!f.half,bonus:+(f.bonus||0),immune:f.injury==="immune",explosive:!!f.explosive,direct:!!f.direct});
}
async function setMeter(i){
 const u=machine(i);
 const f=await ask("Обслуживание · "+i.name,num("hp","Прочность",u.hp,0,u.max)+num("sp","Броня",u.sp,0,u.spMax),"Сохранить");
 if(f&&Number.isInteger(+f.hp)&&Number.isInteger(+f.sp)&&+f.hp<=u.max&&+f.hp>=0&&+f.sp<=u.spMax&&+f.sp>=0)await updateFeatureFlag(i, ID, "machine",{hp:+f.hp,loss:u.spMax-f.sp});
}
async function drone(i){
 const f=await ask(i.name,num("dv","СЛ атаки",15,0,80)+num("mod","Модификатор",0,-20,20)+num("dice","Урон · число d6",0,0,20)+"<p>Выберите урон установленного оружия. 0 — только проверка.</p>","Атаковать");
 if(!f||!machine(i).hp)return;
 const r=await checkSkill(i.actor,"Боевой показатель",+f.dv,+f.mod,rule(i).cn,i.name);
 if(r.success&&+f.dice>0&&+f.dice<=20){
  const roll=await new Roll(Math.trunc(+f.dice)+"d6").evaluate();
  await chat(i.actor,"<b>"+esc(i.name)+"</b> · урон "+roll.total+(roll.dice[0].results.filter(x=>x.result===6).length>=2?" · критическая травма":""),[roll]);
 }
}
async function dose(i){
 const r=rule(i),n=original(i);
 const f=await ask(i.name,"<p>Будет списана одна доза. "+(r.dv?"После окончания — автоматическая проверка сопротивления СЛ "+r.dv+".":"")+"</p>"+(n==="Juice"?"<p>Подтвердите завершение суток подготовки вне боя.</p>":"")+(r.seconds===2592000?num("days","Дней в игровом месяце",30,28,31):"")+(r.dv?tick("spike","Spiked · СЛ +2 для этого компонента"):"")+(n==="S-KEEF"?tick("aero","Используется аэрозоль"):""),"Применить");
 if(f)await take(i,{delivery:!!f.aero,spiked:!!f.spike,month:+f.days||30});
}
async function install(i){
 const a=i.actor,car=rule(i).pack==="garage-mods";
 const targets=a.items.filter(x=>x!==i&&(car?x.type==="vehicle":x.type===i.system.type&&x.system.installedItems?.allowed));
 if(!targets.length)return warn("Подходящие носители отсутствуют.");
 const f=await ask(i.name,opts("item",targets.map(x=>[x.id,x.name]))+(original(i)==="Weapon Tuning"?[["Точность","−3 к урону","−1 к атаке"],["Эргономика","+1 слот","+1 к атаке"],["Мощность","+3 к урону","+1 к потере SP"],["Вес","+1 действие на перезарядку","−1 РЕА, ЛОВ и СКО"]].map(([label,l,r],j)=>'<label>'+label+opts("t"+j,[["A",l],["B",r]])+'</label>').join(""):"")+(original(i)==="Combat Weave"?opts("stat",[["ref","РЕА"],["dex","ЛОВ"],["move","СКО"]]):"")+"<p>Проверьте совместимость и стоимость по карточке. Выбор носителя не оплачивает работу техника.</p>","Установить");
 if(!f)return;
 const h=a.items.get(f.item);
 if(car)return link(i,h);
 const err=conflict(h,[i]);if(err)return warn(err);
 const ok=await h.installItems([i]);
 if(ok&&f.t0)await updateFeatureFlag(i, ID, "tuning",[f.t0,f.t1,f.t2,f.t3].join(""));
 if(ok&&f.stat)await updateFeatureFlag(i, ID, "stat",f.stat);
}
const charges={"Synaptic Accelerator":[14400,"Переброс провала"],"Titanium Bones":[86400,"Отменить эффект травмы"],"RAM Recoup":[3,"Нейтрализовать эффект"],"Behavioral Imprint-Synced Faceplate":[1800,"Сменить личность"],"Cockatrice Optics":[3,"Активировать оптику"],"Reinforced Tendons":[3,"Прыжок"],"C-Link Socket":[86400,"Применить суточный эффект"],"Blood Pump":[172800,"Израсходовать Speedheal"],"Pax":[3600,"Разрядить батарею"]};
const tracked=new Map();
// Use the system's inventory unless the GM opted in to the separate 2077 runtime.
export async function openEquipment(actor,item){
 if(!actor?.isOwner||actor.compendium)return;
 if(!game.settings.get(SYS,"nightCityCorgoRuntime")&&["character","mook"].includes(actor.type)){
  const {card}=await import("../../modules/automation/rules.js");
  if(item ? card(item)!==undefined : actor.items.some(i=>card(i)!==undefined)||!actor.items.some(i=>original(i))){
   const {openSix}=await import("../../modules/automation/main.js");
   return openSix(actor,5,item);
  }
 }
 return equipment(actor,item);
}
export async function equipment(a,first=null){
 if(!a?.isOwner||a.compendium)return;
 if(tracked.has(a.uuid)){const other=tracked.get(a.uuid);other.dlg.bringToFront();other.go(first);return}
 let root,filter="",category="",cur=first?.id??first,working=false;
 const hooks=[];
 const draw=()=>{
  if(!root?.isConnected)return;
  const list=a.items.filter(i=>original(i)||i.type==="weapon"&&mods(i).length).sort((l,r)=>l.name.localeCompare(r.name,"ru")),buttons=[];
  const btn=(label,fn,style="")=>'<button type="button" class="'+style+'" data-do="'+(buttons.push(fn)-1)+'">'+esc(label)+'</button>';
  const items=list.filter(i=>(!category||(rule(i).pack??"host")===category)&&[i.name,original(i),rule(i).page+""].join(" ").toLowerCase().includes(filter.toLowerCase()));
  const i=items.find(i=>i.id===cur)??items[0];cur=i?.id;
  let section="",body="";
  if(i){
   const n=original(i),s=i.system,r=rule(i);
   const detail=(label,text)=>'<section><h4>'+esc(label)+'</h4>'+text+'</section>';
   const row=(...values)=>'<div class="cv3-grid">'+values.join("")+'</div>';
   const add=(...values)=>'<div class="cv3-tools">'+values.join("")+'</div>';
   section='<div class="cv3-head"><div>'+badge(title[r.pack]??"Оружие с обвесом Корго")+' '+(r.page?badge("Стр. "+r.page):"")+'</div>'+btn("Карточка",()=>i.sheet.render(true))+'</div><h2>'+esc(i.name)+'</h2>'+(i.name!==n?'<small>'+esc(n)+'</small>':"");
   if(i.type==="weapon"||s.isWeapon||s.modifiers?.secondaryWeapon?.configured){
    const c=context(i),p=project(n,{...c,formula:s.damage}),o=choices(n,c.parts);
    body+=row(metric("Базовый урон",r.onlyAuto?r.autoDie||"2d6":p.formula),metric("Темп",s.rof),metric("Расход",r.onlyAuto?r.af??10:s.isRanged?p.cost:"—"),metric("Магазин",s.isRanged?s.magazine.value+" / "+(i.getMagazineCapacity?.()??s.magazine.max):"—"));
    if(c.loaded?.startsWith("Improved EMP"))o.machine="Дрон или FBC · без снижения урона";
    const details=[];
    if(c.tuning)details.push("Настройка "+c.tuning+(c.tuning[3]==="A"?" · перезарядка +1 действие":""));
    if(r.aim)details.push("Прицельно +"+r.aim+"d6");
    if(r.charge)details.push("Заряд +"+r.charge+"d6");
    if(r.chargeCost)details.push("Заряд · "+r.chargeCost+" патр.");
    if(s.fireModes?.autoFire)details.push("Авто · "+project(n,{...c,mode:"autofire"}).cost+" патр. · "+(r.autoDie??"2d6"));
    if(p.ab)details.push("Потеря SP +"+p.ab);
    if(p.crit)details.push("Крит от "+p.crit);
    if(p.bonus)details.push("Бонус травмы +"+p.bonus);
    if(c.parts.some(x=>x.startsWith("Backpack Magazine")))details.push("Перезарядка +2 действия");
    if(c.parts.some(x=>x.startsWith("Belt Box")))details.push("Перезарядка +1 действие");
    if(details.length)body+=add(...details.map(badge));
    if(Object.keys(o).length)body+=detail("Условия следующей атаки",Object.entries(o).map(([k,t])=>tick(k,t,selected(i)[k])).join("")+add(btn("Задать",()=>select(i,Object.fromEntries(Object.keys(o).map(k=>[k,root.querySelector('[name="'+k+'"]').checked]))),"go"),btn("Сброс",()=>select(i,{}))));
    body+='<p>Атака и урон — на листе персонажа. Условия действуют до выстрела или смены хода.</p>';
    if(c.needsBolt)body+=btn("Передёрнуть затвор · действие",()=>updateFeatureFlag(i, ID, "needsBolt", null),"go");
    const has=k=>c.parts.includes(k),f=flag(i);
    if(r.fold||has("Folding Structure")||has("Flexible Grip")||has("Collapsible Frame")){
     const noCost=r.fold==="free"||has("Collapsible Frame");
     body+=add(btn((c.folded?"Разложить":"Сложить")+(noCost?" · свободно":" · действие"),async()=>{
      if(n==="Kang Tao B-68 Youmei"&&(s.magazine.value>0||children(i).some(x=>x.type==="ammo")))return warn("Сначала извлеките магазин.");
      await i.update({["flags."+ID+".folded"]:!c.folded,["flags."+ID+".unfolded"]:c.folded?turn():null});
     }),c.folded?badge(has("Folding Structure")?"Атака −2":"Сложено · атака недоступна"):c.justOpened&&has("Collapsible Frame")?badge("Без прицельного выстрела до конца хода"):"");
    }
    if(has("Cocking Lever"))body+=f.cocked?badge("Взведено · +1d6 и −1 SP"):btn("Взвести рычаг · действие",()=>updateFeatureFlag(i, ID, "cocked",true));
    if(r.loader||has("Autoloader")||has("Mag Coupler")){
     body+=add(btn(f.fastReload?"Подготовить заново · действие":"Использовать перезарядку за движение",async()=>{
      if(f.fastReload)return updateFeatureFlag(i, ID, "fastReload", null);
      if(s.magazine?.value!==0)return warn("Нужен пустой магазин.");
      if(has("Mag Coupler")&&!await dialog().confirm({window:{title:"Сдвоенный магазин"},content:"<p>Оружие в двух руках?</p>",rejectClose:false}))return;
      await i.reload();
      if(i.system.magazine.value>0)await updateFeatureFlag(i, ID, "fastReload",true);
     }),badge(f.fastReload?"Израсходовано":"Готово"));
    }
    if(c.zenith)body+=badge("Zenith · первая одиночная атака +1");
    if(flag(i).jammed)body+=btn("Устранить задержку · 1 действие",()=>updateFeatureFlag(i, ID, "jammed", null));
    if(flag(i).broken)body+=add(badge("Разрушено"),game.user.isGM?btn("ГМ · отменить разрушение",()=>i.update({["flags."+ID+".-=broken"]:null,["flags."+ID+".chain"]:0})):"");
    if(flag(i).repair)body+=btn("Подтвердить ремонт",()=>updateFeatureFlag(i, ID, "repair", null));
   }
   if(i.type==="armor"&&!s.isShield)body+=row(...["ref","dex","move"].map((k,j)=>metric(["РЕА","ЛОВ","СКО"][j],-armorPenalty(i,k))));
   if(i.type==="itemUpgrade"){
    const host=a.items.find(x=>children(x).includes(i)||flag(x).links?.includes(i.id));
    if(n==="REACTIVE ARMOR"&&flag(i).spent)body+=btn("Подтвердить ремонт",()=>updateFeatureFlag(i, ID, "spent", null));
    if(flag(i).spent)body+=badge("Израсходовано");else body+=detail("Установка",esc(r.fits??"")+(host?add(badge(host.name),r.pack==="garage-mods"?btn("Снять",()=>link(i,host)):""):add(btn("Выбрать носитель",()=>install(i),"go"))));
   }
   if(r.turret){
    const ammo=flag(i).stock??r.turret;
    body+=row(metric("Боезапас",ammo+" / "+r.turret),metric("Темп",r.rof),metric("Урон",r.turretDice?r.turretDice+"d6":"2d6 × до 6"));
    body+=add(btn("Огонь",async()=>{
     const auto=!r.turretDice,skillName=auto?"autofire":"heavyWeapons";
     const f=await ask(i.name,num("dv","СЛ по дистанции",15,0,80)+num("mod","Сумма модификаторов",0,-60,60)+(auto?tick("heavy","Тяжёлый ствол · −2, 20 патронов"):''), "Огонь");
     if(!f)return;
     const cost=auto?(f.heavy?20:10):n==="MINI-SWARM LAUNCHER"?2:1;
     if(!machine(a.items.find(x=>flag(x).links?.includes(i.id))??i).hp&&n!=="MINI-SWARM LAUNCHER")return warn("Проверьте установку и состояние машины.");
     if((flag(i).stock??r.turret)<cost)return warn("Боезапас исчерпан.");
     const res=await checkSkill(a,skillName,+f.dv,+f.mod-(f.heavy?2:0),null,i.name);
     await updateFeatureFlag(i, ID, "stock",(flag(i).stock??r.turret)-cost);
     if(res.success){
      const roll=await new Roll(auto?(f.heavy?"1d6+1d10":"2d6"):r.turretDice+"d6").evaluate();
      const crit=roll.dice[0].results.filter(x=>x.result===6).length>=2;
      await chat(a,esc(i.name)+" · "+(roll.total*(auto?Math.min(res.margin,6):1))+" урона"+(crit?" · травма +"+(n.startsWith("MIL-40")?10:5):""),[roll]);
     }
    },"go"),btn("Зарядить",async()=>{
     const f=await ask(i.name,num("amount","Заряжено после перезарядки",r.turret,0,r.turret)+"<p>Учтите потраченные действия и патроны в запасе.</p>");
     if(f&&+f.amount>=0&&+f.amount<=r.turret)await updateFeatureFlag(i, ID, "stock",Math.floor(+f.amount));
    }));
   }
   if(n.startsWith("Subsonic Ammunition"))body+=btn("Проверить слух · −2",async()=>{
    const options=[a,...Array.from(game.user.targets??[]).map(t=>t.actor).filter(b=>b&&b!==a&&b.isOwner)];
    const f=await ask(i.name,opts("observer",options.map((b,j)=>[j,b.name]))+num("dv","СЛ одиночного выстрела",15,0,50));
    if(f)await checkSkill(options[f.observer],"perception",+f.dv,-2,null,i.name);
   });
   if(n==="Wolfpack Linear Frame"){
    body+=add(btn(flag(i).linkedFrame?"Отключить раму":"Подтвердить два разъёма и подключить",()=>updateFeatureFlag(i, ID, "linkedFrame",!flag(i).linkedFrame)),badge(s.equipped==="equipped"?"Экипировано":"Наденьте раму"));
   }
   if(n==="Crime Scene Hologram Projector"){
    const bonus=a.itemTypes.role?.some(x=>/lawman|enforcer|законник|полицейск/i.test(x.name))?4:2;
    body+=add(...[["deduction","Дедукция"],["criminology","Криминология"]].map(([key,label])=>btn(label+" +"+bonus,async()=>{
     const f=await ask(label,num("dv","СЛ сцены",15,0,50)+tick("law","Законник / силовик",bonus===4));
     if(f)await checkSkill(a,key,+f.dv,f.law?4:2,null,i.name);
    })));
   }
   if(n==="MaxDoc Inhaler"){
    const held=a.items.get(flag(i).held);
    body+=held?add(badge(held.name),btn("Применить",async()=>{
     const qty=held.system.amount;
     await dose(held);
     if(held.system.amount<qty)await updateFeatureFlag(i, ID, "held", null);
    },"go"),btn("Извлечь",()=>updateFeatureFlag(i, ID, "held", null))):btn("Выбрать дозу",async()=>{
     const list=a.itemTypes.drug?.filter(x=>rule(x).seconds&&x.system.amount>0)??[];
     if(!list.length)return warn("Нет подходящих доз.");
     const f=await ask(i.name,opts("dose",list.map(x=>[x.id,x.name]))+"<p>Доза спишется при применении.</p>");
     if(f)await updateFeatureFlag(i, ID, "held",f.dose);
    });
   }
   if(n==="CAMLINK HEADSET"||n==="ARASAKA REPLICATOR"){
    const link=n==="CAMLINK HEADSET",job=flag(i).job,part=a.items.get(job?.id),wait=left(job?.stamp);
    if(part)body+=add(badge(part.name),badge(link?"Управление · 40 м":time(wait)),btn(link?"Отключить":wait?"Отменить":"Завершить ремонт",async()=>{
     if(!link&&!wait)await updateFeatureFlag(part, ID, "machine", null);
     await updateFeatureFlag(i, ID, "job", null);
    }));
    else body+=btn(link?"Взять под управление":"Запустить ремонт",async()=>{
     const list=a.items.filter(x=>rule(x).hp);
     if(!list.length)return warn("В инвентаре нет дронов.");
     const f=await ask(i.name,opts("id",list.map(x=>[x.id,x.name]))+(link?"<p>Подтвердите доступ к узлу, нейропорт, дистанцию и свободный слот очков.</p>":"<p>Подтвердите, что размер не превышает автомобиль и дрон подлежит ремонту.</p>"));
     if(!f)return;
     const x=a.items.get(f.id),price=x.system.price?.market;
     const duration=price<=100?3600:price<=500?21600:price<=1000?86400:price<=5000?604800:1209600;
     if(!link&&a.items.some(o=>original(o)===n&&flag(o).job?.id===x.id))return warn("Этот дрон уже ремонтируется.");
     await updateFeatureFlag(i, ID, "job",{id:x.id,stamp:link?null:timer(duration)});
    });
   }
   if(n==="Vial of Neurotoxin"){
    const active=a.effects.find(e=>flag(e).venom===i.id);
    body+=active?add(badge(time(left(flag(active).stamp))),btn("Проверить попадание ядом",async()=>{
     const actors=[a,...Array.from(game.user.targets??[]).map(t=>t.actor).filter(b=>b&&b!==a&&b.isOwner)];
     const f=await ask(i.name,opts("who",actors.map((b,j)=>[j,b.name]))+tick("half","Опционально · половина урона при успехе"));
     if(!f)return;
     const victim=actors[f.who],res=await checkSkill(victim,"resistTortureOrDrugs",17,0,null,i.name);
     if(res.success&&!f.half)return;
     const damage=await new Roll("3d6").evaluate(),crit=damage.dice[0].results.filter(d=>d.result>=5).length>=2;
     const loss=(res.success?Math.ceil(damage.total/2):damage.total)+(crit?5:0);
     await chat(victim,"Потеря ПЗ без брони · "+loss+(crit?" · травма, бонус учтён":""),[damage]);
     if(await dialog().confirm({window:{title:victim.name},content:"<p>Списать "+loss+" ПЗ?</p>",rejectClose:false}))await victim.update({"system.derivedStats.hp.value":victim.system.derivedStats.hp.value-loss});
    })):btn("Применить к лёгкому оружию",async()=>{
     const list=a.itemTypes.weapon.filter(x=>x.system.weaponType==="lightMelee"||x.system.weaponType==="lMelee"||!x.system.isRanged&&x.system.damage==="1d6");
     if(!list.length||!s.amount)return warn("Нужны доза и лёгкое оружие ближнего боя.");
     const f=await ask(i.name,opts("weapon",list.map(x=>[x.id,x.name]))+"<p>Одна минута. Проверка яда заменяет стандартный урон.</p>");
     if(!f)return;
     const e=await make(a,i.name,{}, {venom:i.id,note:a.items.get(f.weapon).name},20,i.img);
     try{await i.update({"system.amount":s.amount-1})}catch(err){await e.delete();throw err}
    });
   }
   if(r.seconds){
    const effect=a.effects.find(x=>flag(x).dose===n);
    body+=row(metric("Дозы",s.amount),metric("Действие",time(effect?left(flag(effect).stamp):r.seconds)),metric("СЛ",r.dv||"—"));
    body+=add(effect?btn("Завершить и проверить",()=>finish(effect)):btn("Применить дозу",()=>dose(i),"go"),a.effects.some(e=>flag(e).addiction===n)?badge("Зависимость"):"");
   }
   if(i.type==="cyberdeck")body+=add(btn("Кибердека",()=>openDeck(a),"go"));
   if(i.type==="cyberware"){
    const loss=s.humanityLoss,location=({hospital:"Больница",mall:"ТЦ",clinic:"Клиника"})[s.installLocation]??s.installLocation;
    const active=a.itemTypes.cyberware.filter(x=>installed(x)&&original(x)===n);
    body+=row(metric("Монтаж",location),metric("Слоты",s.size),metric("ПЧ",loss.static+" / "+loss.roll),metric("Лимит ЧЕЛ",a._calcMaxHumanity?.()??"—"));
    if(r.borg)body+=badge("Борг · "+r.borg+" × 4 ЧЕЛ до сжатия");
    if(r.pair)body+=badge(active.length<2?"Требуется парная установка":"Установлено · "+active.length);
    if(r.neuro)body+=badge("Нужен нейропорт");
    if(!installed(i)&&a.installCyberware)body+=add(btn("Установить через рипера",()=>a.installCyberware(i.id)));
    else if(installed(i))body+=add(badge(blocked(i)?"Заблокирован":"Установлен"));
   }
   if(i.type==="cyberware"&&Object.hasOwn(implants,n))body+=add(btn("Включить",()=>activate(i),"go"));
   if(charges[n]){
    const [sec,action]=charges[n],remaining=left(flag(i).charge);
    body+=detail("Ограничение частоты",remaining?badge(time(remaining)):btn(action+" · "+time(sec),async()=>{
     if(i.type==="cyberware"&&(!installed(i)||blocked(i)))return warn("Проверьте установку.");
     const f=await ask(i.name,"<p>Подтвердите условия по карточке. Будет запущен счётчик использования.</p>"+(n==="Synaptic Accelerator"?num("bonus","База проверки",0,-30,60):""));
     if(!f)return;
     await updateFeatureFlag(i, ID, "charge",timer(sec));
     if(n==="Synaptic Accelerator"){const roll=await new Roll("1d10red").evaluate();await chat(a,esc(i.name)+" · "+(roll.total+Number(f.bonus)),[roll])}
    }));
   }
   if(r.hp||i.type==="vehicle"){
    const u=machine(i);
    body+=row(metric(r.hp?"ПЗ":"SDP",u.hp+" / "+u.max),metric("SP",u.sp+" / "+u.spMax),metric("СКО",u.move),metric(r.hp?"Бой":"Мото",r.cn??r.moto??"—"));
    body+=add(r.cn?btn("Атака",()=>drone(i),"go"):"",btn("Получить урон",()=>damage(i)),btn("Обслуживание",()=>setMeter(i)),...u.links.map(x=>badge(x.name)));
    if(u.seats)body+=badge("Мест · "+u.seats);
    if(u.boost)body+=badge("Изменение скорости · "+u.boost+" СКО · "+(u.boost*8)+" км/ч");
   }
   const checks=(r.checks??[]).map(([dv,k])=>btn((getSkill(a,k)?.name??k)+" · "+dv,()=>check(a,k,dv,i.name)));
   if(r.craft)checks.push(btn("Изготовление · "+r.craft,()=>check(a,"craft",r.craft,i.name)));
   if(checks.length)body+=detail("Проверки по книге",add(...checks));
   const report=coverage(n);
   if(report){
    const [mode,automated,manual]=report;
    body+=detail("Аудит · "+mode,"<p>"+esc(automated)+"</p><p><strong>Проверить за столом</strong> · "+esc(manual)+"</p>");
   }
   body+=detail(r.page?"Правила и ограничения · стр. "+r.page:"Описание",'<div class="cv3-text"></div>');
  }
  const pos=root.querySelector("nav")?.scrollTop??0,old=root.querySelector("article"),y=old?.dataset.key===cur?old.scrollTop:0;
  root.innerHTML='<header><b>CORGO / 77</b>'+badge(items.length+" из "+list.length)+'<input type="search" placeholder="Название или страница" aria-label="Поиск" value="'+esc(filter)+'">'+opts("pack",[["","Все разделы"],...[...new Set(list.map(x=>rule(x).pack??"host"))].map(k=>[k,title[k]])])+'</header><div class="cv3-body"><nav>'+items.map(x=>btn(x.name,()=>{cur=x.id},x===i?"picked":"")).join("")+'</nav><article data-key="'+esc(cur)+'">'+(i?section+body:'<p>Нет подходящих предметов. Перетащите карточку из коллекции Корго на лист.</p>')+'</article></div>';
  if(i){
   const dom=new DOMParser().parseFromString(i.system.description.value,"text/html");
   dom.querySelectorAll("details,style,script").forEach(s=>s.remove());
   root.querySelector(".cv3-text").textContent=Array.from(dom.body.children).map(x=>x.textContent.trim()).filter(Boolean).join("\n\n").split("Заметки для Foundry")[0]||dom.body.textContent;
  }
  const nav=root.querySelector("nav");nav.scrollTop=pos;root.querySelector("article").scrollTop=y;
  const picked=nav.querySelector(".picked");
  if(picked){const box=picked.getBoundingClientRect(),parent=nav.getBoundingClientRect();if(box.top<parent.top||box.bottom>parent.bottom)nav.scrollTop+=box.top-parent.top-12}
  const input=root.querySelector("input[type=search]"),sel=root.querySelector("select");
  sel.value=category;sel.onchange=()=>{category=sel.value;draw()};
  input.oninput=()=>{filter=input.value;draw();root.querySelector("input").focus()};
  root.onclick=guard(async ev=>{
   const b=ev.target.closest("[data-do]");if(!b||working)return;
   ev.preventDefault();ev.stopPropagation();working=true;b.disabled=true;
   try{await buttons[b.dataset.do]()}finally{working=false;draw()}
  });
 };
 try{
  return await dialog().wait({window:{title:"2077 · "+a.name+" / Коллекция Корго",resizable:true},position:{width:840},content:'<div class="cv3"></div>',buttons:[{action:"close",label:"Закрыть"}],rejectClose:false,render:(_,dlg)=>{
   root=dlg.element.querySelector(".cv3");
   tracked.set(a.uuid,{dlg,go:x=>{if(x){category=filter="";cur=x.id??x;draw()}}});draw();
   if(!hooks.length)for(const h of ["updateItem","createItem","deleteItem","updateActor","updateCombat","createActiveEffect","deleteActiveEffect","updateWorldTime"])hooks.push([h,Hooks.on(h,x=>{if(!working&&(x===a||x?.parent===a||x?.documentName==="Combat"||typeof x==="number"))draw()})]);
  }});
 }finally{tracked.delete(a.uuid);for(const [h,k] of hooks)Hooks.off(h,k)}
}
export function bindSheets(){
 Hooks.on("renderApplicationV2",app=>{
  const i=app.document;
  if(i?.documentName!=="Item"||!original(i)||!i.actor?.isOwner||i.actor.compendium)return;
  const el=app.element?.querySelector(".window-header");
  if(!el||el.querySelector(".cv3-open"))return;
  const btn=document.createElement("button");btn.type="button";btn.textContent="Корго";btn.className="nc77-launch cv3-open";btn.onclick=guard(()=>openEquipment(i.actor,i));el.append(btn);
 });
}
