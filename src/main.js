import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/familjen-grotesk/400.css';
import '@fontsource/familjen-grotesk/500.css';
import '@fontsource/familjen-grotesk/600.css';
import '@fontsource/dancing-script/600.css';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { angleToPoint, createTracker } from './tracking.js';
import './style.css';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvases = [...document.querySelectorAll('.portrait-canvas')];
const loader = document.querySelector('.page-loader');
const cursor = document.querySelector('.custom-cursor');
const trackers = [];
let backgroundColor = '#F02904';
let pointer = { x: innerWidth * 0.5, y: innerHeight * 0.45, moved: false };
let autonomousAngle = 270;
let lastTickTime = 0;
let lastScrollY = window.scrollY;

async function loadFrames() {
  const response = await fetch('/frames.json');
  if (!response.ok) throw new Error(`Could not load frames.json (${response.status})`);
  const manifest = await response.json();
  backgroundColor = manifest.background;
  document.documentElement.style.setProperty('--wall', backgroundColor);
  document.querySelector('meta[name="theme-color"]').content = backgroundColor;
  const decoded = await Promise.all(manifest.frames.map(async (frame) => {
    const image = new Image();
    image.decoding = 'async';
    image.src = `/${frame.file}`;
    await image.decode();
    return { ...frame, image };
  }));
  const center = new Image();
  center.decoding = 'async';
  center.src = '/center.webp';
  await center.decode();
  return { decoded, center };
}

function resizeCanvas(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function drawCover(context, image, canvas, zoom = 1, shiftX = 0, shiftY = 0) {
  const width = canvas.width;
  const height = canvas.height;
  const scale = Math.max(width / image.width, height / image.height) * zoom;
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const x = (width - drawWidth) / 2 + shiftX * width;
  const y = (height - drawHeight) / 2 + shiftY * height;
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, width, height);
  context.drawImage(image, x, y, drawWidth, drawHeight);
}

function setPointer(event) {
  pointer = { x: event.clientX, y: event.clientY, moved: true };
}

function initTracking({ decoded, center }) {
  for (const canvas of canvases) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D is not available in this browser.');
    trackers.push({ canvas, context, tracker: createTracker(decoded), center });
  }

  document.addEventListener('pointermove', setPointer, { passive: true });
  window.addEventListener('resize', () => trackers.forEach(({ canvas }) => resizeCanvas(canvas)));

  function render(now) {
    const delta = lastTickTime ? Math.min((now - lastTickTime) / 1000, 1 / 20) : 1 / 60;
    lastTickTime = now;
    const heroRect = document.querySelector('.hero').getBoundingClientRect();
    const heroActive = heroRect.bottom > 0 && heroRect.top < innerHeight;
    const isScrollingDown = window.scrollY > lastScrollY;
    lastScrollY = window.scrollY;

    if (!pointer.moved && !reducedMotion) {
      autonomousAngle = (autonomousAngle + 10 * delta) % 360;
    }

    for (const entry of trackers) {
      const { canvas, context, tracker } = entry;
      resizeCanvas(canvas);
      const rect = canvas.getBoundingClientRect();
      const faceX = rect.left + rect.width * 0.51;
      const faceY = rect.top + rect.height * 0.39;
      const dx = pointer.x - faceX;
      const dy = pointer.y - faceY;
      const closeToFace = Math.hypot(dx, dy) < Math.min(innerWidth, innerHeight) * 0.12;
      let nextAngle = pointer.moved ? angleToPoint(faceX, faceY, pointer.x, pointer.y) : autonomousAngle;
      if (heroActive && isScrollingDown) nextAngle = 90;
      tracker.setTarget(nextAngle);
      const frame = reducedMotion || closeToFace ? { image: center } : tracker.tick(delta);

      const isContact = canvas.classList.contains('contact-canvas');
      const zoom = isContact ? 1.5 : 1;
      const shiftX = isContact ? 0.04 : 0.025;
      const shiftY = isContact ? -0.02 : 0;
      drawCover(context, frame.image, canvas, zoom, shiftX, shiftY);
    }
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}

