const filters = document.querySelectorAll("#filters button");
for (const filter of filters) {
  filter.onclick = () => {
    for (const button of filters)
      button.setAttribute("aria-pressed", String(button === filter));
    for (const project of document.querySelectorAll(".project"))
      project.hidden =
        filter.textContent !== "All" &&
        filter.textContent !== project.dataset.type;
  };
}
const notes = [
  "192.0.2.24 — the destination IP in this illustrative trace.",
  "lab.example — the site requested on this IP.",
  "GET /notes HTTP/1.1 — the client requested the /notes resource.",
];
document.querySelector("#field").onchange = (event) =>
  (document.querySelector("#note").textContent =
    notes[event.target.selectedIndex]);
(() => {
  const terminal = document.querySelector("#terminal");
  if (!terminal) return;
  const log = terminal.querySelector(".terminal-log");
  const input = terminal.querySelector("input");
  const shortcuts = terminal.querySelector(".terminal-commands");
  const commands = new Map([
    ["help", "Show all commands"],
    ["whoami", "Meet Rawishka"],
    ["focus", "See what I investigate"],
    ["projects", "Explore my security work"],
    ["inspect", "Read an example HTTP request"],
    ["learning", "See what I’m studying"],
    ["contact", "Find me online"],
    ["clear", "Clear the terminal"],
  ]);

  const launcher = document.querySelector(".terminal-launch");
  const screen = terminal.querySelector(".terminal-screen");
  const history = [];
  let position = 0;
  let draft = "";

  function openTerminal() {
    if (!terminal.open) terminal.showModal();
    input.focus();
    screen.scrollTop = screen.scrollHeight;
  }
  launcher.addEventListener("click", openTerminal);
  terminal
    .querySelector(".terminal-close")
    .addEventListener("click", () => terminal.close());
  terminal.addEventListener("close", () =>
    launcher.focus({ preventScroll: true }),
  );

  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    if (position === history.length) draft = input.value;
    const direction = event.key === "ArrowUp" ? -1 : 1;
    position = Math.max(0, Math.min(history.length, position + direction));
    input.value = history[position] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  });

  function run(value) {
    const command = value.trim().toLowerCase();
    if (!command) return;
    history.push(value.trim());
    if (history.length > 100) history.shift();
    position = history.length;
    draft = "";
    input.value = "";
    if (command === "clear") {
      log.replaceChildren();
      return;
    }
    const entry = document.createElement("div");
    const prompt = document.createElement("strong");
    prompt.textContent = "rd@portfolio:~$ " + value.trim();
    entry.append(prompt);
    if (command === "help") {
      const list = document.createElement("pre");
      list.textContent = Array.from(
        commands,
        ([name, hint]) => name.padEnd(10) + hint,
      ).join("\n");
      entry.append(list);
    } else if (commands.has(command)) {
      const template = terminal.querySelector(
        'template[data-command="' + command + '"]',
      );
      entry.append(template.content.cloneNode(true));
    } else {
      entry.append(
        document.createTextNode(
          "portfolio: " + command + ": command not found. Try help.",
        ),
      );
    }
    log.append(entry);
    if (log.childElementCount > 40) log.firstElementChild.remove();
    screen.scrollTop = screen.scrollHeight;
  }

  for (const [name, hint] of commands) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.title = hint;
    button.addEventListener("click", () => {
      run(name);
      input.focus();
    });
    shortcuts.append(button);
  }
  terminal.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus();
  });
  log.textContent = "Portfolio shell · type help for commands.";
  if (location.hash === "#terminal") openTerminal();
})();
