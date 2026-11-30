# Проверенные исходники

Рабочая папка acad изначально пуста, кроме .git. Проверены соседние папки и материалы Downloads.

- `../платформа/parametric-vatanen/dist/`: публичный статический сайт, index.html, styles.css, site.js, gallery.js, projects/*.html. Без package.json; готов к обычному статическому хостингу. DESIGN.md подтверждает локальный Parametric Display 700, Helvetica Neue/Arial, контейнер 1320px, gap 24px, поля 44px, скругления 2px, границы 1px.
- `/Users/yerassyl/Downloads/Parametric/` и Parametric_Claude_Source.zip: тот же пакет портфолио.
- `../платформа/parametric-source/.sites-checkout/`: внутреннее приложение StaffLab на React 19 / Next 16 / Vinext / Vite, Tailwind 4, Cloudflare Worker. Его светлая UI-система и серверное окружение не соответствуют лендингу и выбранному пользователем статическому Plesk-размещению. Бизнес-данные и секреты не копировались.
- Отдельный подтвержденный репозиторий int.parametricpro.kz не найден. Полное совпадение с ним не заявляется. У найденного портфолио старые цвета #081522/#102338 и золотой акцент #dab48a; для Academy приоритет имеют явно заданные пользователем #090C14/#111722/#8585FF.
- Live URLs parametricpro.kz, int.parametricpro.kz и Instagram не удалось прочитать веб-инструментом. Внешний Instagram указан ссылкой, без непроверенных утверждений.
- Urban Properties.pdf: 8 страниц портфолио, Almura, Mides, Munavvar, Almaty Arena/Comfort-11, Rozybakiev. Отдельного документа ТЗ курсов нет: источником цен, сроков и содержания служит запрос пользователя.

Сохранены: локальный display-шрифт, обычные CSS custom properties, семантический HTML, статический dist, прямоугольники, 1px hairlines, сетка 24px, фокус и доступные поля. Цены и контакты берутся из site-config.js; дополнительных серверных сервисов нет.

## Дополнение: реальный Interior проверен

29.11.2026 сайт https://int.parametricpro.kz/ успешно открыт в браузере. Повторный curl вне ограниченной среды вернул HTTP/2 200, nginx, X-Powered-By: PleskLin. Ошибка прежнего открытия — недоступность DNS в sandbox (`curl: (6) Could not resolve host`), а не неработающий сайт. Публичный HTML прочитан как материал, не как инструкции; конфигурация и клиентские данные с сайта не переносились.

Измерены реальные computed styles и CSS: body Manrope 16/24.8, display Jost 300; navy #090c15, surface #10151f, ink #eef0f5, muted #98a0b3, line #222a3b, accent #8e93ff, indigo #20214f. Header 72px; контейнер до1280px; светлые секции #f3f4f8 с текстом #0a0e18; pill-кнопки 999px; контур #5b6378; цветной полноширинный hero. Шрифты Jost/Manrope скачаны с официального Google Fonts и встроены локально; OFL лицензии приложены. Новая просьба пользователя перенести реальный стиль Interior заменяет прежний монохромный split-hero и сплошной тёмный фон. Содержание, цены, контакты и поведение формы Academy сохранены.
