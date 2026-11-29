/* Campor — inline SVG icons. No emoji, no icon fonts.
   Same shape as rubiks/js/icons.js: one table, one lookup, and the markup
   asks for an icon with data-icon so the HTML stays short. */
"use strict";

var CP = CP || {};

CP.icons = (function () {
  var A = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICONS = {
    home: A + '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V19h12V9.5"/></svg>',
    info: A + '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/></svg>',
    x: A + '<path d="M6 6l12 12M18 6L6 18"/></svg>',
    flip: A + '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3V19H4z"/><path d="M9 13.5a3 3 0 0 1 5.2-2"/><path d="M15 13.5a3 3 0 0 1-5.2 2"/><path d="M14.4 9.6v2h-2"/><path d="M9.6 17.4v-2h2"/></svg>',
    layers: A + '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/></svg>',
    settings: A + '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
    download: A + '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/></svg>',
    share: A + '<path d="M12 15V4"/><path d="M8 7.5L12 3.5l4 4"/><path d="M6 11v8.5h12V11"/></svg>',
    trash: A + '<path d="M4 7h16"/><path d="M18 7l-1 13H7L6 7"/><path d="M10 11v5.5M14 11v5.5"/><path d="M9 7V4.5h6V7"/></svg>',
    image: A + '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8"/></svg>',
    camera: A + '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3V19H4z"/><circle cx="12" cy="13.3" r="3.4"/></svg>',
    prev: A + '<path d="M15 5l-7 7 7 7"/></svg>',
    next: A + '<path d="M9 5l7 7-7 7"/></svg>',
    aperture: A + '<circle cx="12" cy="12" r="9"/><path d="M12 3l3.2 7.5M21 12l-7.5 3.2M12 21l-3.2-7.5M3 12l7.5-3.2M18.4 5.6L13.6 12M18.4 18.4L12 13.6M5.6 18.4L10.4 12M5.6 5.6L12 10.4"/></svg>'
  };
  function icon(name) { return ICONS[name] || ""; }
  function paint(root) {
    (root || document).querySelectorAll("[data-icon]").forEach(function (el) {
      if (!el.firstElementChild || el.firstElementChild.tagName.toLowerCase() !== "svg") el.insertAdjacentHTML("afterbegin", icon(el.getAttribute("data-icon")));
    });
  }
  return { icon: icon, paint: paint, names: function () { return Object.keys(ICONS); } };
})();