function initCursor() {
  let ringX = innerWidth / 2;
  let ringY = innerHeight / 2;
  let dotX = ringX;
  let dotY = ringY;
  window.addEventListener('pointermove', (event) => {
    dotX = event.clientX;
    dotY = event.clientY;
  }, { passive: true });
  function update() {
    ringX += (dotX - ringX) * 0.18;
    ringY += (dotY - ringY) * 0.18;
    cursor.style.setProperty('--cursor-x', `${dotX}px`);
    cursor.style.setProperty('--cursor-y', `${dotY}px`);
    cursor.style.setProperty('--ring-x', `${ringX}px`);
    cursor.style.setProperty('--ring-y', `${ringY}px`);
    requestAnimationFrame(update);
  }
  document.addEventListener('pointerover', (event) => {
    cursor.classList.toggle('is-over-link', Boolean(event.target.closest('a, button')));
  });
  update();
}

function initAnimations() {
  const lenis = reducedMotion ? null : new Lenis({
    duration: 1.15,
    smoothWheel: true,
    wheelMultiplier: 0.9,
  });
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  if (!reducedMotion) {
    ScrollTrigger.create({
      trigger: '.about-panel',
      start: 'top top',
      end: '+=75%',
      pin: true,
    });
    gsap.utils.toArray('.statement-word').forEach((word, index) => {
      gsap.to(word, {
        color: '#2A1C15',
        ease: 'none',
        scrollTrigger: {
          trigger: '.about-panel',
          start: `${8 + index * 6}% top`,
          end: `${32 + index * 6}% top`,
          scrub: true,
        },
      });
    });

    gsap.utils.toArray('.skill-row-left').forEach((row) => {
      gsap.fromTo(row, { xPercent: -9 }, {
        xPercent: 4,
        ease: 'none',
        scrollTrigger: { trigger: '.skills-section', start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });
    gsap.utils.toArray('.skill-row-right').forEach((row) => {
      gsap.fromTo(row, { xPercent: 7 }, {
        xPercent: -4,
        ease: 'none',
        scrollTrigger: { trigger: '.skills-section', start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    const workTrack = document.querySelector('.work-track');
    gsap.to(workTrack, {
      x: () => -(workTrack.scrollWidth - innerWidth),
      ease: 'none',
      scrollTrigger: {
        trigger: '.work-section',
        start: 'top top',
        end: () => `+=${workTrack.scrollWidth - innerWidth}`,
        scrub: 0.7,
        pin: true,
        invalidateOnRefresh: true,
      },
    });

    gsap.fromTo('.timeline-line', { scaleY: 0, transformOrigin: 'top' }, {
      scaleY: 1,
      ease: 'none',
      scrollTrigger: { trigger: '.timeline', start: 'top 72%', end: 'bottom 52%', scrub: true },
    });
    gsap.utils.toArray('.timeline-row').forEach((row, index) => {
      gsap.from(row, {
        x: index % 2 ? 42 : -42,
        opacity: 0,
        scrollTrigger: { trigger: row, start: 'top 80%', end: 'top 54%', scrub: 0.6 },
      });
    });
    gsap.from('.contact-portrait', {
      scale: 0.76,
      rotate: -9,
      opacity: 0,
      ease: 'back.out(1.7)',
      scrollTrigger: { trigger: '.contact-section', start: 'top 62%', once: true },
    });
  } else {
    document.documentElement.classList.add('reduced-motion');
  }

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

async function start() {
  try {
    const imageAssets = await loadFrames();
    initTracking(imageAssets);
    initCursor();
    initAnimations();
    loader.classList.add('is-hidden');
  } catch (error) {
    loader.classList.add('is-error');
    loader.querySelector('.loader-copy').textContent = `Portrait frames could not load: ${error.message}`;
    console.error(error);
  }
}

start();
