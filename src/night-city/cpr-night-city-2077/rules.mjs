export const ID = "cpr-night-city-2077", SYS = "cyberpunk-red-core";
export const programs = [
 ["Ping","Пинг",6,"Поиск цели в радиусе 75 м на час"],
 ["Zap","Разряд",6,"1d6 мимо брони"],
 ["Impair Movement","Помеха движению",6,"СКО −1 на 20 раундов","impairMovement"],
 ["Sonic Shock","Звуковой шок",6,"Травма уха на 20 раундов","sonicShock"],
 ["Fortitude","Стойкость",6,"Сопротивление +3, нетраннеру −2"],
 ["Overheat","Перегрев",8,"Огонь, 4 ПЗ в конце хода","overheat"],
 ["Short Circuit","Короткое замыкание",8,"Отключить три импланта","shortCircuit"],
 ["Weapon Glitch","Сбой оружия",8,"Заблокировать до перезапуска"],
 ["Shard Ejection","Извлечение чипа",8,"Извлечь щепку","shardEject"],
 ["Request Backup","Вызов подкрепления",8,"Ложный сигнал в радиусе 40 м"],
 ["Slow","Замедление",8,"СКО −1d6 на 20 раундов","slow"],
 ["Bullet Time","Замедление времени",8,"Уклонение +2, нетраннеру −3"],
 ["Partner’s Precision","Точный выстрел",8,"Навык +2, нетраннеру −1"],
 ["Lighten Load","Снижение нагрузки",8,"Перенести до трёх штрафов за броню"],
 ["Cyberware Malfunction","Сбой импланта",10,"Отключить имплант и модули","cyberwareMalfunction"],
 ["Lure","Приманка",10,"Направить следующее перемещение","lure"],
 ["Synapse Burnout","Перегорание синапсов",10,"3d6 мимо брони","synapseBurnout"],
 ["Contagion","Заражение",10,"Сопротивление СЛ 16, урон 2d6 и 1d6"],
 ["Memory Haze","Туман памяти",10,"Маскировка нетраннера и ещё 1d6 целей"],
 ["Cortex Co-operation","Синхронизация коры",10,"Уклонение от пуль при любой РЕА"],
 ["Ghostly Shell","Призрачная оболочка",10,"Скрытность +4, нетраннеру −5"],
 ["Shock and Awe","Шок и трепет",10,"Боевые навыки +3, нетраннеру −2"],
 ["Puppet","Марионетка",12,"Контроль следующего хода","puppet"],
 ["Suicide","Самоубийство",12,"Вынужденное действие в следующий ход"],
 ["Berserk","Берсерк",12,"Три хода атакует ближайшего"],
 ["Hotbox","Детонация боезапаса",12,"1d6 срабатываний боезапаса"],
 ["System Reset","Сброс системы",12,"Потеря сознания и падение","systemReset"]
].map(([key,name,dv,tag,native],i)=>({key,name,dv,tag,native,i,support:[4,11,12,13,19,20,21].includes(i)}));
export const implants={
 "Sandevistan":[20,3600,"Инициатива +3",3],
 "Reflex Tuner":[1,3600,"Инициатива +2 до конца следующего хода",2],
 "Berserk":[20,3600,"Игнорирует штрафы ранений. Спасброски от смерти сохраняются."],
 "Optical Camo":[20,600,"Невидимость. Восприятие противника −4. Завершите при атаке или беге."],
 "Adrenaline Convertor":[2,1800,"СКО +2, максимум 8 в начале боя"],
 "RAM Upgrade":[1,30,"Ещё один отличный от предыдущего скрипт по цели"],
 "Microrotors":[2,30,"Ускорение двуручных и встроенных клинков"],
 "Scarab":[1,3600,"Броня +2 до начала следующего хода"],
 "Scar Coalescer":[1,86400,"При тяжёлом или смертельном ранении снижает урон после брони на 2. В окне урона включите снижение от эффектов."],
 "RAM Manager":[1,60,"Бонус к следующей проверке Интерфейса после провала скрипта"],
 "Kairos 6-M":[1,60,"Бонус подготовки +2 за удвоенное время"],
 "Kaleidoscopic Electric Reflection System (KERS)":[0,0,"Световая маска действует до отключения"]
};
export function tune(k,mods={}){
 let [rounds,delay,note,delta]=implants[k];
 if(k==="Reflex Tuner"&&mods.revulsor){rounds=2;delta=3;note="Инициатива +3 на два раунда"}
 if(k==="Adrenaline Convertor"&&mods.adreno){rounds=4;note="СКО +2, предел 8. Можно переместиться до начала очереди инициативы."}
 if(mods.double)rounds*=2;
 if(delay)delay=Math.max(3,Math.ceil(delay/(2**(Math.min(3,mods.newton||0)+(mods.quantum?1:0)))));
 return {rounds,delay,note,delta};
}
export function check({vm,t,q,blocked,cooldown,extra=0,used=[]}){
 if(!t)return "Выберите цель в кибердеке";
 if(!["STEALTH","DETECTED"].includes(t.status))return "Подключитесь к нейропорту";
 if(!t.isDirectConnection && t.floors?.some(f=>f.type==="passwall"&&!f.breached))return "Остались заслоны";
 if(q.i===15&&t.status!=="STEALTH")return "Приманка требует скрытого подключения";
 if(q.i===8&&t.shardSlotCovered)return "Слот щепок закрыт";
 if(t.quickhackUsedThisTurn&&(!extra||Math.max(1,used.length)>=1+extra||used.includes(q.i)))return "Лимит попыток по цели";
 if(vm.netActions<1)return "Нет сетевых действий";
 if(vm.interfaceRank<1)return "Нужен Интерфейс";
 if(blocked)return "Восстановите программу";
 if(cooldown>0)return "Перезарядка · "+cooldown+" с";
 return "";
}
export function resolve(q,dice,rank,mod,quality,deckName){
 const bonus=deckName==="Arasaka Ninja"&&[15,18,20].includes(q.i)?2:deckName==="Nu-Tek Deck’d Out"&&[1,5,16,17,25].includes(q.i)?1:0;
 const total=dice.total+rank+mod+bonus;
 return {total,success:total>q.dv,bonus,
  cost:deckName==="Wyzard Timekeeper"&&dice.first>=9?0:1,
  recovery:dice.first===1&&quality!=="excellent"&&q.i!==1?(quality==="poor"?"physical":"net"):""};
}
export function support(i,choice="handgun",boost=0){
 const attacks=["handgun","shoulderArms","archery","brawling"];
 switch(i){
  case 4:return [{resistTortureOrDrugs:3},{resistTortureOrDrugs:-2,endurance:-2}];
  case 11:return [{evasion:2},{evasion:-3}];
  case 12:return [{[attacks.includes(choice)?choice:"handgun"]:2+boost},Object.fromEntries(attacks.map(k=>[k,-1]))];
  case 13:{
   const stats=["ref","dex","move"];
   const a=Object.fromEntries(stats.map(k=>[k,Math.min(3,Math.max(0,Number(choice[k])||0))]));
   const total=Object.values(a).reduce((s,n)=>s+n,0);
   if(total<1||total>3||Object.values(a).some(n=>!Number.isInteger(n)))throw Error("Распределите от 1 до 3 целых пунктов.");
   return [a,Object.fromEntries(stats.map(k=>[k,-a[k]]))];
  }
  case 19:return [{},{ref:-3}];
  case 20:return [{stealth:4},{stealth:-5}];
  case 21:return [Object.fromEntries(["autofire","demolitions","heavyWeapons","martialArts"].map(n=>[n,3+boost])),{autofire:-2,demolitions:-2,heavyWeapons:-2,martialArts:-2}];
 }
}
export function remaining(stamp,clock){
 if(!stamp)return 0;
 const seconds=Math.max(0,clock.time-stamp.time);
 const rounds=clock.combat && clock.combat===stamp.combat?Math.max(0,clock.round-stamp.round)*3:0;
 return Math.max(0,Math.ceil(stamp.seconds-Math.max(rounds,seconds)));
}
