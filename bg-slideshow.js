/* ============================================================
   bg-slideshow.js
   Full-bleed outdoor background. Crossfades + slow Ken Burns zoom
   between high-res photos every 15 seconds.

   Swap the IMAGES list to change scenery. A dark gradient backdrop
   (.bg-backdrop) sits on top so the interface stays legible.
   ============================================================ */

(() => {
  const IMAGES = [
    "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=2400&q=80", // mountain lake
    "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=2400&q=80", // alpine sunrise
    "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=2400&q=80", // forest trail
    "https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&w=2400&q=80", // kayak / river
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=2400&q=80", // misty peaks
    "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=2400&q=80", // pine forest
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2400&q=80"  // valley fog
  ];

  const INTERVAL_MS = 15000;

  const root = document.getElementById("bgSlideshow");
  if (!root) return;

  const slides = IMAGES.map((url, i) => {
    const slide = document.createElement("div");
    slide.className = "bg-slide";
    slide.style.backgroundImage = `url("${url}")`;
    if (i === 0) slide.classList.add("active");
    root.appendChild(slide);
    const img = new Image();
    img.src = url; // preload for a clean crossfade
    return slide;
  });

  if (slides.length <= 1) return;

  let index = 0;
  setInterval(() => {
    const current = slides[index];
    index = (index + 1) % slides.length;
    const next = slides[index];
    next.classList.remove("active");
    void next.offsetWidth; // force reflow so the Ken Burns zoom replays
    current.classList.remove("active");
    next.classList.add("active");
  }, INTERVAL_MS);
})();
