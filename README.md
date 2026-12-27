# Cyberpunk RED — CORE + DLC (Foundry VTT v14)

![Logo](src/images/Repo-Header.webp)

Объединённая игровая система **Cyberpunk RED Core + Official DLC** (Black Chrome, бесплатные DLC, Elflines Online), портированная под **Foundry VTT v14**.

A unified **Cyberpunk RED Core + Official DLC** game system ported for **Foundry VTT v14** (verified on Foundry VTT **14.361**).

> **Disclaimer:** This game system is unofficial content provided under the [Homebrew Content Policy](https://rtalsoriangames.com/homebrew-content-policy/) of R. Talsorian Games and is not approved or endorsed by RTG. This content references materials that are the property of R. Talsorian Games and its licensees.
>
> **Upstream Attribution:** Based on the open-source projects [fvtt-cyberpunk-red-core](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core) and [fvtt-cyberpunk-red-dlc](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-dlc) by **The Project RED Team**, licensed under **GPL v3** (see [LICENCE.md](LICENCE.md) and [CREDITS.md](CREDITS.md)).

---

## Найт-Сити 2077

Начиная с версии 0.109.0 телефон «Агент» с городской сетью, карта Найт-Сити, «Кузница НПС», редактор боевых карт VOLT и «Скрипты и импланты» входят в систему. Для перехода на встроенные версии отключите соответствующие модули в управлении модулями мира и перезагрузите мир. Сохраните локальные копии книг отдельно. Удалять модули или пересоздавать мир не требуется.

Кнопка «2077» доступна на листе своего персонажа. В компендиумах откройте «Найт-Сити 2077» и выберите «00 • Начать здесь». Для дополнительных эффектов оружия и модификаций включите «Корго 77 · Расширенная автоматизация предметов» в настройках системы. По умолчанию этот режим выключен.

[Авторы и совместимость](src/night-city/README.md)

## Установка в Foundry VTT v14 / Installation

1. Откройте **Foundry VTT v14** → **Game Systems** → **Install System**.
2. В поле **Manifest URL** вставьте ссылку:
   ```text
   https://github.com/Shmiglepuff/fvtt-cyberpunk-red-v14/releases/latest/download/system.json
   ```
3. Нажмите **Install**.

> **Важно:** Отдельный модуль `cyberpunk-red-dlc` устанавливать **не нужно** — все его компендиумы, ассеты и переводы уже встроены в эту систему (в манифесте объявлен `conflicts` с `cyberpunk-red-dlc`, чтобы избежать дубликатов).

---

## Что включено / What's Included

- **Foundry VTT v14 Compatibility (`minimum: 14`, `verified: 14.361`, `maximum: 14`):**
  - Полный перевод Active Effects (`CPRActiveEffectSheet`, `CPRMod`, Handlebars-хелперы, шаблоны, миграции) на формат Foundry v14 `system.changes` и строковые типы `type` (`add`, `subtract`, `multiply`, `downgrade`, `upgrade`, `override`, `custom`).
  - Обновлён `CPRActor#applyActiveEffects(phase)` с передачей `phase` в базовый метод Foundry v14.
  - Заменены удалённые/устаревшие глобалы и ключи локализации Foundry v14 (`FormDataExtended`, `DragDrop`, `ImagePopout`, `saveDataToFile`, `CONST.ACTIVE_EFFECT_MODES`, `EFFECT.FIELDS.changes.element.*.label`).
  - Исправлен разбор дистанций линейки (DV Ruler) для неанглийских локалей (например, русской с запятой в качестве десятичного разделителя).
  - Обновлён спавн токенов Black ICE под схему Foundry v14 (`texture.src` и `system`).
- **Все 54 компендиума в одном пакете (5 папок):**
  - **Cyberpunk RED: Core** (18 компендиумов)
  - **Cyberpunk RED: Black Chrome** (8 компендиумов)
  - **Cyberpunk RED: DLC** (13 компендиумов: оружие, киберимпланты, броня, снаряжение, таблицы, сцены, погодные эффекты, макросы)
  - **Cyberpunk RED: Elflines Online** (6 компендиумов)
  - **Cyberpunk RED: Other** (4 компендиума: макросы, сцены, журнал изменений, титры) + внутренние таблицы DV и криттравм (5 компендиумов)
- **Локализации:** 13 языков интерфейса + полная поддержка **Babele** (включая все 52 файла русского перевода для Core + Black Chrome + DLC + Elflines Online).

---

## Локальная сборка и релизы / Development & Release

```bash
npm ci
npm run test:unit
npm run build
npm run package:release
```

- Собранная система находится в `dist/` (можно скопировать в `<FoundryData>/Data/systems/cyberpunk-red-core`).
- Готовые артефакты для GitHub Release собираются в `release/cyberpunk-red-core.zip` и `release/system.json`.
- При пуше тега `v*` (например, `v0.94.0`) GitHub Actions workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) автоматически прогоняет юнит-тесты, собирает систему и публикует GitHub Release.
