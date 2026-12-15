import { LegacyHead } from '../legacy-head';

/** Head extras of the EaseSpend pages: their fonts, stylesheet and reveal boot flag. */
export function easespendHead(head: LegacyHead): void {
  head.googleFonts('es-fonts', 'family=Instrument+Serif&family=Inter:wght@400;500;600');
  head.stylesheet('legacy-easespend-css', '/legacy-easespend.css');
  // Turn on reveal-on-scroll styles. If the module never runs, show everything after 3s.
  head.inline(
    'es-boot',
    "document.documentElement.classList.add('es-js');setTimeout(function(){if(!window.__esReady)document.documentElement.classList.remove('es-js');},3000);",
  );
}
