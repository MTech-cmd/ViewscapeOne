(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const defaults = {
    undertone: "#B98268",
    favourite: "#A83265",
    depth: "#B98268"
  };

  const wrapHue = (h) => ((h % 360) + 360) % 360;

  function hexToRgb(hex) {
    const clean = String(hex).replace("#", "");
    const value = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const n = Number.parseInt(value, 16);
    if (!Number.isFinite(n)) return { r: 185, g: 130, b: 104 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHsl({ r, g, b }) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    const l = (max + min) / 2;
    let s = 0;
    if (delta !== 0) {
      s = delta / (1 - Math.abs(2 * l - 1));
      if (max === r) h = 60 * (((g - b) / delta) % 6);
      else if (max === g) h = 60 * ((b - r) / delta + 2);
      else h = 60 * ((r - g) / delta + 4);
    }
    return { h: wrapHue(h), s: s * 100, l: l * 100 };
  }

  function hslToHex(h, s, l) {
    h = wrapHue(h); s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let rgb;
    if (h < 60) rgb = [c, x, 0];
    else if (h < 120) rgb = [x, c, 0];
    else if (h < 180) rgb = [0, c, x];
    else if (h < 240) rgb = [0, x, c];
    else if (h < 300) rgb = [x, 0, c];
    else rgb = [c, 0, x];
    return "#" + rgb.map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function blendHue(a, b, weightB) {
    const delta = ((b - a + 540) % 360) - 180;
    return wrapHue(a + delta * weightB);
  }

  function autoUndertone(hex) {
    const { h, s } = rgbToHsl(hexToRgb(hex));
    if (s < 12) return "neutral";
    if (h >= 48 && h < 88) return "olive";
    if ((h >= 8 && h < 52)) return "warm";
    if (h >= 300 || h < 5 || (h >= 185 && h < 265)) return "cool";
    return "neutral";
  }

  const profiles = {
    cool: {
      guideHue: 330, label: "Cool", detail: "rosy, pink or blue-leaning",
      blushHue: 337, eyeHue: 278, lipHue: 336,
      highlight: ["Pearl rose", "Icy champagne"], wing: "#282638",
      foundation: "cool / rosy or neutral-cool"
    },
    warm: {
      guideHue: 34, label: "Warm", detail: "golden, peach or yellow-leaning",
      blushHue: 22, eyeHue: 34, lipHue: 27,
      highlight: ["Soft gold", "Warm champagne"], wing: "#35231B",
      foundation: "warm / golden or peach"
    },
    neutral: {
      guideHue: 16, label: "Neutral", detail: "balanced between warm and cool",
      blushHue: 8, eyeHue: 23, lipHue: 16,
      highlight: ["Balanced champagne", "Soft pearl"], wing: "#29252B",
      foundation: "neutral"
    },
    olive: {
      guideHue: 66, label: "Olive", detail: "muted green cast with warm or neutral balance",
      blushHue: 352, eyeHue: 39, lipHue: 21,
      highlight: ["Golden champagne", "Pale bronze"], wing: "#252B20",
      foundation: "olive or golden-neutral"
    }
  };

  function valueOf(id) { return document.getElementById(id).value; }

  function currentProfile() {
    const undertoneHex = valueOf("undertone-colour");
    const selected = valueOf("undertone-type");
    const kind = selected === "auto" ? autoUndertone(undertoneHex) : selected;
    const favourite = rgbToHsl(hexToRgb(valueOf("favourite-colour")));
    const depth = valueOf("skin-depth");
    const depthHsl = rgbToHsl(hexToRgb(depth));
    return {
      kind, profile: profiles[kind], favourite,
      favouriteHex: valueOf("favourite-colour"),
      undertoneHex, depth, depthHsl
    };
  }

  function cardSwatch(name, hex) {
    const swatch = document.createElement("div");
    swatch.className = "swatch";
    const colour = document.createElement("span");
    colour.className = "swatch-colour";
    colour.style.backgroundColor = hex;
    colour.setAttribute("role", "img");
    colour.setAttribute("aria-label", name + " colour " + hex);
    const label = document.createElement("span");
    label.className = "swatch-name";
    label.textContent = name;
    const code = document.createElement("span");
    code.className = "swatch-hex";
    code.textContent = hex;
    swatch.append(colour, label, code);
    return swatch;
  }

  function renderCard({ id, index, title, badge, description, colours, wide = false }) {
    const card = document.createElement("article");
    card.className = "result-card" + (wide ? " foundation-card" : "");
    card.id = id;
    const head = document.createElement("div");
    head.className = "result-card-head";
    const titleWrap = document.createElement("div");
    const kicker = document.createElement("span");
    kicker.className = "result-kicker";
    kicker.textContent = String(index).padStart(2, "0") + " / ROUTINE";
    const heading = document.createElement("h3");
    heading.textContent = title;
    titleWrap.append(kicker, heading);
    const badgeEl = document.createElement("span");
    badgeEl.className = "result-badge";
    badgeEl.textContent = badge;
    head.append(titleWrap, badgeEl);
    const copy = document.createElement("p");
    copy.className = "result-description";
    copy.textContent = description;
    const swatches = document.createElement("div");
    swatches.className = "swatches";
    colours.forEach((entry) => swatches.append(cardSwatch(entry.name, entry.hex)));
    card.append(head, copy, swatches);
    return card;
  }

  function buildPalette() {
    const d = currentProfile();
    const p = d.profile;
    const favouriteHue = d.favourite.h;
    const personalHue = blendHue(p.guideHue, favouriteHue, .7);
    const output = [];

    const nailFinish = valueOf("nail-finish");
    const nailSat = nailFinish === "shimmer" ? 58 : nailFinish === "gloss" ? 76 : 66;
    const nailLight = nailFinish === "shimmer" ? 53 : nailFinish === "gloss" ? 46 : 43;
    output.push({
      index: 1, id: "nail-card", title: "Nail polish", badge: nailFinish,
      description: "Your favourite hue leads. The supporting shades shift its depth so you can choose a manicure that feels tonal, glossy or more dramatic.",
      colours: [
        { name: "Signature shade", hex: hslToHex(personalHue, nailSat, nailLight) },
        { name: "Lighter variation", hex: hslToHex(personalHue, Math.max(25, nailSat - 16), Math.min(78, nailLight + 24)) },
        { name: "Deep accent", hex: hslToHex(personalHue, Math.min(88, nailSat + 8), Math.max(19, nailLight - 20)) }
      ]
    });

    const shine = valueOf("highlight-finish");
    const highlightHue = d.kind === "cool" ? 325 : d.kind === "olive" ? 43 : d.kind === "warm" ? 42 : 38;
    const highlightSat = shine === "metal" ? 63 : shine === "champagne" ? 42 : 25;
    const highlightLight = shine === "metal" ? 70 : shine === "champagne" ? 80 : 87;
    output.push({
      index: 2, id: "highlight-card", title: "Highlighter", badge: shine,
      description: d.kind === "cool"
        ? "Try pearl, rose-pearl or cool champagne. Keep the reflect slightly pink or silvery rather than strongly yellow."
        : d.kind === "warm"
          ? "Try soft gold, peach-champagne or warm champagne. A golden reflect can echo the warmth in your undertone."
          : d.kind === "olive"
            ? "Try golden champagne or pale bronze. A muted gold can complement olive without turning overly orange."
            : "Try balanced champagne, soft pearl or a light rose-gold. Neutral undertones can move comfortably between warm and cool reflects.",
      colours: [
        { name: p.highlight[0], hex: hslToHex(blendHue(highlightHue, favouriteHue, .12), highlightSat, highlightLight) },
        { name: p.highlight[1], hex: hslToHex(blendHue(highlightHue + 13, favouriteHue, .08), Math.max(12, highlightSat - 13), Math.min(93, highlightLight + 4)) },
        { name: "Your hue · glow", hex: hslToHex(favouriteHue, Math.min(55, highlightSat), Math.max(73, highlightLight - 1)) }
      ]
    });

    const blushLevel = valueOf("blush-level");
    const blushS = blushLevel === "bold" ? 77 : blushLevel === "medium" ? 58 : 40;
    const blushHue = blendHue(p.blushHue, favouriteHue, .18);
    output.push({
      index: 3, id: "blush-card", title: "Blush", badge: blushLevel,
      description: d.kind === "cool"
        ? "Rose, mauve and berry tones are a cool starting point. Build the colour gradually for a soft flush or a more vivid cheek."
        : d.kind === "warm"
          ? "Peach, apricot and coral give a warm, sunlit flush. Choose a softer peach for everyday or build toward coral."
          : d.kind === "olive"
            ? "Dusty rose, muted berry and soft terracotta can bring colour back without fighting an olive cast."
            : "Pinky-peach, dusty rose and balanced rose shades are easy starting points; adjust the depth to your preferred contrast.",
      colours: [
        { name: "Soft flush", hex: hslToHex(blushHue, Math.max(22, blushS - 19), 72) },
        { name: "Main blush", hex: hslToHex(blushHue, blushS, 57) },
        { name: "Deeper flush", hex: hslToHex(blushHue, Math.min(86, blushS + 7), 43) }
      ]
    });

    const shadowStyle = valueOf("shadow-style");
    const shadowDepth = shadowStyle === "smoky" ? 26 : shadowStyle === "defined" ? 40 : 56;
    const shadowHue = blendHue(p.eyeHue, favouriteHue, .22);
    output.push({
      index: 4, id: "shadow-card", title: "Eyeshadow", badge: shadowStyle,
      description: d.kind === "cool"
        ? "Start with taupe, mauve, plum and cool brown. Your favourite hue works as a lid or outer-corner accent."
        : d.kind === "warm"
          ? "Start with bronze, copper, caramel and warm brown. Add your favourite hue as a soft wash or a deeper outer-corner accent."
          : d.kind === "olive"
            ? "Gold, bronze, rich brown and plum make a useful base. A jewel-toned favourite shade can add contrast."
            : "Try rose-brown, taupe and balanced bronze, then use your chosen hue as the statement shade.",
      colours: [
        { name: "Transition", hex: hslToHex(shadowHue, 34, shadowStyle === "wash" ? 69 : 54) },
        { name: "Lid / accent", hex: hslToHex(favouriteHue, 57, shadowDepth + 19) },
        { name: "Outer-corner depth", hex: hslToHex(blendHue(shadowHue, 8, .18), 42, shadowDepth) }
      ]
    });

    const wingStyle = valueOf("wing-style");
    const wingHex = wingStyle === "colour"
      ? hslToHex(favouriteHue, 75, 29)
      : wingStyle === "tonal"
        ? hslToHex(personalHue, 34, 28)
        : p.wing;
    output.push({
      index: 5, id: "wing-card", title: "Winged liner", badge: wingStyle,
      description: wingStyle === "classic"
        ? "A deep espresso, soft black or inky brown keeps the wing crisp and lets the rest of the palette carry the colour."
        : wingStyle === "tonal"
          ? "A softened, undertone-led deep shade gives a gentler wing while keeping definition at the lash line."
          : "Use a deep version of your favourite hue for a coordinated statement wing. Keep the line close to the lashes for a wearable version.",
      colours: [
        { name: wingStyle === "classic" ? "Classic wing" : wingStyle === "tonal" ? "Tonal wing" : "Colour wing", hex: wingHex },
        { name: "Soft alternative", hex: hslToHex(blendHue(p.guideHue, favouriteHue, .25), 27, 24) },
        { name: "Deepest definition", hex: "#17131B" }
      ]
    });

    const lipDirection = valueOf("lip-direction");
    const chosenLipHue = lipDirection === "rosy" ? 337 : lipDirection === "peach" ? 25 : p.lipHue;
    const lipHue = blendHue(chosenLipHue, favouriteHue, .12);
    output.push({
      index: 6, id: "lip-card", title: "Nude lips", badge: lipDirection,
      description: d.kind === "cool"
        ? "Look for pink-beige, mauve-nude or cool rose-brown. A nude with a rosy cast may feel more balanced than a yellow beige."
        : d.kind === "warm"
          ? "Look for peach-beige, honey, caramel or warm rose-brown. Keep enough warmth in the nude so it does not read as ashy."
          : d.kind === "olive"
            ? "Try rose-brown, muted terracotta and neutral taupe. Avoid assuming that a very pink or very orange beige will be the best nude."
            : "Try balanced pink-beige, rosy brown or soft neutral caramel. Your natural lip pigment will affect how the shade reads.",
      colours: [
        { name: "Soft nude", hex: hslToHex(lipHue, 28, 73) },
        { name: "Everyday nude", hex: hslToHex(lipHue, 37, 57) },
        { name: "Nude liner", hex: hslToHex(lipHue, 40, 40) }
      ]
    });

    const foundationFinish = valueOf("foundation-finish");
    const depthHex = d.depth.toUpperCase();
    const depthLabel = d.depthHsl.l < 25 ? "deep" : d.depthHsl.l < 42 ? "tan / deep" : d.depthHsl.l < 60 ? "medium" : d.depthHsl.l < 76 ? "light / medium" : "fair / light";
    output.push({
      index: 7, id: "foundation-card", title: "Foundation", badge: foundationFinish,
      description: "Depth reference: " + depthLabel + " range (estimated from the selected sample). Look for " + p.foundation + " undertone descriptions, then compare actual shades on your jawline. This is not a brand shade-number prediction.",
      wide: true,
      colours: [
        { name: "Your depth sample", hex: depthHex },
        { name: "One step lighter", hex: hslToHex(d.depthHsl.h, d.depthHsl.s, Math.min(94, d.depthHsl.l + 7)) },
        { name: "One step deeper", hex: hslToHex(d.depthHsl.h, d.depthHsl.s, Math.max(7, d.depthHsl.l - 7)) }
      ]
    });

    return { d, output };
  }

  function render() {
    const { d, output } = buildPalette();
    $("#undertone-hex").textContent = d.undertoneHex.toUpperCase();
    $("#favourite-hex").textContent = d.favouriteHex.toUpperCase();
    $("#depth-hex").textContent = d.depth.toUpperCase();
    $("#undertone-summary").textContent = "Your swatch reads as " + d.profile.label.toLowerCase() + " (" + d.profile.detail + "). The selected favourite hue is blended into your personal nail, eye and accent palette.";
    const grid = $("#results-grid");
    grid.replaceChildren();
    output.forEach((item) => grid.append(renderCard(item)));
  }

  function reset() {
    $("#undertone-colour").value = defaults.undertone;
    $("#favourite-colour").value = defaults.favourite;
    $("#skin-depth").value = defaults.depth;
    $("#undertone-type").value = "auto";
    $("#nail-finish").value = "cream";
    $("#highlight-finish").value = "soft";
    $("#blush-level").value = "soft";
    $("#shadow-style").value = "wash";
    $("#wing-style").value = "classic";
    $("#lip-direction").value = "balanced";
    $("#foundation-finish").value = "natural";
    render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("#sec-profile input, #sec-profile select").forEach((control) => {
      control.addEventListener("input", render);
      control.addEventListener("change", render);
    });
    $("#reset-profile").addEventListener("click", reset);
    render();
  });
})();
