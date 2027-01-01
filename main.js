/* NEXUS marketing site — motion runtime and the "build" scene.
   Motion kits: split-text-hero, scroll-3d-product, pinned-scroll, text-reveal, magnetic-cursor.
   One frame loop drives Lenis and the WebGL render. Scroll drives every animated value,
   so scrolling up is the exact inverse of scrolling down. */

import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import Lenis from "lenis";
import * as THREE from "three";

document.documentElement.classList.add("js");
window.__nexusLoads = (window.__nexusLoads || 0) + 1;

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasFinePointer = window.matchMedia("(pointer: fine)").matches;
const isMobile = window.matchMedia("(max-width: 760px)").matches;
const isLowPower = (navigator.hardwareConcurrency || 8) <= 4;

if (prefersReducedMotion) document.documentElement.classList.add("reduced");

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ *
 * Scroll driver — Lenis for the wheel, native touch scrolling kept.
 * ------------------------------------------------------------------ */

let lenis = null;
if (!prefersReducedMotion) {
  lenis = new Lenis({
    duration: 1.05,
    lerp: 0.1,
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 1.4
  });
  lenis.on("scroll", ScrollTrigger.update);
}

/* ------------------------------------------------------------------ *
 * The build scene — scattered intent resolving into a page wireframe.
 * ------------------------------------------------------------------ */

const COLORS = { from: 0x4c8dff, to: 0x8ce0ff, line: 0x4c8dff };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* The wireframe of a finished page: header bar, hero block, three body
   columns, footer bar. Each panel is a rectangle in a slightly tilted plane. */
const PANELS = [
  { x: 0.0, y: 1.95, w: 4.4, h: 0.34, z: 0.0 },
  { x: 0.0, y: 0.6, w: 4.4, h: 1.5, z: -0.18 },
  { x: -1.46, y: -0.95, w: 1.28, h: 1.5, z: 0.12 },
  { x: 0.0, y: -0.95, w: 1.28, h: 1.5, z: -0.06 },
  { x: 1.46, y: -0.95, w: 1.28, h: 1.5, z: 0.18 },
  { x: 0.0, y: -2.05, w: 4.4, h: 0.34, z: 0.0 }
];

function panelCorners(p) {
  const hw = p.w / 2;
  const hh = p.h / 2;
  return [
    new THREE.Vector3(p.x - hw, p.y - hh, p.z),
    new THREE.Vector3(p.x + hw, p.y - hh, p.z),
    new THREE.Vector3(p.x + hw, p.y + hh, p.z),
    new THREE.Vector3(p.x - hw, p.y + hh, p.z)
  ];
}

/* Probe for WebGL before three.js touches a canvas. Constructing the renderer
   directly in a blocked environment logs a console error; probing first lets
   the page fall back to the poster without any console noise. */
function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  } catch (err) {
    return false;
  }
}

