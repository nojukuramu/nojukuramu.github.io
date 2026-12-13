/* Dustlight — inline SVG icons. No emoji, no icon fonts.
   Same shape as campor/js/icons.js: one table, one lookup, and the markup
   asks for an icon with data-icon so the HTML stays short. */
"use strict";

var DL = DL || {};

DL.icons = (function () {
  var A = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICONS = {
    home: A + '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V19h12V9.5"/></svg>',
    info: A + '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/></svg>',
    x: A + '<path d="M6 6l12 12M18 6L6 18"/></svg>',
    undo: A + '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: A + '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
    open: A + '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8"/></svg>',
    install: A + '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 7.5v7"/><path d="M9 11.5l3 3 3-3"/><path d="M10.5 18.5h3"/></svg>',
    more: A + '<circle cx="5.5" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="18.5" cy="12" r="1.1"/></svg>',
    export: A + '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/></svg>',
    compare: A + '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18"/><path d="M12 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7z" fill="currentColor" stroke="none" opacity=".35"/></svg>',
    zoom: A + '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8v6M8 11h6"/></svg>',
    reset: A + '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/></svg>',
    refresh: A + '<path d="M20.4 11.4a8.4 8.4 0 1 0-.7 4.6"/><path d="M21 7.4v4.6h-4.6"/></svg>',
    chevron: A + '<path d="M9 6l6 6-6 6"/></svg>',
    eye: A + '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    presets: A + '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
    auto: A + '<path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/></svg>',
    light: A + '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/></svg>',
    sky: A + '<path d="M3 20.5h18"/><path d="M3 16.5c3-1.8 6-2.5 9-2.5s6 .7 9 2.5"/><path d="M5 11.5c2.2-1.3 4.6-2 7-2s4.8.7 7 2"/><path d="M8 6.5c1.3-.6 2.6-1 4-1s2.7.4 4 1"/></svg>',
    dust: A + '<path d="M4 17c4-1 7-4 9-8s5-6 7-6"/><path d="M4 20c5-1.5 9-5.5 11.5-10S19 6 20.5 6" opacity=".55"/><circle cx="7" cy="8" r=".8"/><circle cx="17" cy="16" r=".8"/><circle cx="11" cy="19" r=".6"/></svg>',
    stars: A + '<path d="M12 3.5l2.4 5.2 5.6.6-4.2 3.8 1.2 5.5L12 15.8l-5 2.8 1.2-5.5L4 9.3l5.6-.6z"/></svg>',
    color: A + '<path d="M12 3.2c3 3.6 6 6.9 6 10.3a6 6 0 0 1-12 0c0-3.4 3-6.7 6-10.3z"/><path d="M9 14.5a3 3 0 0 0 3 3"/></svg>',
    tone: A + '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M6 18c4.5 0 5-12 12-12"/></svg>',
    mask: A + '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 13.5c3-1.5 5.5-4 8.5-4s5.5 2.5 8.5 4" /><path d="M5 17.5c2.2-1 4.4-2.6 7-2.6s4.8 1.6 7 2.6" opacity=".5"/></svg>',
    map: A + '<circle cx="5" cy="17" r="1.6"/><circle cx="10" cy="8" r="1.6"/><circle cx="16" cy="12" r="1.6"/><circle cx="19" cy="4.5" r="1.3"/><path d="M6.2 15.8L9.2 9.4M11.5 8.8l3.1 2.3M17 10.6l1.5-4.6"/></svg>',
    check: A + '<path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };
  function icon(name) { return ICONS[name] || ""; }
  function paint(root) {
    (root || document).querySelectorAll("[data-icon]").forEach(function (el) {
      if (!el.firstElementChild || el.firstElementChild.tagName.toLowerCase() !== "svg") el.insertAdjacentHTML("afterbegin", icon(el.getAttribute("data-icon")));
    });
  }
  return { icon: icon, paint: paint, names: function () { return Object.keys(ICONS); } };
})();
