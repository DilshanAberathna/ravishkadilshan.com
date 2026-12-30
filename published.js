function appendMedia(container, attachments = []) {
  if (!attachments.length) return;
  const gallery = document.createElement("div");
  gallery.className = "entry-media";
  for (const file of attachments) {
    const url = "/media/" + encodeURIComponent(file.id);
    let element;
    if (/\.(jpg|jpeg|png|webp|gif)$/.test(file.id)) {
      element = document.createElement("img");
      element.src = url;
      element.alt = file.name;
      element.loading = "lazy";
    } else if (/\.(mp4|webm)$/.test(file.id)) {
      element = document.createElement("video");
      element.src = url;
      element.controls = true;
      element.preload = "metadata";
      element.setAttribute("aria-label", file.name);
    } else {
      element = document.createElement("a");
      element.href = url;
      element.download = file.name;
      element.textContent = "Download " + file.name;
    }
    gallery.append(element);
  }
  container.append(gallery);
}

function setText(selector, text) {
  document.querySelector(selector).textContent = text;
}

function entryCard(entry) {
  const card = document.createElement("article");
  card.className = "platform-card published-entry";
  const title = document.createElement("h3");
  title.textContent = entry.title;
  card.append(title);
  if (entry.body) {
    const body = document.createElement("p");
    body.textContent = entry.body;
    card.append(body);
  }
  if (/^https?:\/\//i.test(entry.url)) {
    const link = document.createElement("a");
    link.href = entry.url;
    link.textContent = "Open link ↗";
    card.append(link);
  }
  appendMedia(card, entry.media);
  return card;
}

async function showPublishedContent() {
  const response = await fetch("api/content", { cache: "no-store" });
  if (!response.ok) return;
  const entries = await response.json();
  const group = (section) =>
    entries.filter((entry) => entry.section === section);
  const extra = document.querySelector("#published-sections");
  const profile = group("profile")[0];
  if (profile) {
    if (profile.title) {
      setText("#name", profile.title);
      document.title = profile.title + " — Cybersecurity Portfolio";
    }
    if (profile.role) setText("#role", profile.role);
    if (profile.body) setText("#about > p", profile.body);
    for (const [selector, url] of [
      ["#profile-github", profile.github],
      ["#profile-link", profile.url],
    ]) {
      if (/^https?:\/\//i.test(url))
        document.querySelector(selector).href = url;
    }
    const files = (profile.media || []).filter(
      (file) => !/\.(png|jpe?g|gif|webp)$/i.test(file.id),
    );
    appendMedia(document.querySelector("#profile-media"), files);
  }
  const contact = group("contact")[0];
  if (contact) {
    if (contact.title) setText("#contact h2", contact.title);
    if (contact.body) setText("#contact p", contact.body);
    if (/^https?:\/\//i.test(contact.url)) {
      const link = document.createElement("a");
      link.href = contact.url;
      link.textContent = "Get in touch ↗";
      document.querySelector("#contact").append(link);
    }
    appendMedia(document.querySelector("#contact"), contact.media);
  }
  const projects = group("projects");
  if (projects.length) {
    document.querySelector("#filters").hidden = true;
    document
      .querySelector("#project-list")
      .replaceChildren(...projects.map(entryCard));
  }
  document.querySelector("#notes").append(...group("blogs").map(entryCard));
  function addSection(id, title, items) {
    if (!items.length) return;
    const section = document.createElement("section");
    section.id = id;
    section.className = "published-group";
    const heading = document.createElement("h2");
    heading.textContent = title;
    section.append(heading, ...items.map(entryCard));
    extra.append(section);
  }
  for (const key of [
    "achievements",
    "career",
    "background",
    "toolkit",
    "github",
    "writeups",
  ]) {
    const entries = group(key);
    if (!entries.length) continue;
    const id = key === "achievements" ? "practice" : key;
    document
      .querySelector("#" + id + " .section-entries")
      .replaceChildren(...entries.map(entryCard));
  }
  for (const entry of group("sections")) {
    addSection("custom-" + entry.id, entry.title, [entry]);
    extra.lastElementChild.querySelector("h3").remove();
  }
  const target = document.getElementById(location.hash.slice(1));
  if (target && extra.contains(target)) target.scrollIntoView();
}
showPublishedContent().catch(() => {});
