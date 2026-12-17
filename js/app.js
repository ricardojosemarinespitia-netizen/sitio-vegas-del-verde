/* Vegas del Verde — comportamiento global del sitio. Vanilla JS, sin dependencias. */
(() => {
  'use strict';

  /* ---------------------------------------------------------------------
     Navegador embebido (Instagram/Facebook "in-app browser")
     ---------------------------------------------------------------------
     Clarity (últimos 90 días) mide 71% del tráfico DENTRO de este WebView
     (55% Facebook, 16% Instagram), y "error invoking postmessage: java
     object is gone" es el 83.6% de todos los errores JS del sitio — la
     firma típica del WebView de Android. Patrón reutilizado tal cual del
     sitio de Felipe Vergel (sitio-felipe-vergel/index.html), que ya lo
     validó en producción con el mismo tipo de tráfico:

     - Android: se intenta el redirect automático vía intent:// UNA sola
       vez por sesión (sessionStorage). No es invasivo para quien sí quiere
       quedarse navegando adentro: si el usuario vuelve a entrar a otra URL
       del sitio en la misma sesión, no se repite. Se decidió mantenerlo
       automático (no opcional/con botón) porque es exactamente el patrón
       que ya está en producción en felipevergel.com sin quejas reportadas,
       y todo el tráfico de pauta paga entra por Meta Ads → mismo WebView.
     - iOS: Apple no expone ninguna API para forzar la salida desde JS
       (investigado, confirmado muerto). Se probó un aviso con botón
       "Copiar link" y se RETIRÓ por decisión del cliente (2026-09-30): el
       sitio ya quedó adaptado para funcionar bien dentro del WebView
       (áreas táctiles de 44 px, header fixed, popups que no bloquean el
       scroll, enlaces de WhatsApp directos), así que no hace falta pedirle
       a nadie que salga. En iOS no se hace nada. */
  function esWebViewEmbebido() {
    return /Instagram|FBAN|FBAV|FB_IAB|FBIOS/i.test(navigator.userAgent || '');
  }
  window.VVWebView = { esWebViewEmbebido };

  (function () {
    if (!esWebViewEmbebido()) return;
    const esAndroid = /Android/i.test(navigator.userAgent || '');

    if (esAndroid) {
      try {
        if (!sessionStorage.getItem('vv_webview_redirect_tried')) {
          sessionStorage.setItem('vv_webview_redirect_tried', '1');
          // Sin protocolo y SIN location.hash: intent:// sólo admite un "#"
          // en toda la URI (el que abre "#Intent;...;end"). Un segundo "#"
          // rompe el parseo en Android y el redirect no dispara.
          const sinProtocolo = (location.origin + location.pathname + location.search).replace(/^https?:\/\//, '');
          location.href = 'intent://' + sinProtocolo + '#Intent;scheme=https;action=android.intent.action.VIEW;end';
        }
      } catch (e) { /* silencioso: si falla, el sitio sigue funcionando adentro */ }
    }
  })();

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------------
     Año dinámico en el pie
     --------------------------------------------------------------------- */
  document.querySelectorAll('[data-anio]').forEach(el => {
    el.textContent = new Date().getFullYear();
  });

  /* ---------------------------------------------------------------------
     Revelado por scroll
     --------------------------------------------------------------------- */
  const objetivosReveal = document.querySelectorAll('.reveal, .reveal-secuencia');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    objetivosReveal.forEach(el => el.classList.add('visible'));
  } else {
    const io = new IntersectionObserver((entradas, obs) => {
      entradas.forEach(entrada => {
        if (entrada.isIntersecting) {
          entrada.target.classList.add('visible');
          obs.unobserve(entrada.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    objetivosReveal.forEach(el => io.observe(el));
  }

  /* ---------------------------------------------------------------------
     Iconos que se dibujan al llegar a su sección

     AQUÍ SÓLO VIVE EL DISPARADOR. La clase `icono-traza` y los `pathLength`
     de cada forma están escritos en el propio HTML, no se ponen desde aquí.
     Es deliberado y arregla un parpadeo real: este archivo va con `defer`,
     así que corre DESPUÉS del primer pintado. Cuando era él quien marcaba
     los iconos, el navegador alcanzaba a pintarlos enteros y un instante
     después desaparecían de golpe para empezar a dibujarse. Escrito en el
     HTML, el trazo nace oculto y no hay un solo fotograma de más.

     Quien los marca es herramientas/hornear-trazos.js, que reconoce los
     iconos por su firma —viewBox de 24, sin relleno, trazo heredado— y deja
     fuera las formas decorativas grandes (la orla, el cauce, la cresta) y
     los glifos rellenos como el de WhatsApp.

     El observador vigila la SECCIÓN y no el icono: el encargo es que al
     entrar en esa parte arranquen todas a la vez.
     --------------------------------------------------------------------- */
  /* ---------------------------------------------------------------------
     `main` y el `body` cierran la lista de contenedores A PROPÓSITO. Las
     páginas interiores sin secciones —condiciones-de-alquiler.html es el
     caso— no tenían NINGÚN ancestro que casara: `closest` devolvía null,
     el icono no se registraba, la clase `traza-lista` no llegaba nunca y
     el trazo se quedaba para siempre en su estado de nacimiento
     (dashoffset 1, detalles a opacidad 0). En pantalla: círculos grises
     vacíos y, en el que empieza con linecap redondo, un puntito. El
     fallback garantiza que todo icono tenga dueño; donde sí hay
     `section`, `closest` la sigue encontrando antes por cercanía, así que
     el escalonado por sección de las otras páginas no cambia.
     --------------------------------------------------------------------- */
  const contenedoresTraza = new Set();
  document.querySelectorAll('.icono-traza').forEach(svg => {
    const caja = svg.closest('section, .pv-pieza, footer, header, main') || document.body;
    contenedoresTraza.add(caja);
  });

  if (reduceMotion || !('IntersectionObserver' in window)) {
    contenedoresTraza.forEach(caja => caja.classList.add('traza-lista'));
  } else {
    // A diferencia del revelado de contenido, este NO se desobserva: el
    // dibujado se repite cada vez que la sección vuelve a entrar. Al salir
    // se rearma quitando la clase, así que bajar a la tercera y volver a la
    // segunda vuelve a dibujar sus figuras. Es un adorno de marca, no una
    // entrada de contenido: repetirlo no molesta, y verlo una sola vez en
    // toda la visita desperdicia el gesto.
    const ioTraza = new IntersectionObserver(entradas => {
      entradas.forEach(entrada => {
        const caja = entrada.target;
        if (entrada.isIntersecting) {
          caja.classList.add('traza-lista');
          return;
        }
        // Al salir se rearma DE GOLPE, con la transición apagada: si se deja
        // des-dibujar durante 2,4 s, quien vuelve antes lo encuentra a medias
        // y la siguiente entrada sale distinta. Así el punto de partida es
        // siempre el mismo y el dibujado se repite idéntico.
        caja.classList.add('rearmando');
        caja.classList.remove('traza-lista');
        void caja.offsetHeight;
        caja.classList.remove('rearmando');
      });
    }, { threshold: 0, rootMargin: '0px 0px -15% 0px' });
    contenedoresTraza.forEach(caja => ioTraza.observe(caja));
  }

  /* ---------------------------------------------------------------------
     La mariposa del clic

     Al pulsar un CTA de conversión nace una mariposa en el punto del clic
     y sube hasta perderse. SÓLO en los CTA: cuando salía con cualquier
     enlace o botón —menú, lightbox, flechas del visor, botones del mapa—
     el gesto se banalizaba a los tres clics. Reservada al momento de
     decidirse («Reserva tu escape», «Quiero este plan»…), vuelve a
     significar algo. Es un guiño, no una confirmación: por eso no se
     dispara con teclado ni con Enter en un botón —sólo con el clic de
     verdad—, para no competir con el foco ni interferir con lectores de
     pantalla. Bajo prefers-reduced-motion no se crea ningún elemento.

     Qué cuenta como CTA de conversión: en este sitio TODOS convergen en
     WhatsApp (CONTRATO-V2 §6), así que el reconocimiento es doble y por
     selector, nunca por el texto del botón:
       · `.btn-whatsapp` — los botones de WhatsApp, incluido el submit del
         formulario de Ubicación (que es <button>, sin href).
       · `a[href^="https://wa.me/"]` — los enlaces directos a WhatsApp que
         no son botón: los «Quiero este plan» de Espacios van como
         `.enlace-flecha`, y por el atributo se reconocen sin depender de
         la clase con que cada sección los vista.
     Los `.btn-primario`/`.btn-secundario` (Google Maps, Waze, «Volver al
     inicio», condiciones) quedan fuera a propósito: son navegación.

     Las siete siluetas de la lista son un muestreo de las 21 del enjambre
     de img/plan-vecino/: no todas, porque a este tamaño varias formas casi
     idénticas no se distinguen entre sí y sólo suman peso a la lista.
     --------------------------------------------------------------------- */
  const SELECTOR_CTA = '.btn-whatsapp, a[href^="https://wa.me/"]';

  /* Meta Pixel — evento "Contact" en cualquier clic de WhatsApp, con o sin
     animación. Va fuera del `if (!reduceMotion)` de la mariposa a propósito:
     ese bloque no se ejecuta con prefers-reduced-motion, y el pixel tiene
     que disparar para todos los usuarios, no sólo los que ven la animación. */
  document.addEventListener('click', evento => {
    if (!evento.target.closest(SELECTOR_CTA)) return;
    if (typeof fbq === 'function') fbq('track', 'Contact');
  });

  /* Oct-2026 · la carpeta de siluetas se resuelve contra la URL de ESTE
     script (js/app.js → ../img/plan-vecino/), no contra la página: desde
     /en/ la ruta relativa pedía /en/img/... y daba 404 en cada clic. */
  const RAIZ_MARIPOSAS = (() => {
    try { return new URL('../img/plan-vecino/', document.currentScript.src).href; }
    catch (e) { return 'img/plan-vecino/'; }
  })();

  if (!reduceMotion) {
    const SILUETAS = [1, 3, 6, 8, 10, 14, 16];
    document.addEventListener('click', evento => {
      const disparador = evento.target.closest(SELECTOR_CTA);
      if (!disparador) return;
      const n = SILUETAS[Math.floor(Math.random() * SILUETAS.length)];
      const num = n < 10 ? '0' + n : String(n);
      const mariposa = document.createElement('img');
      mariposa.src = RAIZ_MARIPOSAS + 'mariposa-' + num + '.png';
      mariposa.alt = '';
      mariposa.setAttribute('aria-hidden', 'true');
      mariposa.decoding = 'async';
      mariposa.className = 'clic-mariposa';
      mariposa.style.left = evento.clientX + 'px';
      mariposa.style.top = evento.clientY + 'px';
      // Deriva y giro propios por instancia, para que dos clics seguidos no
      // dibujen la misma trayectoria.
      mariposa.style.setProperty('--clic-deriva', Math.round((Math.random() - 0.5) * 90) + 'px');
      mariposa.style.setProperty('--clic-giro', Math.round((Math.random() - 0.5) * 50) + 'deg');
      document.body.appendChild(mariposa);
      requestAnimationFrame(() => requestAnimationFrame(() => mariposa.classList.add('sube')));
      const quitar = () => mariposa.remove();
      mariposa.addEventListener('transitionend', quitar, { once: true });
      setTimeout(quitar, 1700); // red de seguridad si la transición no dispara
    });
  }

  /* ---------------------------------------------------------------------
     Menú móvil
     --------------------------------------------------------------------- */
  const botonMenu = document.querySelector('[data-menu]');
  const nav = document.getElementById('nav-principal');
  const velo = document.querySelector('[data-cerrar-menu]');

  function abrirMenu() {
    botonMenu.setAttribute('aria-expanded', 'true');
    nav.classList.add('nav--abierto');
    document.body.classList.add('menu-abierto');
    const primerEnlace = nav.querySelector('.nav__enlace');
    if (primerEnlace) primerEnlace.focus();
  }
  function cerrarMenu({ devolverFoco = true } = {}) {
    botonMenu.setAttribute('aria-expanded', 'false');
    nav.classList.remove('nav--abierto');
    document.body.classList.remove('menu-abierto');
    if (devolverFoco) botonMenu.focus();
  }

  /* El panel abierto TAPA el resto de la página: ocupa min(21rem, 84vw) desde
     el borde derecho y el velo cubre lo que queda. Con el ratón nada de lo de
     atrás es alcanzable, pero el foco del teclado sí se iba: desde el último
     enlace del panel Tab entraba en los ~116 controles ocultos, y Shift+Tab
     desde el primero se escapaba hacia atrás por la marca y «Saltar al
     contenido». Se cierra el ciclo igual que en el lightbox (más abajo): el
     foco da la vuelta dentro de #nav-principal y la salida es Escape, el velo
     o pulsar un enlace. */
  const FOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function focablesDelMenu() {
    return [...nav.querySelectorAll(FOCABLES)].filter(el => el.getClientRects().length);
  }

  if (botonMenu && nav) {
    botonMenu.addEventListener('click', () => {
      const abierto = botonMenu.getAttribute('aria-expanded') === 'true';
      abierto ? cerrarMenu() : abrirMenu();
    });
    velo?.addEventListener('click', () => cerrarMenu());
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => cerrarMenu({ devolverFoco: false })));
    document.addEventListener('keydown', e => {
      if (botonMenu.getAttribute('aria-expanded') !== 'true') return;
      if (e.key === 'Escape') { cerrarMenu(); return; }
      if (e.key !== 'Tab') return;
      const focables = focablesDelMenu();
      if (!focables.length) return;
      const primero = focables[0];
      const ultimo = focables[focables.length - 1];
      const dentro = nav.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === primero || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) {
        e.preventDefault();
        primero.focus();
      }
    });
  }

  /* ---------------------------------------------------------------------
     Volver flotante: historial, no siempre index.html
     ---------------------------------------------------------------------
     v3 · El botón lleva `href="index.html"` para que sin JavaScript siga
     funcionando (va al inicio, que es un destino válido). CON JavaScript,
     el cliente pidió que "ande donde quede en la página, no que mande al
     inicio" — es decir, que se comporte como el «atrás» del navegador, que
     conserva el scroll de la página a la que se vuelve, en vez de un enlace
     fijo que siempre aterriza en el tope de index.html.
     Sólo se intercepta el clic cuando hay una página anterior DENTRO del
     sitio a la que volver (`document.referrer` del mismo origen, o
     `history.length` mayor que 1 dentro de esta pestaña): si alguien entra
     directo por un enlace externo o un QR, no hay «atrás» real y el botón
     se queda con su comportamiento normal de enlace a index.html.

     v4 · El mismo comportamiento lo pide ahora cualquier «salida» de cabecera
     de las páginas sueltas, no sólo el botón flotante. El cliente reportó el
     caso concreto: se entra a colegios.html desde espacios.html (por el
     «Salidas escolares» de la navegación) y la salida de arriba —que decía
     «Volver a los planes» y apuntaba fijo a planes.html— aterrizaba en una
     página que el visitante no había visitado nunca. Peor: desde planes.html
     el «Regresar» flotante hacía history.back() y lo devolvía a colegios,
     dejándolo dando vueltas entre dos páginas sin poder llegar a espacios.
     Una salida marcada con `data-volver-historial` conserva su href como
     destino canónico sin JavaScript, y CON JavaScript vuelve a la página de
     la que se llegó de verdad.

     v5 · Se suma `.cabecera__volver`: en español el botón dejó de flotar
     abajo y pasó a la barra de cabecera (shell.css §1), pero su lógica es
     exactamente ésta y no cambia ni una línea. `.volver-flotante` se queda en
     la lista porque las páginas de /en/ siguen con el flotante. */
  const salidasAtras = document.querySelectorAll('.cabecera__volver, .volver-flotante, [data-volver-historial]');
  salidasAtras.forEach(salida => {
    salida.addEventListener('click', e => {
      const hayHistorialPropio = window.history.length > 1
        && document.referrer
        && new URL(document.referrer).origin === window.location.origin;
      if (hayHistorialPropio) {
        e.preventDefault();
        window.history.back();
      }
    });
  });

  /* ---------------------------------------------------------------------
     Cabecera compacta + enlace activo según sección visible
     --------------------------------------------------------------------- */
  const cabecera = document.querySelector('[data-cabecera]');
  if (cabecera) {
    const alUmbral = () => window.scrollY > 24;
    let compactaAntes = alUmbral();
    cabecera.classList.toggle('cabecera--compacta', compactaAntes);
    window.addEventListener('scroll', () => {
      const compactaAhora = alUmbral();
      if (compactaAhora !== compactaAntes) {
        cabecera.classList.toggle('cabecera--compacta', compactaAhora);
        compactaAntes = compactaAhora;
      }
    }, { passive: true });
  }

  const enlacesNav = document.querySelectorAll('.nav__enlace');
  /* El href de un enlace de navegación NO tiene por qué ser un selector CSS
     válido. En el sitio en español todos los que hay («#inicio»,
     «espacios.html», «index.html#nosotros») se dejan parsear por casualidad,
     pero en /en/ la barra apunta a páginas que aún no están traducidas con
     rutas relativas hacia arriba («../naturaleza.html»), y ésas hacen que
     querySelector lance SyntaxError. Sin este cerrojo la excepción mataba el
     resto de app.js —reveals, menú, contadores, lightbox— en toda la versión
     en inglés. Se resuelve aquí y no cambiando los href porque el mismo
     problema lo tendría cualquier ruta absoluta («/naturaleza.html»). */
  const seccionDe = (a) => {
    const href = a.getAttribute('href') || '';
    if (!href.startsWith('#') || href === '#') return null;
    try { return document.querySelector(href); } catch (e) { return null; }
  };
  const secciones = [...enlacesNav].map(seccionDe).filter(Boolean);

  if (secciones.length && 'IntersectionObserver' in window) {
    const marcarActivo = id => {
      enlacesNav.forEach(a => {
        const esActivo = a.getAttribute('href') === `#${id}`;
        a.classList.toggle('nav__enlace--activo', esActivo);
        if (esActivo) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };
    const ioNav = new IntersectionObserver(entradas => {
      const visible = entradas
        .filter(e => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) marcarActivo(visible.target.id);
    }, { rootMargin: '-40% 0px -50% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
    secciones.forEach(s => ioNav.observe(s));
  }

  /* ---------------------------------------------------------------------
     Scroll suave compensando la altura de la cabecera fija
     --------------------------------------------------------------------- */
  document.querySelectorAll('a[href^="#"]:not([href="#"])').forEach(enlace => {
    enlace.addEventListener('click', e => {
      const destino = document.querySelector(enlace.getAttribute('href'));
      if (!destino) return;
      e.preventDefault();
      const altoCabecera = cabecera ? cabecera.offsetHeight : 0;
      const y = destino.getBoundingClientRect().top + window.scrollY - altoCabecera - 12;
      window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
      destino.setAttribute('tabindex', '-1');
      destino.focus({ preventScroll: true });
    });
  });

  /* ---------------------------------------------------------------------
     Contadores animados — data-contador="101"
     --------------------------------------------------------------------- */
  const contadores = document.querySelectorAll('[data-contador]');
  function animarContador(el) {
    const destino = parseInt(el.getAttribute('data-contador'), 10);
    if (Number.isNaN(destino)) return;
    if (reduceMotion) { el.textContent = destino; return; }
    const duracion = 1400;
    const inicio = performance.now();
    function paso(ahora) {
      const t = Math.min(1, (ahora - inicio) / duracion);
      const ease = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(destino * ease);
      if (t < 1) requestAnimationFrame(paso);
      else el.textContent = destino;
    }
    requestAnimationFrame(paso);
  }
  if (contadores.length && 'IntersectionObserver' in window) {
    const ioCont = new IntersectionObserver((entradas, obs) => {
      entradas.forEach(entrada => {
        if (entrada.isIntersecting) {
          animarContador(entrada.target);
          obs.unobserve(entrada.target);
        }
      });
    }, { threshold: 0.6 });
    contadores.forEach(el => ioCont.observe(el));
  } else {
    contadores.forEach(el => { el.textContent = el.getAttribute('data-contador'); });
  }

  /* ---------------------------------------------------------------------
     Lightbox global compartido — [data-lightbox="<grupo>"]
     --------------------------------------------------------------------- */
  const disparadores = [...document.querySelectorAll('[data-lightbox]')];
  if (disparadores.length) {
    const grupos = new Map();
    disparadores.forEach((btn, indice) => {
      const grupo = btn.getAttribute('data-lightbox');
      if (!grupos.has(grupo)) grupos.set(grupo, []);
      grupos.get(grupo).push(btn);
      btn.dataset.lightboxIndice = grupos.get(grupo).length - 1;
    });

    const overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Visor de imágenes');
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="lightbox__velo" data-lightbox-cerrar></div>
      <div class="lightbox__marco">
        <button type="button" class="lightbox__cerrar" data-lightbox-cerrar aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
        <button type="button" class="lightbox__nav lightbox__nav--prev" data-lightbox-prev aria-label="Foto anterior">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <button type="button" class="lightbox__nav lightbox__nav--next" data-lightbox-next aria-label="Foto siguiente">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
        </button>
        <img class="lightbox__img" src="" alt="" />
        <p class="lightbox__pie"></p>
      </div>`;
    document.body.appendChild(overlay);

    const imgEl = overlay.querySelector('.lightbox__img');
    const pieEl = overlay.querySelector('.lightbox__pie');
    let grupoActivo = null;
    let indiceActivo = 0;
    let disparadorQueAbrio = null;

    function datosDe(btn) {
      const img = btn.querySelector('img');
      return {
        src: btn.getAttribute('data-lightbox-src') || img?.currentSrc || img?.src || '',
        caption: btn.getAttribute('data-lightbox-caption') || img?.alt || '',
      };
    }

    function mostrar(indice) {
      const lista = grupos.get(grupoActivo);
      indiceActivo = (indice + lista.length) % lista.length;
      const { src, caption } = datosDe(lista[indiceActivo]);
      imgEl.src = src;
      imgEl.alt = caption;
      pieEl.textContent = caption;
      const varios = lista.length > 1;
      overlay.querySelector('.lightbox__nav--prev').hidden = !varios;
      overlay.querySelector('.lightbox__nav--next').hidden = !varios;
    }

    function abrir(btn) {
      grupoActivo = btn.getAttribute('data-lightbox');
      disparadorQueAbrio = btn;
      overlay.hidden = false;
      document.body.classList.add('lightbox-abierto');
      mostrar(parseInt(btn.dataset.lightboxIndice, 10) || 0);
      overlay.querySelector('.lightbox__cerrar').focus();
    }
    function cerrar() {
      overlay.hidden = true;
      document.body.classList.remove('lightbox-abierto');
      imgEl.src = '';
      disparadorQueAbrio?.focus();
    }

    disparadores.forEach(btn => btn.addEventListener('click', (e) => {
      /* #usos (v25) mete el disparador del lightbox DENTRO del <summary> de
         cada tarjeta: el <summary> ya tiene su propio comportamiento por
         defecto (abrir/cerrar el <details>), que se dispara con cualquier
         click que llegue a él, incluido uno que burbujea desde un botón hijo.
         Sin este corte, tocar el ícono de ampliar abriría el lightbox Y
         alternaría el acordeón a la vez. Se corta sólo cuando aplica —el resto
         de disparadores del sitio (p. ej. #naturaleza) no vive dentro de un
         <summary> y sigue igual. */
      if (btn.closest('summary')) {
        e.preventDefault();
        e.stopPropagation();
      }
      abrir(btn);
    }));
    overlay.querySelectorAll('[data-lightbox-cerrar]').forEach(el => el.addEventListener('click', cerrar));
    overlay.querySelector('[data-lightbox-prev]').addEventListener('click', () => mostrar(indiceActivo - 1));
    overlay.querySelector('[data-lightbox-next]').addEventListener('click', () => mostrar(indiceActivo + 1));

    document.addEventListener('keydown', e => {
      if (overlay.hidden) return;
      if (e.key === 'Escape') cerrar();
      if (e.key === 'ArrowLeft') mostrar(indiceActivo - 1);
      if (e.key === 'ArrowRight') mostrar(indiceActivo + 1);
      if (e.key === 'Tab') {
        const focables = overlay.querySelectorAll('button');
        const primero = focables[0], ultimo = focables[focables.length - 1];
        if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
      }
    });
  }

  /* ---------------------------------------------------------------------
     LAS ANIMACIONES DE BUCLE SE DUERMEN FUERA DE PANTALLA

     QUÉ SE MIDIÓ (agosto de 2026, emulación de 375×812 sobre index.html).
     `document.getAnimations()` devolvía 38 animaciones INFINITAS corriendo a
     la vez, y el recuento era IDÉNTICO en y=0, y=6000, y=13000, y=20000 y
     y=27000: 36 de las 38 estaban fuera de la ventana en todo momento y aun
     así seguían latiendo. Nueve halos de bombillo de #planes, cinco avisos
     de #usos, diecisiete piezas del diorama, las dos columnas de la cinta de
     #naturaleza —que arrastran 24 fotografías clonadas—, el pulso de
     #ubicacion y los dos claros de luz de #inicio. Ninguna estaba atada a la
     visibilidad: se declaran en CSS y arrancan con la hoja.

     POR QUÉ IMPORTA AUNQUE TODAS SEAN «BARATAS». Cada una de esas
     animaciones es compositor-pura (opacity/translate/scale/rotate, se
     verificó una por una con `getKeyframes()`), así que ninguna repinta.
     Pero cada una obliga al navegador a MANTENER SU CAPA promocionada y a
     avanzar su reloj en cada cuadro, esté donde esté la ventana. En un
     teléfono de gama media eso es memoria de GPU reservada durante toda la
     visita para píxeles que nadie está mirando, y es la parte del gasto que
     no se nota en una sección concreta sino EN TODA LA PÁGINA: exactamente
     el síntoma que reportó el cliente.

     POR QUÉ EN JAVASCRIPT Y NO CON UNA REGLA CSS. Un
     `animation-play-state: paused` colgado de una clase alcanzaría también a
     las animaciones de RELOJ DE SCROLL (`animation-timeline: view()`), que
     este sitio usa por decenas: pausar una de ésas la congela en el progreso
     que tuviera y deja la pieza a medio abrir. Aquí se filtra por
     `a.timeline === document.timeline` —sólo las de reloj propio— y las de
     scroll no se tocan.

     POR QUÉ SÓLO SE REANUDA LO QUE ESTE BLOQUE PAUSÓ. `momentos-video.js` ya
     pausa sus clips por su cuenta con `animation-play-state` desde el CSS, y
     un `play()` de la API web MANDA sobre esa declaración. Se guarda el
     conjunto de lo pausado aquí y no se despierta nada más: quien ya estaba
     detenido por otro motivo sigue detenido.
     --------------------------------------------------------------------- */
  if ('IntersectionObserver' in window && document.getAnimations) {
    /* Sólo las secciones de <main>. Fuera quedan a propósito la cabecera, el
       pie y el botón flotante de WhatsApp: son piezas `fixed` o siempre
       presentes, y dormirlas por la posición de la ventana sería apagarlas
       delante del lector. */
    /* Un margen de media pantalla por arriba y por abajo: la pieza despierta
       ANTES de asomar, así que nunca se ve un bucle arrancar a destiempo
       delante del lector. Es el mismo criterio de holgura que usan los
       cerrojos de `cerca` en escena-planes.js y concurso-cinta.js, sólo que
       más corto porque aquí despertar no cuesta maqueta. */
    const HOLGURA = { rootMargin: '50% 0px' };

    /* (a) LA CLASE `en-pantalla` EN LA SECCIÓN.
       La usan las tres reglas de `will-change` que antes colgaban
       permanentemente de un selector estático —la portada del Acto 1 y el
       marco del diorama en planes.css, la banda de la cinta en
       naturaleza.css—: capa de compositor sólo mientras la sección esté a
       tiro, nunca durante toda la visita.

       Fuera quedan a propósito la cabecera, el pie y el botón flotante de
       WhatsApp: son piezas `fixed` o siempre presentes. */
    const secciones = document.querySelectorAll('main section');
    if (secciones.length) {
      const ioSeccion = new IntersectionObserver(entradas => {
        entradas.forEach(e => e.target.classList.toggle('en-pantalla', e.isIntersecting));
      }, HOLGURA);
      secciones.forEach(s => ioSeccion.observe(s));
    }

    /* (b) EL SUEÑO DE LOS BUCLES, PIEZA A PIEZA Y NO SECCIÓN A SECCIÓN.
       El primer intento observaba la sección, y se midió que no bastaba:
       #planes mide 6.898 px —ocho pantallas y media— así que entrar por su
       borde superior despertaba de golpe los nueve bombillos y las
       diecisiete piezas del diorama, que viven seis mil píxeles más abajo.
       Observando el objetivo de cada animación la granularidad es exacta y
       el coste no sube: un IntersectionObserver con cuarenta objetivos no
       trabaja en el hilo principal ni por cuadro.

       Lo que durmió ESTE bloque se apunta en un WeakSet. Sin ese registro no
       hay forma de distinguir «pausado porque salió de pantalla» de «pausado
       por otro»: momentos-video.js detiene sus clips desde el CSS con
       `animation-play-state`, y un `play()` de la API web MANDA sobre esa
       declaración. Sólo se despierta lo que se durmió aquí. */
    const dormidas = new WeakSet();
    const vigilados = new WeakSet();

    const ioBucles = new IntersectionObserver(entradas => {
      entradas.forEach(entrada => {
        const pieza = entrada.target;
        /* `{ subtree: true }` Y NO `getAnimations()` A SECAS. Medido: los
           dieciocho bucles que se resistían a dormirse —los nueve halos de
           bombillo, los cinco avisos de #usos, los dos claros de #inicio, el
           pulso del pin de #ubicacion— viven todos en un `::after` o un
           `::before`, y la llamada sin opciones NO devuelve las animaciones
           de pseudo-elemento. Se filtra por `effect.target === pieza` para
           que el subárbol no arrastre bucles de los hijos, que tienen su
           propia entrada en el observador. */
        pieza.getAnimations({ subtree: true }).forEach(a => {
          if (a.effect.target !== pieza) return;
          if (a.timeline !== document.timeline) return; // reloj de scroll: no se toca
          let infinita = false;
          try { infinita = a.effect.getTiming().iterations === Infinity; } catch (e) { return; }
          if (!infinita) return;
          if (entrada.isIntersecting) {
            if (dormidas.has(a)) { dormidas.delete(a); a.play(); }
          } else if (a.playState === 'running') {
            dormidas.add(a);
            a.pause();
          }
        });
      });
    }, HOLGURA);

    /* El censo se pasa dos veces —ahora y en `load`— y no una sola: las 24
       fotografías clonadas de la cinta de #naturaleza y las piezas que monta
       cada módulo estrenan sus bucles bastante después de que corra este
       archivo, y un censo único al arrancar las dejaría fuera para siempre.
       `vigilados` evita volver a observar lo que ya se observa. */
    const censar = () => {
      document.getAnimations().forEach(a => {
        if (a.timeline !== document.timeline) return;
        let infinita = false;
        try { infinita = a.effect.getTiming().iterations === Infinity; } catch (e) { return; }
        if (!infinita) return;
        const pieza = a.effect.target;
        /* Sin objetivo, ya vigilado, o pieza clavada al viewport: el botón
           flotante de WhatsApp late siempre y dormirlo por la posición de la
           página sería apagarlo delante del lector. */
        if (!pieza || !pieza.isConnected || vigilados.has(pieza)) return;
        if (getComputedStyle(pieza).position === 'fixed') return;
        vigilados.add(pieza);
        ioBucles.observe(pieza);
      });
    };

    censar();
    window.addEventListener('load', censar);
  }

  /* ---------------------------------------------------------------------
     Evento flotante: aparece si no se cerró y si el evento no ha pasado

     El marcado nace `hidden` (sections/_header.html). La clave de
     localStorage lleva el id del evento, así que cerrar «Conexión & Yoga»
     no apaga el próximo evento. Todo acceso a storage va en try/catch:
     en navegación privada o con datos bloqueados el marbete simplemente
     se muestra y se cierra sólo por esta visita.
     --------------------------------------------------------------------- */
  /* Expiración común: TODO elemento con [data-evento-hasta] (widget, ítem
     del menú, avisos del hero, bloques de planes…) se oculta con `hidden`
     cuando su fecha ya pasó. shell.css garantiza `[data-evento-hasta][hidden]
     { display: none }` aunque el componente declare su propio display. Sin
     JS se ve, que es lo correcto antes del evento. Fecha inválida = no vence. */
  const eventoVencido = el => {
    const hasta = Date.parse(el.getAttribute('data-evento-hasta') || '');
    return !Number.isNaN(hasta) && Date.now() > hasta;
  };
  document.querySelectorAll('[data-evento-hasta]').forEach(el => {
    if (el.classList.contains('evento-flotante')) return; // lo maneja abajo
    if (eventoVencido(el)) el.hidden = true;
  });

  const eventoFlotante = document.querySelector('.evento-flotante');
  if (eventoFlotante) {
    const clave = 'vdv-evento-cerrado:' + (eventoFlotante.dataset.evento || '');
    // El aviso ya no se puede cerrar (pedido del cliente, oct 2026): no hay
    // botón y se ignora cualquier cierre guardado por visitas anteriores.
    const cerrado = false;
    const vencido = eventoVencido(eventoFlotante);

    if (cerrado || vencido) {
      eventoFlotante.remove();
    } else {
      eventoFlotante.hidden = false;
      // Un fotograma de por medio para que la transición de entrada corra.
      setTimeout(() => {
        requestAnimationFrame(() => eventoFlotante.classList.add('esta-visible'));
      }, 0); // apenas abre la página (2026-12-17)

      const cerrar = eventoFlotante.querySelector('.evento-flotante__cerrar');
      if (cerrar) {
        cerrar.addEventListener('click', () => {
          try { localStorage.setItem(clave, '1'); } catch (e) { /* sin storage */ }
          eventoFlotante.classList.remove('esta-visible');
          setTimeout(() => eventoFlotante.remove(), reduceMotion ? 0 : 400);
        });
      }
    }
  }
})();

/* ==========================================================================
   AVISO DE COOKIES (oct 2026, pedido del cliente)
   Aceptar / Rechazar, como cualquier sitio. La medición (Meta Pixel y
   Clarity, en el <head> de cada página) solo corre si se acepta: el head
   define window.vdvMedicion y la llama al cargar únicamente cuando la clave
   «vdv-cookies» vale «aceptar». Aquí se guarda la decisión y, si se acepta
   ahora, se carga en el acto. Idioma según <html lang>. Sin storage, vuelve
   a preguntar. La decisión se puede cambiar borrando los datos del sitio.
   ========================================================================== */
(() => {
  const CLAVE = 'vdv-cookies';
  try { if (localStorage.getItem(CLAVE)) return; } catch (e) { /* sin storage */ }
  const en = (document.documentElement.lang || 'es').toLowerCase().startsWith('en');
  const t = en
    ? { msg: 'We use cookies to improve your experience and to understand how the site is used.', mas: 'Learn more', href: 'privacy-policy.html', si: 'Accept', no: 'Reject', aria: 'Cookie notice' }
    : { msg: 'Usamos cookies para mejorar tu experiencia y entender cómo se usa el sitio.', mas: 'Más información', href: 'politica-de-datos.html', si: 'Aceptar', no: 'Rechazar', aria: 'Aviso de cookies' };
  const caja = document.createElement('div');
  caja.className = 'aviso-cookies';
  caja.setAttribute('role', 'region');
  caja.setAttribute('aria-label', t.aria);
  const p = document.createElement('p');
  p.className = 'aviso-cookies__texto';
  p.textContent = t.msg + ' ';
  const a = document.createElement('a');
  a.href = t.href;
  a.textContent = t.mas;
  p.appendChild(a);
  const botones = document.createElement('div');
  botones.className = 'aviso-cookies__botones';
  const decidir = (valor) => {
    try { localStorage.setItem(CLAVE, valor); } catch (e) { /* sin storage */ }
    if (valor === 'aceptar' && typeof window.vdvMedicion === 'function') window.vdvMedicion();
    caja.classList.remove('esta-visible');
    setTimeout(() => caja.remove(), 400);
  };
  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'btn btn-fantasma aviso-cookies__boton';
  no.textContent = t.no;
  no.addEventListener('click', () => decidir('rechazar'));
  const si = document.createElement('button');
  si.type = 'button';
  si.className = 'btn btn-primario aviso-cookies__boton';
  si.textContent = t.si;
  si.addEventListener('click', () => decidir('aceptar'));
  botones.appendChild(no);
  botones.appendChild(si);
  caja.appendChild(p);
  caja.appendChild(botones);
  document.body.appendChild(caja);
  requestAnimationFrame(() => requestAnimationFrame(() => caja.classList.add('esta-visible')));
})();

/* ==========================================================================
   VENTANA DEL CENSO (2026-12-17, pedido del cliente): al abrir el inicio,
   el evento en el centro. Solo en el inicio y solo hasta que termine.
   ========================================================================== */
(() => {
  const pastilla = document.querySelector('.evento-flotante__enlace');
  if (!pastilla || !document.getElementById('inicio') || location.hash) return;
  if (Date.now() > Date.parse('2026-12-20T11:00:00-05:00')) return;
  const enlace = pastilla.getAttribute('href');
  const base = enlace.replace('censo-aves.html', '');
  const en = (document.documentElement.lang || 'es').toLowerCase().startsWith('en');
  const t = en
    ? { rotulo: 'Sunday, December 20 · 6:30 – 11:00 a.m.', titulo: 'Christmas Bird Count', texto: 'Vegas del Verde is a counting point, with SONORA.', reservar: 'Book on WhatsApp', ver: 'See the event', cerrar: 'Close', msg: 'Hi, I want to book my spot for the Bird Count on December 20' }
    : { rotulo: 'Domingo 20 de diciembre · 6:30 a 11:00 a. m.', titulo: 'Censo Navideño de Aves', texto: 'Vegas del Verde es punto de conteo, junto a SONORA.', reservar: 'Reservar por WhatsApp', ver: 'Ver el evento', cerrar: 'Cerrar', msg: 'Hola, quiero reservar mi cupo para el Censo de Aves del 20 de diciembre' };
  const d = document.createElement('dialog');
  if (typeof d.showModal !== 'function') return;
  d.className = 'ventana-censo';
  d.setAttribute('aria-labelledby', 'ventana-censo-titulo');
  d.innerHTML = `<button type="button" class="ventana-censo__cerrar" aria-label="${t.cerrar}">&times;</button>
    <img class="ventana-censo__foto" src="${base}img/aves/ave-38-carpintero-800.webp" width="800" height="640" alt="">
    <div class="ventana-censo__cuerpo">
      <p class="ventana-censo__rotulo">${t.rotulo}</p>
      <h2 class="ventana-censo__titulo" id="ventana-censo-titulo">${t.titulo}</h2>
      <p>${t.texto}</p>
      <a class="btn btn-whatsapp btn-bloque" target="_blank" rel="noopener" href="https://wa.me/573166758362?text=${encodeURIComponent(t.msg)}">${t.reservar}</a>
      <a class="ventana-censo__ver" href="${enlace}">${t.ver} &rarr;</a>
    </div>`;
  d.querySelector('.ventana-censo__cerrar').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d);
  d.showModal();
})();
