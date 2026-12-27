import {data} from "./corgo-data.mjs";
const id="cpr-night-city-2077";
const refs=new Map(Object.entries(data).map(([k,v])=>["Compendium."+id+"."+v.pack+".Item."+v.id,k]));
export function original(i){
 const n=i?.flags?.[id]?.original;
 if(Object.hasOwn(data,n))return n;
 const ref=i?._stats?.compendiumSource??i?.flags?.core?.sourceId;
 if(refs.has(ref))return refs.get(ref);
 if(ref?.startsWith("Compendium.cyberpunk-red-core.corgo_items.")){
  const key=i.flags?.babele?.originalName;
  if(Object.hasOwn(data,key))return key;
 }
 if(["Corgo's 77 Collection V3","Коллекция Корго 2077 • Том 3"].includes(i?.system?.source?.book)){
  const key=i.flags?.babele?.originalName??i.name;
  if(Object.hasOwn(data,key))return key;
 }
 return "";
}
export const rule=i=>data[original(i)]??{};
export function children(i){
 const list=i?.system?.installedItems?.list??[];
 return list.map(x=>typeof x==="string"?i.actor?.items?.get(x):x).filter(Boolean);
}
export const mods=i=>children(i).filter(x=>x.type==="itemUpgrade").map(original).filter(Boolean);
export function humanityShift(list){
 const current=list.filter(i=>i.system.isInstalledInActor),compress=current.some(i=>original(i)==="Chrome Compressor");
 let delta=0;
 for(const i of current){
  const base=i.system.type==="borgware"?4:i.system.humanityLoss?.static>0?2:0;
  const borg=rule(i).borg||(base===4||mods(i).some(n=>["Firewall Port","Painducer","Endo-Lace Bracing","Militech 'Baldur' OS","Militech 'Falcon' OS","Militech 'Apogee' OS"].includes(n))?1:0);
  const penalty=borg?4*borg:base;
  delta+=base-(compress&&original(i)!=="Chrome Compressor"?penalty/2:penalty);
 }
 return delta;
}
export function armorPenalty(i,stat){
 const key=original(i),ad=children(i),has=k=>ad.some(x=>original(x)===k);
 let p=Number(i.system.penalty)||0;
 if(stat==="ref"&&/Gibson Battlegear Max-|Heavy Flak Armor|Hybrid Flak Armor/.test(key))p--;
 if(stat==="move"&&key.startsWith("Hybrid Armorjack"))p--;
 const plates=Math.min(2,ad.filter(x=>original(x)==="Superheavy Plates").length);
 p+=plates+(plates===2&&stat!=="ref"?1:0);
 if(has("Ultralight Rebuild"))p--;
 if(ad.some(x=>original(x)==="Combat Weave"&&x.flags?.[id]?.stat===stat))p-=2;
 return Math.max(p,0);
}
export function conflict(host,incoming){
 const h=original(host),all=children(host),s=host.system;
 for(const i of incoming){
  if(!i||all.some(x=>x===i||x.id&&x.id===i.id))continue;
  const n=original(i),r=rule(i),other=all.map(original),same=all.filter(x=>rule(x).kind===r.kind);
  if(i.type==="cyberware"&&n&&host.actor){
   const current=host.actor.itemTypes.cyberware.filter(x=>x.id!==i.id&&x.system.isInstalledInActor);
   const names=[...current,...all].map(original);
   if(r.single&&names.includes(n))return "Этот имплант уже установлен.";
   if(n.startsWith("Combat Software")&&names.some(x=>x.startsWith("Combat Software")))return "Сначала извлеките прежний боевой чип.";
   if(n==="Cyber-Mask"&&names.includes("Advanced Cyber-Jaw")||n==="Advanced Cyber-Jaw"&&names.includes("Cyber-Mask"))return "Несовместимые лицевые импланты.";
   if(n==="Quantum Tuner"&&!names.includes("Newton Module"))return "Необходим модуль Ньютона.";
   if(n==="Clutch Padding"&&current.filter(x=>original(x)===n).length>=3)return "Уже три установки.";
   if(n==="ProxiShield"&&current.filter(x=>original(x)===n).length>=2)return "Уже две установки.";
  }
  if(!n||i.type!=="itemUpgrade"){all.push(i);continue}
  if(r.kind==="os"&&["Berserk","Sandevistan"].includes(r.fits)&&h!==r.fits&&!new RegExp(r.fits==="Berserk"?"берсерк|berserk":"sandevistan|сандевистан","i").test(host.name))return "Эта ОС предназначена для "+r.fits+".";
  if(host.type==="weapon"){
   const f=r.fits??"",w=s.weaponType??"",fire=s.fireModes??{};
   if(n==="Folding Structure"&&(rule(host).fold||!s.isRanged||/shotgun|rocket|grenade/.test(w)||s.concealable?.concealable))return "Не подходит для складывания.";
   if(n==="Collapsible Frame"&&(w!=="bow"||/crossbow/i.test(rule(host).className??"")||s.concealable?.concealable))return "Только для нескрываемых луков.";
   if(n==="Flexible Grip"&&(s.isRanged||s.concealable?.concealable))return "Только для нескрываемого холодного оружия.";
   if(n==="Cocking Lever"&&!/crossbow|арбалет/i.test([rule(host).className,host.name,w].join(" ")))return "Требуется арбалет.";
   if(n==="Airburst Link"&&!/grenade|rocket/i.test(w))return "Требуется гранатомёт или ракетная установка.";
   if(n==="Mag Coupler"&&!/assaultRifle|sniperRifle|shotgun/i.test(w))return "Нужна винтовка или дробовик.";
   if(n==="Autoloader"&&!/pistol|smg/i.test(w))return "Нужен пистолет или ПП.";
   if(n==="Chainsaw Grip"&&!/assaultRifle|heavySMG|shotgun|machineGun|hSMG/i.test(w))return "Неподходящий тип оружия для рукояти.";
   const incompatible=(a,b)=>a.test(n)&&other.some(x=>b.test(x))||b.test(n)&&other.some(x=>a.test(x));
   if(incompatible(/^Chainsaw Grip/,/Cheek Rest|Scope|Stock/)||incompatible(/^Mag Coupler/,/Belt Box|Backpack Magazine/)||incompatible(/^Autoloader/,/Belt Box|Drum Mag/))return "Эти обвесы несовместимы.";
   if(/^(Chainsaw Grip|Cocking Lever|Folding Structure|Flexible Grip|Collapsible Frame|Autoloader|Mag Coupler|Airburst Link|Zenith|Gaki Sniping Scope)$/.test(n)&&other.includes(n))return "Такой обвес уже установлен.";
   if(/^All (?:Non-Explosive |Two-Handed |ROF 1 )?Ranged Weapons/i.test(f)&&!s.isRanged||/^All (?:Bladed )?Melee Weapons/i.test(f)&&s.isRanged)return "Требуется другой класс оружия.";
   if(/except (?:Pistols and )?Bows/i.test(f)&&w==="bow"&&!/crossbow/i.test(rule(host).className??""))return "Не подходит для лука.";
   if(/except Pistols/i.test(f)&&/pistol/i.test(w))return "Не подходит для пистолета.";
   if(/^All Two-Handed/.test(f)&&s.handsReq!==2)return "Требуется двуручное оружие.";
   if(/^All Shotguns/.test(f)&&w!=="shotgun")return "Требуется дробовик.";
   if(/All Non-Explosive/.test(f)&&/grenade|rocket/i.test(w))return "Требуется невзрывное оружие.";
   if(/capable of Autofire/i.test(f)&&!fire.autoFire&&!(fire.suppressiveFire&&/Suppressive Fire/.test(f))&&!(rule(host).shot>1&&/already expend/.test(f)))return "Режим огня не поддерживается.";
   if(/without a Smartgun Link or Smart Rebuild/.test(f)&&s.weaponTechType==="smart")return "Несовместимо со Smart Rebuild.";
   if(/^Power Rebuild Attachments/.test(f)&&s.weaponTechType!=="power")return "Требуется Power Rebuild.";
   if(/^Tech Rebuild Attachments/.test(f)&&s.weaponTechType!=="tech")return "Требуется Tech Rebuild.";
   if(/^Burst Mod/.test(n)&&other.some(x=>x.startsWith("Burst Mod")))return "Уже есть механизм очередей.";
   if(r.kind==="mod"&&(rule(host).fixedMod?1:0)+same.length>=(other.includes("Mod Nexus")?2:1))return "Лимит модификаций с учётом заводских.";
   if(n==="Weapon Tuning"&&(!s.isRanged||other.includes(n)))return "Настройка доступна один раз для стрелкового оружия.";
  }
  if(r.kind==="mod"&&(s.isInstalled||s.isInstalledInActor))return "Перед модификацией извлеките оружие из носителя.";
  if(r.kind==="mod"&&same.length&&!other.includes("Mod Nexus"))return "На оружие допускается только одна модификация.";
  if(r.kind==="mod"&&other.includes(n))return "Запрещено повторять модификацию.";
  if(r.kind==="mod"&&same.length>=2)return "Оба места модификаций заняты.";
  if(["armor","car","os","mag"].includes(r.kind)&&same.length)return "Место занято — "+same[0].name;
  if(n==="Superheavy Plates"&&(!s.penalty||other.filter(k=>k===n).length>=2))return "Нужна броня с исходным штрафом, максимум две пластины.";
  if(n==="Carbon Plated"&&other.some(k=>["Reactive Armor Panels","Superheavy Plates"].includes(k))||other.includes("Carbon Plated")&&["Reactive Armor Panels","Superheavy Plates"].includes(n))return "Несовместимо с Carbon Plated.";
  if(["plate","armor"].includes(r.kind)){
   if(/Shield/.test(r.fits??"")!==!!s.isShield&&r.fits&&!/Shield.*Armor|Armor.*Shield/.test(r.fits))return "Неверный тип защиты.";
   if(s.isInstalledInActor||h==="Nano-Plating (Armor)")return "Модификация несовместима с кибербронёй.";
   const sp=Math.max(s.headLocation?.sp||0,s.bodyLocation?.sp||0);
   const v=r.fits?.match(/SP (\d+)(\+| or lower)/);
   if(v&&(v[2]==="+"?sp<+v[1]:sp>+v[1]))return "Не подходит класс защиты SP.";
  }
  if(r.kind==="mag"){
   if(rule(host).lockedMag||h==="Budget Arms Carnage"&&!n.startsWith("Extended"))return "Это оружие не поддерживает такой магазин.";
   const type=String(s.weaponType??"").toLowerCase();
   if(r.fits&&!type.includes(r.fits.toLowerCase().replaceAll(" ",""))&&!rule(host).className?.toLowerCase().includes(r.fits.toLowerCase())&&!(r.fits==="Pistol"&&type.includes("pistol")))return "Магазин другого класса.";
  }
  if(n==="Rapid Fire"&&/grenade|rocket/i.test(s.weaponType))return "Только для невзрывного оружия.";
  if(n==="Headhopper"&&s.weaponTechType!=="smart")return "Требуется Smart Rebuild.";
  if(n==="Shotgun Rechamber"&&s.weaponType!=="shotgun")return "Требуется дробовик.";
  if(/^Monoblade Rebuild/.test(n)&&s.isRanged)return "Только для клинка.";
  if(r.kind==="part"&&other.includes(n)&&/^(Burst Mod|Monoblade|Flared Magwell|Efficient Autosear|Shotgun Rechamber|Headtoll)/.test(n))return "Повторная установка недоступна.";
  if(r.kind==="plate"&&n==="Reactive Armor Panels"&&other.includes(n))return "Допустима одна реактивная панель.";
  if(r.kind==="os"&&host.actor?.items?.some(x=>x!==host&&children(x).some(y=>y!==i&&rule(y).kind==="os")))return "Уже установлена другая операционная система.";
  all.push(i);
 }
 return "";
}
export function choices(n,parts=[]){
 const options={};
 const add=(key,text)=>{options[key]=text};
 if(data[n]?.grip)add("both","Две руки · передняя рукоять");
 if(n==="Errata")add("leap","Прыжок после перемещения на 6 м · удар 4d6");
 if(n==="Nomad Laser-Bow")add("laser","Две руки и включённый лазерный прицел");
 if(n==="Techtronika Metel")add("explosive","Взрывной боеприпас");
 if(n==="Everest Ventureware WIP Crossbow")add("cross","Второй болт · дополнительно −1 SP");
 if(parts.includes("Chainsaw Grip"))add("grip12","До 12 м · автоогонь или дробь");
 if(parts.includes("Airburst Link"))add("airburst","Воздушный подрыв · −4, травма головы");
 if(parts.includes("Gaki Sniping Scope")){
  add("gaki101","Прицельно или с подготовкой · свыше 101 м");
  add("gaki201","Прицельно или с подготовкой · свыше 201 м");
 }
 if(parts.includes("Sawn Off"))add("far50","Дистанция больше 50 м");
 if(n==="Militech M16 Adonis"){add("burst6","Очередь 6 · взрыв");add("burst9","Очередь 9 · взрыв, +1d6")}
 if(n==="Tsunami Arms Tamamo")add("tamamo","Дополнительный патрон против провала");
 if(n==="Mox")add("borg","Дрон, FBC или цель с борг-имплантом");
 if(n==="Headhunter")add("hunter","Бросок в голову");
 if(n==="Stinger")add("poison","В прошлом раунде цель получила урон ядом");
 if(n==="Pizdets"||/^Wild Dog/.test(n))add("repeat","Автоогонь в прошлом раунде");
 if(/^Wild Dog/.test(n)){add("six","Серия автоогня ×6");add("seven","Серия автоогня ×7")}
 if(/Higurashi/.test(n))add("speedware","Активна скоростная система и инициатива +4 или выше");
 if(/Doom Doom/.test(n))add("far","Цель дальше 6 м");
 if(/Cheetah|Sovereign/.test(n))add("close","Цель в пределах 6 м");
 if(/Dying Night/.test(n))add("run","Пройдено минимум 8 м пешком");
 if(/Kokuko/.test(n))add("both","Две руки");
 if(/Nehan|^Claw/.test(n))add("thrown","Бросок оружия");
 if(/Gold Plated Bat/.test(n))add("rage","Ярость по условиям оружия");
 if(/Jinchu-Maru|Baby Boomer/.test(n))add("again","Повтор по той же цели в этом раунде");
 if(/BFC-9000|^Pride |^Prejudice/.test(n))add("first",n==="BFC-9000"?"Первая атака в раунде":"Первый бросок урона в бою");
 if(/Bloody Maria/.test(n))add("limb","В прошлом раунде отсечена конечность");
 if(/Amnesty/.test(n))add("draw","Первый раунд после извлечения");
 if(/Rosco|Moron Labe/.test(n))add("leg","Прицельно по ноге");
 if(/Moron Labe/.test(n))add("item","Прицельно по предмету");
 if(/Ashura|^Yasha|Amnesty|Moron Labe/.test(n))add("head","Прицельно в голову");
 if(/Satori /.test(n))add("strike","Успешный особый удар");
 if(/Apparition/.test(n))add("overclock","Разгон активен");
 if(/Cut-O-Matic|Kendachi M-55/.test(n))add("powered","Механизм активирован");
 if(/Basilisk-Stinger|T45 Aero-Killer/.test(n))add("target","Допустимая цель и улучшенный умный боеприпас");
 if(/SAR-55/.test(n))add("repeat","Автоогонь в прошлом раунде");
 if(data[n]?.burst||/M262s Trojan|^Pit Bull/.test(n)||parts.some(k=>/^Burst Mod Internals \((Selective|Bimodal)/.test(k)))add("burst","Очередь по правилу Burst Fire");
 if(parts.includes("Headhopper"))add("smart","Улучшенный умный боеприпас");
 if(/Kang Tao J-60/.test(n)||parts.includes("Heavy Barrel"))add("heavy","Тяжёлый ствол · −2, расход ×2");
 if(/Rostović DB-2 Testera|^Dezerter|Draw-N-Quart|Malorian Arms 3577/.test(n))add("extra","Потратить ещё один патрон");
 return options;
}
// Pure projection. A damage card after discharge uses the pre-shot magazine snapshot.
export function project(n,ctx={}){
 const r=data[n]??{},p=ctx.parts??[],c=ctx.options??{},v=ctx.mode,aim=v==="aimed",charge=v==="charged"||!!ctx.charged;
 const af=v==="autofire",sup=v==="suppressive",auto=af||sup,ammo=ctx.ammo??999,body=ctx.body??0;
 let cost=af?(r.af??10):sup?(r.suppress??10):charge&&r.chargeCost||aim&&r.aimCost||r.shot||1;
 let dice=0,drop=r.dl??0,crit=r.crit??0,bonus=r.cb??0,ab=r.ab??0,ap=r.ap,reroll=r.rr,mod=af?r.afMod??0:0,ignore=0;
 let autoDie=r.autoDie,cap=0,min=r.minAF??1;
 let forbidAim=false,half=false,one=false,noCrit=r.noCrit,noSP=r.noSP,noFumble=r.noFumble||ctx.noFumble;
 if(n==="Errata"&&c.leap)dice+=2;
 if(c.both&&(r.grip==="quality"||r.grip==="precise"&&(aim||af)))mod++;
 if(n==="Nomad Laser-Bow"&&c.laser||n==="Techtronika Metel"&&c.explosive)mod++;
 if(n==="Everest Ventureware WIP Crossbow"&&c.cross&&!auto){cost++;ab++}
 if(ctx.cocked&&p.includes("Cocking Lever")){dice++;ab++}
 if(p.includes("Airburst Link")&&c.airburst)mod-=4;
 if(p.includes("Chainsaw Grip")){
  forbidAim=true;
  if(c.grip12&&(af||ctx.shell))mod++;
 }
 if(p.includes("Gaki Sniping Scope"))mod+=c.gaki201?2:c.gaki101?1:0;
 if(ctx.zenith&&!auto&&!aim)mod++;
 if(ctx.folded&&p.includes("Folding Structure"))mod-=2;
 if(ctx.justOpened&&p.includes("Collapsible Frame"))forbidAim=true;
 if(!auto&&n==="Militech M16 Adonis"){
  cost=c.burst9?9:c.burst6?6:3;
  if(cost>=6){mod-=2;forbidAim=true}
  if(cost===9)dice++;
 }
 if(!auto&&c.tamamo&&n==="Tsunami Arms Tamamo"){cost++;noFumble=true}
 if(!auto&&n.startsWith("Militech EX-75")){ab+=4;half=true}
 if(r.explosive){mod-=2;forbidAim=true}
 if(p.includes("Sawn Off"))mod-=c.far50?4:2;
 const tuning=ctx.tuning??"";
 const flat=(tuning[0]==="A"?-3:0)+(tuning[2]==="A"?3:0);
 if(tuning[0]==="B")mod--;
 if(tuning[1]==="B")mod++;
 if(tuning[2]==="B")ab++;
 mod+=(r.attack||0)+(sup?r.suppMod??0:0);
 if(c.borg&&n==="Mox")bonus+=5;
 if(aim&&c.hunter&&n==="Headhunter"||n==="Stinger"&&c.poison)one=true;
 if(c.speedware&&n.startsWith("Higurashi"))reroll=true;
 if(af&&c.repeat&&n==="Pizdets")cap=4;
 if(af&&n.startsWith("Wild Dog")){cap=c.seven?7:c.six?6:c.repeat?5:4;cost=15+5*(cap-4)}
 if(af&&r.lowAuto&&ammo<cost)cap=/Problem Solver/.test(n)?4:/Trenton/.test(n)?2:3;
 const singleAF=!!r.afCrit||n.startsWith("Wild Dog")&&cap>=6||n==="Pizdets"&&cap===4;
 if(af&&p.includes("Efficient Autosear"))cost=6;
 if(af&&p.includes("Superior Autosear"))cost=cost>20?Math.ceil(cost/2):10;
 if(af&&/SAR-55/.test(n)&&c.repeat){cost=15;cap=5}
 if(af&&/Kokuko/.test(n)&&c.both)autoDie="3d6dl1";
 if(af&&c.heavy){cost*=2;mod-=2;autoDie="1d6+1d10"}
 if(!auto){
  if(aim){
   dice+=(r.aim??0)+(charge?r.chargeAim??0:0);
   if(!r.aim&&p.includes("Headtoll"))dice++;
   if(c.smart&&p.includes("Headhopper"))dice++;
   if(c.head&&r.headCrit||r.aimCrit)crit=r.aimCrit??r.headCrit;
   if(c.head&&c.draw&&/^Amnesty/.test(n)||c.leg&&/^Rosco/.test(n))crit=5;
   if((c.item||c.leg)&&n==="Moron Labe")dice++;
   if(c.overclock&&n==="Apparition")dice++;
  }
  if(charge){dice+=r.charge??0;drop=r.chargeDl??drop;ab+=r.chargeSP??0}
  if(c.far&&/^Doom Doom/.test(n)){mod-=4;dice-=2}
  if(c.thrown&&/^Nehan/.test(n))crit=4;
  if(c.thrown&&/^Claw/.test(n)&&body>=8)dice++;
  if(c.rage&&n==="Gold Plated Bat"){crit=4;bonus+=5}
  if(c.again&&/^Jinchu/.test(n))dice++;
  if(c.strike&&/^Satori/.test(n)){crit=4;dice+=2}
  if(c.powered&&/Kendachi M-55/.test(n)){ignore=15;ab++}
  if(c.powered&&/Cut-O-Matic/.test(n)){ab+=2;if(!n.includes("X-MOD2"))dice++}
  if(c.extra){cost++;if(/3577/.test(n))ab++;else dice+=/Draw-N/.test(n)?1:2}
  if(r.bodyCrit&&body>=r.bodyCrit)bonus+=5;
  if(p.includes("Shotgun Rechamber")&&!ctx.shell)dice+=Number.parseInt(ctx.formula,10)<5?1:0;
  if(c.burst||p.includes("Burst Mod Internals (Fixed)")){cost+=2;if(ammo>=cost)ap=true;else cost=ammo}
 }

 if(ammo>0&&ammo<cost&&(af&&(r.shortAuto||r.lowAuto)||!auto&&(r.short!=null||charge&&r.shortCharge))){
  if(!auto)dice-=r.short??0;
  cost=ammo;
 }
 if(c.first||c.limb||c.again&&n==="Baby Boomer"||ctx.camo&&/^Jinchu/.test(n)||ctx.sandy&&n==="Scalpel"||c.close&&n==="Cheetah")crit=5;
 if(ctx.mortal&&n==="Riskit")crit=4;
 if(c.target||ctx.wounded&&n==="Gwynbleidd"||c.close&&n==="Sovereign")reroll=true;
 if(c.run&&/^Dying Night/.test(n)){dice++;drop++;autoDie="3d6dl1"}

 if(p.includes("Bleedout"))bonus+=5;
 if(p.includes("Advanced Smartlink"))noFumble=true;
 if(aim&&c.head&&n==="Moron Labe")dice--;
 for(const [k,x] of [["Basic",7],["Tuned",11],["Perfected",13]])if(p.includes("Monoblade Rebuild ("+k+")"))ignore=Math.max(ignore,x);
 let formula=ctx.formula;
 if(ctx.shell||r.shellOnly){formula=(r.shell??3)+"d6";drop=0;if(p.includes("Shotgun Rechamber")&&Number.parseInt(formula,10)<5)dice++}
 if(formula&&/^(\d+)d6([+-]\d+)*$/i.test(formula)){
  const count=Math.max(1,parseInt(formula,10)+dice);
  formula=formula.replace(/^\d+d6/i,count+"d6"+(reroll?"rr1":"")+(drop?"dl"+Math.min(count-1,drop):""));
 }
 if(ctx.loaded?.startsWith("Improved EMP")){
  noCrit=true;noSP=true;
  if(ctx.armored&&!c.machine)formula=formula?.replace(/^(\d+)d6/,(_,v)=>Math.max(2,Number(v)-1)+"d6");
 }
 if(ctx.loaded==="Laser Grenade"){formula="4d6";ignore=12;noSP=true}
 if(ctx.loaded==="Wall-Piercing Grenade")formula="6d6";
 if(["Sonic Grenade","Recon Grenade","Drone Lure"].includes(ctx.loaded)){formula="0d6";noCrit=true;noSP=true}
 const forbidden=!!ctx.needsBolt||ctx.folded&&!p.includes("Folding Structure")||n==="Hansen Armory HA-4 Grit"&&charge&&!af||aim&&(forbidAim||r.noAim)||r.onlyAuto&&!auto||auto&&p.some(k=>/Burst Mod Internals \((Fixed|Bimodal)/.test(k));
 return {cost,flat,formula,autoDie,crit,bonus,ab,ap,ignore,cap,min,mod,forbidden,one,singleAF,half,noCrit,noSP,noFumble};
}
export function machineDamage({hp,sp=0,raw,head=false,bonus=0,ablate=1,half=false,immune=false}){
 const left=Math.max(0,raw-(half?Math.ceil(sp/2):sp));
 const loss=left*(head?2:1)+(immune?0:bonus);
 return {hp:Math.max(0,hp-loss),sp:Math.max(0,sp-(left>0?ablate:0)),loss:Math.min(loss,hp)};
}
