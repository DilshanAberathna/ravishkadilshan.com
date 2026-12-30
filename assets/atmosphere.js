(() => {
  const menu = document.querySelector(".nav-menu");
  const nav = document.querySelector(".portfolio-nav");
  menu.hidden = false;
  const setMenu = (open) => menu.setAttribute("aria-expanded", String(open));
  menu.addEventListener("click", () =>
    setMenu(menu.getAttribute("aria-expanded") !== "true"),
  );
  nav.addEventListener("click", () => setMenu(false));
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      menu.getAttribute("aria-expanded") === "true"
    ) {
      setMenu(false);
      menu.focus();
    }
  });

  // Draw expanding curls only while a pointer wake is visible.
  const canvas = document.querySelector(".atmosphere");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clouds = [];
  let frame = 0;
  let previous = null;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    clouds.length = 0;
    previous = null;
    canvas.width = Math.ceil(innerWidth / 2);
    canvas.height = Math.ceil(innerHeight / 2);
  }
  function draw(now) {
    frame = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    while (clouds.length && now - clouds[0].time > 1050) clouds.shift();
    for (const cloud of clouds) {
      const age = Math.max(0, (now - cloud.time) / 1050);
      const curl = cloud.angle + cloud.turn * age * 2.8;
      const x = cloud.x + Math.cos(curl) * age * 24;
      const y = cloud.y + Math.sin(curl) * age * 24;
      const radius = 15 + age * 37;
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, "rgba(51,75,245," + 0.24 * (1 - age) + ")");
      glow.addColorStop(0.45, "rgba(25,43,194," + 0.17 * (1 - age) + ")");
      glow.addColorStop(1, "transparent");
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(curl);
      ctx.scale(1.6, 0.78);
      ctx.fillStyle = glow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
    if (clouds.length) frame = requestAnimationFrame(draw);
  }
  function emit(event) {
    if (
      document.hidden ||
      reduced.matches ||
      document.querySelector("dialog[open]")
    )
      return;
    const time = performance.now();
    if (previous && time - previous.time < 18) return;
    const x = event.clientX / 2,
      y = event.clientY / 2;
    const angle = previous ? Math.atan2(y - previous.y, x - previous.x) : 0;
    previous = { x, y, time };
    clouds.push({ x, y, time, angle, turn: Math.sin(time / 230) });
    if (clouds.length > 48) clouds.shift();
    if (!frame) frame = requestAnimationFrame(draw);
  }
  reset();
  window.addEventListener("resize", reset);
  reduced.addEventListener("change", reset);
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("pointermove", emit, { passive: true });
  window.addEventListener("pointerdown", emit, { passive: true });
})();
