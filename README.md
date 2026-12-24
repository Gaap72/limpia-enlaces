# Limpia Enlaces

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0f766e.svg)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Sin dependencias](https://img.shields.io/badge/dependencias-0-14b8a6.svg)](package.json)
[![CI](https://github.com/Gaap72/limpia-enlaces/actions/workflows/ci.yml/badge.svg)](https://github.com/Gaap72/limpia-enlaces/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-0284c7.svg)](https://gaap72.github.io/limpia-enlaces/)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-475569.svg)](LICENSE)

> [Read this README in English](#english)

Extensión de navegador (**Chrome** y **Microsoft Edge**, **Manifest V3**) que elimina parámetros de rastreo de los enlaces (`utm_*`, `fbclid`, `gclid`, `si` en YouTube/Spotify, etc.) y desenvuelve redirecciones conocidas para proteger tu privacidad y compartir direcciones limpias. Desarrollada íntegramente con código propio, **sin dependencias de npm ni CDN**.


## ¿Qué hace y por qué importa?

Muchos enlaces que copias desde redes sociales, boletines o resultados patrocinados añaden etiquetas de campaña (`?utm_source=...`) e identificadores únicos de clic o compartición (`?fbclid=...`, `?si=...`) al final de la URL. Esos parámetros permiten rastrear el origen del tráfico o correlacionar quién compartió el enlace con quién lo abre, además de producir direcciones largas y difíciles de leer.

**Limpia Enlaces** resuelve el problema desde tres frentes:

1. **Limpieza automática al navegar (Declarative Net Request):** registra reglas dinámicas nativas `transform.queryTransform.removeParams`. El navegador limpia los parámetros directamente en su pila de red sin ejecutar JavaScript en las páginas ni exponer tus URLs al código de la extensión.
2. **Menú contextual «Copiar enlace limpio»:** clic derecho sobre cualquier enlace para quitar rastreadores, desenvolver redirecciones conocidas y copiar el resultado limpio al portapapeles (usando un documento `offscreen` temporal según el patrón oficial de MV3).
3. **Popup y página de opciones:** interruptor para pausar o activar la limpieza automática, contador local de enlaces limpiados, botón para limpiar y copiar la URL de la pestaña activa, parámetros propios, lista blanca de dominios y respaldo en JSON validado.

Frente a extensiones consolidadas como **ClearURLs** (con un catálogo extenso descargado de forma remota y herencia de `webRequest`), **Limpia Enlaces** apuesta por un enfoque minimalista y nativo de **Manifest V3**: cero dependencias, cero peticiones de red (nunca descarga reglas externas), un catálogo pequeño y auditable ejecutado de forma nativa con DNR y un módulo puro compartido con la demo web.

## Demo interactiva

Prueba el motor de limpieza directamente en el navegador sin instalar nada:

**[https://gaap72.github.io/limpia-enlaces/](https://gaap72.github.io/limpia-enlaces/)**

La demo importa exactamente el mismo archivo `limpiador.js` que la extensión (sincronizado con `npm run copiar-limpiador` y comprobado en pruebas), permite pegar cualquier enlace para ver resaltado qué parámetros se eliminan y qué se conserva, soporta tema claro/oscuro e interruptor español/inglés.

![Limpiador interactivo de la demo: resalta los parámetros de rastreo quitados y muestra el enlace limpio](capturas/limpia-demo.png)

## Instalación en modo desarrollador (Chrome y Edge)

No requiere compilación ni instalación de paquetes:

1. Clona o descarga este repositorio.
2. Abre `chrome://extensions` en Google Chrome o `edge://extensions` en Microsoft Edge.
3. Activa el interruptor **Modo de desarrollador**.
4. Haz clic en **Cargar descomprimida** y selecciona la carpeta `extension/`.
5. Opcionalmente, fija el icono de **Limpia Enlaces** en la barra de herramientas.


## Permisos y justificación

La extensión sigue el principio de **mínimos privilegios posibles dentro de Manifest V3**: no solicita `history`, `webRequest`, `scripting`, `tabs` explícito ni `<all_urls>` (excluye `file://`, `ftp://`, etc.), no inyecta scripts en las páginas, no usa código remoto y mantiene la CSP estricta por defecto.

> **Nota transparente sobre `host_permissions`:** para que las reglas automáticas `declarativeNetRequest` puedan modificar parámetros al navegar, Manifest V3 exige `host_permissions` para `http://*/*` y `https://*/*`. En Chrome y Edge este permiso abarca prácticamente todos los sitios web (lo que también permite leer la URL de pestañas HTTP/HTTPS y hace que el navegador muestre el aviso estándar *«Leer y cambiar todos tus datos en todos los sitios web»* al instalar). Se optó por pedirlo al instalar —en lugar de `optional_host_permissions`— para que la limpieza automática funcione desde el primer momento sin pasos adicionales; la extensión nunca inyecta scripts ni lee el contenido de las páginas.

| Permiso | Motivo |
| --- | --- |
| `declarativeNetRequest` | Registra reglas dinámicas `queryTransform.removeParams` para limpiar parámetros en el motor de red nativo del navegador sin leer URLs desde JavaScript. |
| `host_permissions` (`http://*/*`, `https://*/*`) | Requerido por Manifest V3 para que las reglas declarativas `redirect` / `queryTransform` puedan transformar URLs HTTP/HTTPS al navegar. Se acota a `http` y `https` (no `<all_urls>`) y la extensión nunca inyecta scripts en las páginas. |
| `contextMenus` | Añade la entrada «Copiar enlace limpio» al menú contextual sobre enlaces. |
| `activeTab` | Declara explícitamente el acceso temporal a la pestaña activa al pulsar el botón del popup (conservado por claridad de intención y para facilitar una eventual migración a `optional_host_permissions`). |
| `clipboardWrite` y `offscreen` | En Manifest V3 el service worker no tiene acceso al DOM ni a `navigator.clipboard`; se crea un documento `offscreen` temporal con razón `CLIPBOARD` solo para copiar al portapapeles desde el menú contextual y se cierra inmediatamente después. |
| `storage` | Guarda las preferencias (parámetros propios, lista blanca e interruptores) y el contador numérico únicamente en `chrome.storage.local`, sin sincronización con cuentas externas. |

## Privacidad

- **Cero telemetría y cero servidores:** todo se ejecuta en tu navegador; la extensión no realiza peticiones de red externas ni sincroniza datos con tu cuenta del navegador.
- **Todo en `chrome.storage.local`, sin URLs ni historial:** tanto tus preferencias como el contador entero de enlaces limpiados manualmente se almacenan exclusivamente en local; nunca se guarda ninguna URL ni historial de navegación.
- Política de privacidad bilingüe lista para publicación en tienda: [`docs/privacidad.html`](docs/privacidad.html).

## Parámetros eliminados y redirecciones

La lista integrada cubre **46 parámetros globales** y **1 parámetro condicional por dominio**, además de los parámetros propios que añadas en Opciones:

- **Campañas UTM (12):** `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `utm_source_platform`, `utm_creative_format`, `utm_marketing_tactic`, `utm_name`, `utm_cid`, `utm_reader`.
- **Publicidad y clics (15):** `fbclid`, `gclid`, `gclsrc`, `dclid`, `gbraid`, `wbraid`, `msclkid`, `yclid`, `twclid`, `ttclid`, `li_fat_id`, `sclid`, `ScCid`, `igshid`, `igsh`.
- **Correo y CRM (13):** `mc_cid`, `mc_eid`, `_hsenc`, `_hsmi`, `hsCtaTracking`, `mkt_tok`, `vero_id`, `vero_conv`, `oly_enc_id`, `oly_anon_id`, `rb_clickid`, `wickedid`, `_openstat`.
- **Referencias sociales (6):** `ref_src`, `ref_url`, `fb_action_ids`, `fb_action_types`, `fb_source`, `s_cid`.
- **Condicional por dominio (1):** `si` únicamente en `youtube.com`, `youtu.be` y `spotify.com` (y sus subdominios), para evitar falsos positivos en otros sitios.

**Redirecciones desenvueltas** (solo si el destino es `http:` o `https:`, hasta 3 saltos anidados):
- Google (`/url?q=...` o `?url=...` en dominios regionales de Google)
- Facebook (`l.facebook.com`, `lm.facebook.com`, `m.facebook.com` en `/l.php?u=...`)
- Instagram (`l.instagram.com/?u=...`)
- YouTube (`youtube.com/redirect?q=...`)
- LinkedIn (`linkedin.com/redir/redirect?url=...`)

Se conservan intactos el resto de parámetros, su orden, las mayúsculas/minúsculas originales, los valores vacíos, los parámetros repetidos, los puertos, los dominios IDN y el fragmento `#`. Las URLs que no son `http:`/`https:` (como `javascript:`, `data:`, `mailto:` o `chrome://`) se devuelven sin tocar.

## Arquitectura

```text
limpia-enlaces/
├── extension/                  # Carpeta cargable en Chrome / Edge (MV3)
│   ├── manifest.json           # Manifiesto MV3, permisos mínimos e i18n
│   ├── limpiador.js            # Módulo ES puro (sin APIs de Chrome ni DOM)
│   ├── reglas.js               # Generación de reglas DNR y validación JSON
│   ├── background.js           # Service worker: menú contextual, DNR y offscreen
│   ├── offscreen.html / .js    # Documento temporal para copiar al portapapeles
│   ├── popup.html / .css / .js # Interfaz rápida en la barra de herramientas
│   ├── options.html / .css/.js # Parámetros propios, lista blanca y JSON
│   ├── _locales/{es,en}/       # Internacionalización nativa (default_locale: es)
│   └── iconos/                 # SVG fuente y PNGs 16/32/48/128 propios
├── docs/                       # Demo web (GitHub Pages) y privacidad.html
├── scripts/
│   ├── copiar-limpiador.mjs    # Sincroniza extension/limpiador.js -> docs/
│   ├── generar-iconos.mjs      # Genera PNGs con node:zlib sin dependencias
│   └── empaquetar.mjs          # Crea dist/limpia-enlaces-<version>.zip
└── pruebas/                    # Pruebas nativas con node --test
```

- **Núcleo compartido (`limpiador.js`):** lógica pura sin dependencias compartida entre service worker, popup, opciones, demo web y pruebas.
- **Reglas DNR eficientes (`reglas.js`):** la regla global usa prioridad `1` con `excludedRequestDomains` para la lista blanca; la regla específica de YouTube/Spotify usa prioridad `2` combinando parámetros globales + `si` para limpiar en una sola redirección.

## Pruebas y empaquetado

Requiere Node.js 22 o superior (probado en Node 24) sin instalar ninguna dependencia:

```bash
# Ejecutar toda la suite de pruebas (47 pruebas con node --test)
npm test

# Generar el paquete ZIP listo para Chrome Web Store / Edge Add-ons
npm run empaquetar

# Sincronizar extension/limpiador.js hacia docs/limpiador.js tras editar el núcleo
npm run copiar-limpiador

# Regenerar los iconos PNG desde código puro (node:zlib)
npm run generar-iconos
```

El empaquetado genera `dist/limpia-enlaces-1.0.0.zip` únicamente con el contenido de `extension/`.

## Limitaciones conocidas

- **Sensibilidad a mayúsculas en navegación automática:** la API `removeParams` de `declarativeNetRequest` distingue mayúsculas y minúsculas, por lo que variantes como `UTM_SOURCE` no se eliminan automáticamente al navegar (aunque sí se quitan al usar «Copiar enlace limpio», el botón del popup o la demo web, donde `limpiador.js` compara sin distinguir mayúsculas).
- **Enlaces reescritos por JavaScript en el cliente:** las reglas `declarativeNetRequest` actúan sobre navegaciones de marco principal (`main_frame`). Si una aplicación de página única (SPA) añade parámetros con `history.pushState` sin recargar la página, no se limpian automáticamente hasta que uses el botón del popup o el menú contextual.
- **Redirecciones en navegación automática:** el desenvuelto de redirecciones (`google.com/url`, `l.facebook.com/l.php`, etc.) funciona al usar «Copiar enlace limpio», el botón del popup y la demo web; DNR `queryTransform` solo elimina parámetros y no decodifica parámetros anidados de redirección.
- **Sitios que dependen de algún parámetro:** aunque la lista está pensada para evitar falsos positivos, si algún servicio necesita conservar un parámetro de la lista, añade su dominio a la **lista blanca** en Opciones.
- **Contador local:** cuenta únicamente las limpiezas manuales (menú contextual y botón del popup). Contar limpiezas automáticas de DNR requeriría `declarativeNetRequestFeedback` (limitado a extensiones descomprimidas) o leer URLs de navegación, algo que se evita deliberadamente por privacidad.

## Licencia

[MIT](LICENSE) © 2026 Genaro Aurelio Antonio Pacheco.

## Uso y atribución

Puedes usar este código bajo la licencia MIT, también en proyectos comerciales. La condición es conservar el aviso de copyright y el texto de la licencia. Si te sirve, se agradece una mención con enlace a [este repositorio](https://github.com/Gaap72/limpia-enlaces).

Los archivos llevan un encabezado de autoría y un identificador de origen (`gaap72-fp-64fbae4f8a`) que solo sirve para reconocer copias: es texto fijo y no recopila ni envía datos. Más en [NOTICE](NOTICE) y [CITATION.cff](CITATION.cff).

---

## English

**Limpia Enlaces** is a zero-dependency **Chrome & Microsoft Edge (Manifest V3)** browser extension that strips tracking parameters (`utm_*`, `fbclid`, `gclid`, YouTube/Spotify `si`, etc.) and unwraps known redirects so you can browse privately and share clean URLs. Built entirely from scratch with **no npm dependencies and no external CDNs**.

### What it does and why it matters

Links copied from social feeds, newsletters, or ad clicks often carry campaign tags (`?utm_source=...`) and unique click or share identifiers (`?fbclid=...`, `?si=...`) that track traffic sources or link who shared a URL with who opens it, making links unnecessarily long.

**Limpia Enlaces** protects your links in three ways:

1. **Automatic cleaning while browsing (Declarative Net Request):** registers dynamic MV3 `transform.queryTransform.removeParams` rules. Chromium cleans URLs natively in its C++ network stack without running JavaScript on web pages or exposing browsing URLs to the extension.
2. **"Copy clean link" context menu:** right-click any link to strip trackers, unwrap known redirects, and copy the clean URL to your clipboard (using a short-lived MV3 `offscreen` document).
3. **Popup & Options page:** toggle automatic cleaning on/off, view a local cleaned-link counter, clean and copy the current tab's URL in one click, manage custom parameters and a domain allowlist, and export/import validated JSON settings.

Compared with established extensions like **ClearURLs** (which maintains a large remotely fetched rule catalog rooted in `webRequest`), **Limpia Enlaces** takes a deliberately minimal, native **Manifest V3** approach: zero dependencies, zero network requests (never downloads external rule lists), a compact auditable catalog executed natively via DNR, and a shared pure-JS engine powering both the extension and the interactive web demo.

### Interactive web demo

Try the exact same cleaning engine directly in your browser without installing anything:

**[https://gaap72.github.io/limpia-enlaces/](https://gaap72.github.io/limpia-enlaces/)**

The demo loads an identical copy of `extension/limpiador.js` (synced via `npm run copiar-limpiador` and verified by automated tests), highlights removed vs. kept parameters in real time, supports light/dark mode, and includes a Spanish/English language toggle.

### Install in developer mode (Chrome & Edge)

No build step or package installation is needed:

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Microsoft Edge.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `extension/` folder.
5. Optionally pin **Limpia Enlaces** to your toolbar.

### Permissions explained

The extension follows the **principle of least privilege within Manifest V3**: it does **not** request `history`, `webRequest`, `scripting`, an explicit `tabs` permission, or `<all_urls>` (excluding `file://`, `ftp://`, etc.), injects no content scripts, uses no remote code, and keeps the strict default MV3 Content Security Policy.

> **Transparent note on `host_permissions`:** Manifest V3 requires `host_permissions` for `http://*/*` and `https://*/*` so automatic `declarativeNetRequest` `queryTransform` rules can clean navigation URLs. In Chrome and Edge this grants broad access to virtually all websites (which also allows reading HTTP/HTTPS tab URLs and triggers the browser's standard *"Read and change all your data on all websites"* install warning). Requesting it upfront—rather than using `optional_host_permissions`—keeps automatic cleaning working immediately after installation; the extension never injects scripts or reads page content.

| Permission | Purpose |
| --- | --- |
| `declarativeNetRequest` | Registers dynamic `queryTransform.removeParams` rules so the browser removes tracking parameters natively without extension JS reading your URLs. |
| `host_permissions` (`http://*/*`, `https://*/*`) | Required by Manifest V3 so declarative `redirect` / `queryTransform` rules can transform HTTP/HTTPS navigation URLs. Scoped to `http` and `https` (not `<all_urls>`); no content scripts are ever injected. |
| `contextMenus` | Adds the "Copy clean link" option to the link right-click menu. |
| `activeTab` | Explicitly states active-tab intent when clicking the popup button (retained for clarity and to ease any future move to `optional_host_permissions`). |
| `clipboardWrite` & `offscreen` | MV3 service workers have no DOM or clipboard access; a temporary `offscreen` document (`CLIPBOARD` reason) writes the cleaned link and closes immediately afterward. |
| `storage` | Saves your preferences (custom parameters, allowlist, toggles) and the numeric counter strictly in `chrome.storage.local`, with no browser-account syncing. |

### Privacy

- **Zero telemetry, zero servers:** everything runs locally in your browser with no external network requests and no cloud sync to browser accounts.
- **Strictly `chrome.storage.local`, no URLs or browsing history:** both your preferences and the integer counter for manually cleaned links stay solely on your device; no URLs or browsing history are ever stored.
- Bilingual privacy policy (ready for Chrome Web Store): [`docs/privacidad.html`](docs/privacidad.html).

### Built-in parameters and redirects

The built-in catalog includes **46 global parameters** and **1 domain-specific parameter**, plus any custom parameters you add in Options:

- **UTM campaigns (12):** `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `utm_source_platform`, `utm_creative_format`, `utm_marketing_tactic`, `utm_name`, `utm_cid`, `utm_reader`.
- **Ads & click IDs (15):** `fbclid`, `gclid`, `gclsrc`, `dclid`, `gbraid`, `wbraid`, `msclkid`, `yclid`, `twclid`, `ttclid`, `li_fat_id`, `sclid`, `ScCid`, `igshid`, `igsh`.
- **Email & CRM (13):** `mc_cid`, `mc_eid`, `_hsenc`, `_hsmi`, `hsCtaTracking`, `mkt_tok`, `vero_id`, `vero_conv`, `oly_enc_id`, `oly_anon_id`, `rb_clickid`, `wickedid`, `_openstat`.
- **Social referrals (6):** `ref_src`, `ref_url`, `fb_action_ids`, `fb_action_types`, `fb_source`, `s_cid`.
- **Domain-specific (1):** `si` on `youtube.com`, `youtu.be`, and `spotify.com` (and their subdomains) only, avoiding false positives elsewhere.

**Unwrapped redirects** (only when the destination is `http:` or `https:`, up to 3 nested hops): Google (`/url`), Facebook (`l/lm/m.facebook.com/l.php`), Instagram (`l.instagram.com`), YouTube (`/redirect`), and LinkedIn (`/redir/redirect`).

All other query parameters, parameter order, original casing, empty values, repeated keys, ports, IDN hostnames, and `#fragments` are preserved intact. Non-HTTP(S) URLs (`javascript:`, `data:`, `mailto:`, `chrome://`, invalid inputs) are returned untouched and never throw.

### Architecture

- **`extension/limpiador.js`:** pure ES module with zero browser/DOM APIs, shared across the service worker, popup, options page, GitHub Pages demo, and Node tests.
- **`extension/reglas.js`:** generates MV3 DNR dynamic rules (priority `1` global rule + priority `2` combined domain rule for YouTube/Spotify to avoid double redirects) and strictly validates imported JSON settings.
- **`extension/background.js` + `offscreen.js`:** MV3 ES-module service worker managing context menus, DNR synchronization, and clipboard writes.
- **`extension/_locales/{es,en}/messages.json`:** native Chrome i18n with `"default_locale": "es"` and full Spanish/English parity.
- **`scripts/`:** dependency-free Node scripts to generate PNG icons via `node:zlib`, sync `limpiador.js` to `docs/`, and package `dist/limpia-enlaces-<version>.zip`.

### Testing & packaging

Requires Node.js 22+ (tested on Node 24) with zero dependencies:

```bash
npm test              # Run all 47 tests with node --test
npm run empaquetar    # Build dist/limpia-enlaces-1.0.0.zip (extension/ only)
npm run copiar-limpiador
npm run generar-iconos
```

### Honest limitations

- **Case sensitivity in automatic browsing rules:** Chromium's `declarativeNetRequest` `removeParams` matching is case-sensitive, so uppercase variants like `UTM_SOURCE` are not stripped automatically while navigating (they are still removed when using "Copy clean link", the popup button, or the web demo, where `limpiador.js` matches case-insensitively).
- **Client-side JS URL rewrites:** DNR acts on `main_frame` navigations; parameters appended dynamically via `history.pushState` in single-page apps are not automatically rewritten until you use the popup button or context menu.
- **Automatic redirect unwrapping:** redirect unwrapping works in the context menu, popup button, and web demo; DNR `queryTransform` strips parameters natively without decoding nested redirect targets.
- **Sites needing a listed parameter:** add any domain (subdomains included) to the **allowlist** in Options to leave its URLs untouched.
- **Local counter scope:** tracks manual cleanings (context menu and popup button) only, deliberately avoiding `declarativeNetRequestFeedback` or URL inspection to protect privacy.

### License

[MIT](LICENSE) © 2026 Genaro Aurelio Antonio Pacheco.

### Use and attribution

You may use this code under the MIT License, including in commercial projects, as long as you keep the copyright notice and the license text. If you find it useful, a mention linking to [this repository](https://github.com/Gaap72/limpia-enlaces) is appreciated.

Files carry an authorship header and an origin identifier (`gaap72-fp-64fbae4f8a`) whose only purpose is to recognize copies: it is fixed text and neither collects nor sends data. See [NOTICE](NOTICE) and [CITATION.cff](CITATION.cff).
