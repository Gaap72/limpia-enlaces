// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Aplica en la política de privacidad el tema claro/oscuro elegido en la demo
 * y permite alternarlo manteniendo ambos sincronizados en localStorage.
 */
(() => {
  const CLAVE_TEMA = 'limpia-enlaces-tema';

  function obtenerTemaInicial() {
    try {
      const guardado = localStorage.getItem(CLAVE_TEMA);
      if (guardado === 'claro' || guardado === 'oscuro') {
        return guardado;
      }
    } catch {
      // Ignorar si localStorage no está disponible.
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  }

  let temaActual = obtenerTemaInicial();
  document.documentElement.setAttribute('data-tema', temaActual);

  document.addEventListener('DOMContentLoaded', () => {
    const boton = document.getElementById('btn-tema-privacidad');
    if (!boton) {
      return;
    }

    const actualizarBoton = () => {
      boton.textContent = temaActual === 'oscuro' ? 'Claro / Light' : 'Oscuro / Dark';
    };

    actualizarBoton();
    boton.addEventListener('click', () => {
      temaActual = temaActual === 'oscuro' ? 'claro' : 'oscuro';
      document.documentElement.setAttribute('data-tema', temaActual);
      try {
        localStorage.setItem(CLAVE_TEMA, temaActual);
      } catch {
        // Ignorar si localStorage no está disponible.
      }
      actualizarBoton();
    });
  });
})();