function buildScene() {
  const canvas = document.querySelector("[data-webgl]");
  if (!canvas) return null;

  /* No-WebGL path: keep the page, show the static poster instead. */
  if (!webglAvailable()) {
    canvas.hidden = true;
    const fallback = document.querySelector("[data-webgl-fallback]");
    if (fallback) fallback.removeAttribute("hidden");
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      alpha: true,
      powerPreference: "high-performance"
    });
  } catch (err) {
    canvas.hidden = true;
    const fallback = document.querySelector("[data-webgl-fallback]");
    if (fallback) fallback.removeAttribute("hidden");
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.6, 8.4);

  const group = new THREE.Group();
  scene.add(group);

  const rand = mulberry32(20261212);
  const samplesPerEdge = isMobile ? 11 : 24;

  const corners = [];
  const edgePoints = [];
  for (const panel of PANELS) {
    const c = panelCorners(panel);
    corners.push(...c);
    for (let e = 0; e < 4; e++) {
      const a = c[e];
      const b = c[(e + 1) % 4];
      for (let s = 0; s < samplesPerEdge; s++) {
        const t = s / (samplesPerEdge - 1);
        edgePoints.push(new THREE.Vector3().lerpVectors(a, b, t));
      }
    }
  }

  const targets = edgePoints.concat(corners);
  const count = targets.length;

  const positions = new Float32Array(count * 3);
  const aTarget = new Float32Array(count * 3);
  const aScatter = new Float32Array(count * 3);
  const aDelay = new Float32Array(count);

  targets.forEach((target, i) => {
    // Scattered intent: a shell of fragments waiting for a plan.
    const radius = 2.9 + rand() * 2.6;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    aScatter[i * 3 + 0] = radius * Math.sin(phi) * Math.cos(theta);
    aScatter[i * 3 + 1] = radius * Math.cos(phi) * 0.72;
    aScatter[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 1.2;

    aTarget[i * 3 + 0] = target.x;
    aTarget[i * 3 + 1] = target.y;
    aTarget[i * 3 + 2] = target.z;

    aDelay[i] = rand();
    positions[i * 3 + 0] = aScatter[i * 3 + 0];
    positions[i * 3 + 1] = aScatter[i * 3 + 1];
    positions[i * 3 + 2] = aScatter[i * 3 + 2];
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aTarget", new THREE.BufferAttribute(aTarget, 3));
  geometry.setAttribute("aScatter", new THREE.BufferAttribute(aScatter, 3));
  geometry.setAttribute("aDelay", new THREE.BufferAttribute(aDelay, 1));

  const pointMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(COLORS.from) },
      uColorB: { value: new THREE.Color(COLORS.to) }
    },
    vertexShader: `
      attribute vec3 aTarget;
      attribute vec3 aScatter;
      attribute float aDelay;
      uniform float uProgress;
      uniform float uTime;
      varying float vAlpha;
      varying float vMix;
      void main() {
        float t = clamp((uProgress - aDelay * 0.30) / 0.40, 0.0, 1.0);
        t = 1.0 - pow(1.0 - t, 3.0);
        float ang = (1.0 - t) * (1.8 + aDelay * 2.4);
        float c = cos(ang), s = sin(ang);
        vec3 from = aScatter;
        vec3 swirled = vec3(from.x * c - from.z * s, from.y, from.x * s + from.z * c);
        vec3 pos = mix(swirled, aTarget, t);
        pos.y += sin(uTime * 0.5 + aDelay * 6.2831) * 0.02 * (1.0 - t);
        vMix = t;
        vAlpha = (0.05 + 0.45 * t) * (0.45 + 0.55 * aDelay + 0.2 * t);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.9 + 2.2 * t) * (13.0 / max(-mv.z, 0.001));
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vAlpha;
      varying float vMix;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.12, d) * vAlpha;
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geometry, pointMaterial);
  group.add(points);

  /* The structure itself: the page outline drawn in as the build locks. */
  const linePositions = [];
  for (const panel of PANELS) {
    const c = panelCorners(panel);
    for (let e = 0; e < 4; e++) {
      const a = c[e];
      const b = c[(e + 1) % 4];
      linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
  const lineMaterial = new THREE.LineBasicMaterial({
    color: COLORS.line,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
  group.add(lines);

  const state = { progress: 0, pointerX: 0, pointerY: 0, targetX: 0, targetY: 0 };

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const wide = width >= 900;
    group.scale.setScalar(wide ? 0.68 : 0.42);
    group.position.set(wide ? -2.2 : 0, wide ? 0.3 : 1.0, 0);
    state.wide = wide;
  }
  resize();
  window.addEventListener("resize", resize);

  if (!prefersReducedMotion) {
    gsap.to(state, {
      progress: 1,
      ease: "none",
      scrollTrigger: {
        trigger: "[data-3d-stage]",
        /* The stage is exactly one viewport tall, so "top top" and "bottom
           bottom" would resolve to the same offset and leave the trigger
           with no length. Enter/exit gives the choreography a full screen
           and a half of scroll, with the scene centred at progress ~0.58. */
        start: "top bottom",
        end: "bottom top",
        scrub: 1,
        invalidateOnRefresh: true
      }
    });
  } else {
    // Reduced motion: one composed, static frame — structure already locked.
    state.progress = 0.82;
  }

  if (hasFinePointer && !prefersReducedMotion) {
    window.addEventListener("pointermove", (event) => {
      state.targetX = (event.clientX / window.innerWidth) * 2 - 1;
      state.targetY = (event.clientY / window.innerHeight) * 2 - 1;
    });
  }

  let visible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => { visible = entries[0].isIntersecting; },
      { threshold: 0.05 }
    ).observe(canvas);
  }

  function render(time) {
    const p = state.progress;
    const angle = p * 0.8;
    const base = state.wide ? 8.4 : 10.4;
    const radius = base - p * 1.1;
    camera.position.set(Math.sin(angle) * radius, 0.5 + p * 0.7, Math.cos(angle) * radius);
    camera.lookAt(0, -0.05, 0);

    state.pointerX += (state.targetX - state.pointerX) * 0.06;
    state.pointerY += (state.targetY - state.pointerY) * 0.06;
    group.rotation.y = state.pointerX * 0.16;
    group.rotation.x = state.pointerY * 0.1;

    pointMaterial.uniforms.uProgress.value = p;
    pointMaterial.uniforms.uTime.value = time || 0;
    lineMaterial.opacity = Math.max(0, Math.min(1, (p - 0.18) / 0.32)) * 0.5;

    renderer.render(scene, camera);
  }

  function dispose() {
    geometry.dispose();
    lineGeometry.dispose();
    pointMaterial.dispose();
    lineMaterial.dispose();
    renderer.dispose();
  }

  return { renderer, render, dispose, state, camera, group };
}

const scene = buildScene();

/* Test hook — lets QA read the scene state without scraping the DOM. */
window.__nexusSite = {
  gsap,
  lenis,
  scene: scene ? { state: scene.state, camera: scene.camera, group: scene.group, renderer: scene.renderer } : null,
  progress: () => (scene ? scene.state.progress : null),
  tier: isMobile ? "mobile" : isLowPower ? "low" : "high",
  tweens: () => {
    const span = document.querySelector("[data-split] .word > span");
    if (!span) return [];
    return gsap.getTweensOf(span).map((t) => ({
      progress: t.progress(),
      paused: t.paused(),
      startTime: t.startTime(),
      duration: t.duration(),
      parentPaused: t.parent ? t.parent.paused() : null,
      vars: { yPercent: t.vars.yPercent, duration: t.vars.duration }
    }));
  },
  clock: () => ({
    ticker: gsap.ticker.time,
    global: gsap.globalTimeline.time(),
    paused: gsap.globalTimeline.paused(),
    frameRate: Math.round(gsap.ticker.frameRate)
  })
};

/* ------------------------------------------------------------------ *
 * Motion kits
 * ------------------------------------------------------------------ */

/* ---- split-text-hero ---- */

const heroTitle = document.querySelector("[data-split]");
if (heroTitle) {
  const words = heroTitle.textContent.trim().split(/\s+/);
  heroTitle.innerHTML = words
    .map((w) => '<span class="word"><span>' + w + "</span></span>")
    .join(" ");
  if (!prefersReducedMotion) {
    gsap.from(heroTitle.querySelectorAll(".word > span"), {
      yPercent: 110,
      duration: 1.25,
      ease: "expo.out",
      stagger: 0.045
    });
  }
}

if (!prefersReducedMotion) {
  gsap.from("[data-hero-eyebrow]", {
    y: 18,
    autoAlpha: 0,
    duration: 0.9,
    ease: "power3.out",
    stagger: 0.08,
    delay: 0.1
  });

  gsap.to("[data-hero-media]", {
    scale: 0.94,
    yPercent: -5,
    ease: "none",
    scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true }
  });
}

/* ---- pinned-scroll ---- */

if (!prefersReducedMotion) {
  const pinSections = gsap.utils.toArray("[data-pin]");
  pinSections.forEach((section) => {
    const panels = section.querySelectorAll("[data-panel]");
    const rail = section.querySelector("[data-progress]");
    const span = function () { return "+=" + panels.length * 90 + "%"; };
    const timeline = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: "top top",
        end: span,
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true
      }
    });
    panels.forEach((panel, index) => {
      timeline
        .fromTo(
          panel,
          { autoAlpha: 0, y: 60, filter: "blur(8px)" },
          { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 1, ease: "power2.out" },
          index
        )
        .to(panel, { autoAlpha: 0, y: -60, filter: "blur(8px)", duration: 1, ease: "power2.in" }, index + 0.85);
    });
    if (rail) {
      gsap.to(rail, {
        scaleY: 1,
        ease: "none",
        scrollTrigger: { trigger: section, start: "top top", end: span, scrub: true }
      });
    }
  });
}

/* ---- text-reveal ---- */

if (!prefersReducedMotion) {
  gsap.utils.toArray("[data-reveal]").forEach(function (el) {
    gsap.from(el, {
      yPercent: 115,
      duration: 1.05,
      ease: "expo.out",
      delay: parseFloat(el.dataset.revealDelay || "0"),
      scrollTrigger: { trigger: el, start: "top 88%" }
    });
  });
}

/* ---- counters ---- */

function formatStat(el, value) {
  const min = parseFloat(el.dataset.count || "0");
  const max = parseFloat(el.dataset.countMax || "");
  const suffix = el.dataset.suffix || "";
  if (!Number.isNaN(max)) {
    return min.toFixed(1) + "–" + max.toFixed(1) + suffix;
  }
  const decimals = String(el.dataset.count).includes(".") ? 1 : 0;
  return value.toFixed(decimals) + suffix;
}

gsap.utils.toArray("[data-count]").forEach(function (el) {
  const final = parseFloat(el.dataset.count || "0");
  const max = parseFloat(el.dataset.countMax || "");
  if (prefersReducedMotion) {
    el.textContent = formatStat(el, final);
    return;
  }
  const proxy = { v: 0 };
  el.textContent = formatStat(el, 0);
  gsap.to(proxy, {
    v: max || final,
    duration: 1.4,
    ease: "power2.out",
    scrollTrigger: { trigger: el, start: "top 92%" },
    onUpdate() {
      if (!Number.isNaN(max)) {
        const t = proxy.v / max;
        el.textContent = formatStat(el, 0).replace(/^[\d.]+/, (final * t).toFixed(1)).replace(/–[\d.]+/, "–" + (max * t).toFixed(1));
      } else {
        el.textContent = formatStat(el, proxy.v);
      }
    }
  });
});

/* ---- magnetic-cursor ---- */

if (hasFinePointer && !prefersReducedMotion) {
  const cursor = document.querySelector("[data-cursor]");
  if (cursor) {
    const moveX = gsap.quickTo(cursor, "x", { duration: 0.32, ease: "power3" });
    const moveY = gsap.quickTo(cursor, "y", { duration: 0.32, ease: "power3" });
    window.addEventListener("pointermove", function (event) {
      moveX(event.clientX);
      moveY(event.clientY);
    });
  }
  gsap.utils.toArray("[data-magnetic]").forEach(function (el) {
    const label = el.querySelector(".magnetic__label") || el;
    const quickX = gsap.quickTo(label, "x", { duration: 0.4, ease: "power3" });
    const quickY = gsap.quickTo(label, "y", { duration: 0.4, ease: "power3" });
    el.addEventListener("pointermove", function (event) {
      const rect = el.getBoundingClientRect();
      quickX((event.clientX - rect.left - rect.width / 2) * 0.32);
      quickY((event.clientY - rect.top - rect.height / 2) * 0.32);
    });
    el.addEventListener("pointerleave", function () {
      quickX(0);
      quickY(0);
    });
  });
}

/* ---- nav state ---- */

const nav = document.querySelector("[data-nav]");
if (nav) {
  const onScroll = () => nav.setAttribute("data-stuck", window.scrollY > 12 ? "true" : "false");
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}

/* ------------------------------------------------------------------ *
 * One frame loop: Lenis, the WebGL render and the ticker share it.
 * ------------------------------------------------------------------ */

let lastTick = performance.now();
gsap.ticker.add((time) => {
  lastTick = performance.now();
  if (lenis) lenis.raf(time);
  if (scene && scene.state.visible !== false) scene.render(time * 0.001);
});

// Safety net: if the browser throttles rAF (background tab, low power mode),
// the page must never become unscrollable.
setInterval(() => {
  if (performance.now() - lastTick > 400 && lenis) lenis.raf(performance.now());
}, 250);

/* The poster stays up until the scene has drawn its first real frame. */
if (scene) {
  const fallback = document.querySelector("[data-webgl-fallback]");
  let frames = 0;
  const hidePoster = gsap.ticker.add(() => {
    frames += 1;
    if (frames > 2 && fallback) {
      gsap.to(fallback, { autoAlpha: 0, duration: 0.6, ease: "power2.out", onComplete: () => fallback.setAttribute("hidden", "hidden") });
      gsap.ticker.remove(hidePoster);
    }
  });
}

window.addEventListener("load", () => {
  ScrollTrigger.refresh();
  requestAnimationFrame(() => ScrollTrigger.refresh());
});

window.addEventListener("pagehide", () => {
  if (scene) scene.dispose();
});
