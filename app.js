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
    ["pwd", "Print the portfolio directory"],
    ["ls", "List portfolio files"],
    ["cat", "Read a portfolio file, e.g. cat focus.txt"],
    ["history", "List commands from this session"],
    ["exit", "Close this session window"],
  ]);

  const launcher = document.querySelector(".terminal-launch");
  const screen = terminal.querySelector(".terminal-screen");
  const files = new Map(
    Array.from(
      terminal.querySelectorAll("template[data-command]"),
      (template) => [template.dataset.command + ".txt", template],
    ),
  );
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
    if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      log.replaceChildren();
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && input.value.trim()) {
      const line = input.value.trimStart();
      const completingFile = line.startsWith("cat ");
      const prefix = completingFile ? line.slice(4) : line;
      const candidates = completingFile ? files.keys() : commands.keys();
      const matches = [...candidates].filter((name) => name.startsWith(prefix));
      if (matches.length === 1 && matches[0] !== prefix) {
        event.preventDefault();
        input.value = (completingFile ? "cat " : "") + matches[0];
      }
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    if (position === history.length) draft = input.value;
    const direction = event.key === "ArrowUp" ? -1 : 1;
    position = Math.max(0, Math.min(history.length, position + direction));
    input.value = history[position] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  });

  function run(value) {
    const [command, ...args] = value.trim().toLowerCase().split(/\s+/);
    if (!command) return;
    history.push(value.trim());
    if (history.length > 100) history.shift();
    position = history.length;
    draft = "";
    input.value = "";
    if (command === "exit" && !args.length) {
      terminal.close();
      return;
    }
    if (command === "clear" && !args.length) {
      log.replaceChildren();
      return;
    }
    const entry = document.createElement("div");
    const prompt = document.createElement("strong");
    prompt.textContent = "rd@portfolio:~$ " + value.trim();
    entry.append(prompt);
    const output = document.createElement("pre");
    if (command === "cat") {
      const file = files.get(args[0]);
      if (args.length === 1 && file)
        output.append(file.content.cloneNode(true));
      else
        output.textContent =
          args.length === 1
            ? "cat: " + args[0] + ": no such file"
            : "usage: cat FILE";
      entry.append(output);
    } else if (args.length && commands.has(command)) {
      entry.append("usage: " + command);
    } else if (["pwd", "ls", "history"].includes(command)) {
      if (command === "pwd") output.textContent = "/home/rd/portfolio";
      if (command === "ls") output.textContent = [...files.keys()].join("    ");
      if (command === "history")
        output.textContent = history
          .map((line, index) => String(index + 1).padStart(3) + "  " + line)
          .join("\n");
      entry.append(output);
    } else if (command === "help") {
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
  log.textContent =
    "Portfolio shell · type help or ls. Tab completes commands and filenames.";
  if (location.hash === "#terminal") openTerminal();
})();
