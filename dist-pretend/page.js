"use strict";
(() => {
  // src/shared/chatbots.ts
  var CHATBOTS = [
    { id: "chatgpt", name: "ChatGPT", newChatUrl: "https://chatgpt.com/" },
    { id: "gemini", name: "Gemini", newChatUrl: "https://gemini.google.com/app" }
  ];

  // tests/browser/pretend-plugin.ts
  var PLUGINS = CHATBOTS.map(({ id, newChatUrl }) => ({
    id,
    origin: new URL(newChatUrl).origin,
    newChatUrl,
    chatIdFrom: (url) => /\/c\/(\w+)/.exec(url)?.[1] ?? null,
    state: (doc) => doc.body.dataset.state ?? "unknown",
    send: async (doc, text) => {
      doc.querySelector("textarea").value = text;
      doc.querySelector("button").click();
    },
    read: (doc) => [...doc.querySelectorAll("[data-role]")].map((item) => ({
      role: item.dataset.role,
      markdown: item.textContent ?? ""
    })),
    stop: (doc) => {
      doc.body.dataset.state = "ready";
    }
  }));

  // src/shared/i18n.ts
  function t(key, ...values) {
    return chrome.i18n.getMessage(key, values);
  }
  function translatePage(doc) {
    doc.documentElement.lang = chrome.i18n.getUILanguage();
    for (const element of doc.querySelectorAll("[data-i18n]")) {
      element.textContent = t(element.dataset.i18n);
    }
  }

  // src/page/dom.ts
  var byId = (id) => document.getElementById(id);
  function offerFile(id, name, text) {
    const link = byId(id);
    if (link.href) URL.revokeObjectURL(link.href);
    link.href = URL.createObjectURL(new Blob([text], { type: name.endsWith(".md") ? "text/markdown" : "application/json" }));
    link.download = name;
  }

  // src/site-check/question.ts
  var TEST_CODES = ["RT-test-1-done", "RT-test-2-done"];
  var ITEMS = "apple pear plum red green blue";
  function testQuestion(turn) {
    return `This is a format test. Answer with: a heading, a list with the words ${ITEMS.split(" ").slice(0, 3).join(", ")}, a table with the columns Fruit and Colour and three rows, a Python code block that prints apple, the numbers from 1 to 30 in words, one per line, and a last line that contains only this code: ${TEST_CODES[turn - 1]}`;
  }
  var KNOWN_WORDS = /* @__PURE__ */ new Set([
    ...ITEMS.split(" "),
    ...ITEMS.split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1)),
    "Fruit",
    "Colour",
    "Python",
    "python",
    'print("apple")',
    "print('apple')",
    ...TEST_CODES
  ]);

  // src/site-check/run.ts
  var POLL_MS = 500;
  var QUIET_MS = 6e3;
  var OPEN_MS = 45e3;
  var BY_HAND_MS = 12e4;
  var ANSWER_MS = 18e4;
  var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function openBeside(url) {
    const { availLeft, availTop, availWidth, availHeight } = screen;
    const width = Math.max(500, Math.floor(availWidth / 2));
    const opened = await chrome.windows.create({ url, width, height: availHeight, left: availLeft + availWidth - width, top: availTop }).catch(() => chrome.windows.create({ url }));
    const tabId = opened?.tabs?.[0]?.id;
    if (opened?.id === void 0 || tabId === void 0) throw new Error("window did not open");
    return { windowId: opened.id, tabId };
  }
  async function checkSite(chatbot, onStep) {
    const report = { id: chatbot.id, error: null, composer: null, sendButton: null, pages: {}, timeline: [] };
    const own = await chrome.windows.getCurrent();
    try {
      onStep("opening");
      const { windowId, tabId } = await openBeside(chatbot.newChatUrl);
      const ask = (request) => chrome.tabs.sendMessage(tabId, request);
      await until(OPEN_MS, "the page did not load", async () => {
        const seen = await ask({ probe: "look" }).catch(() => null);
        return seen !== null && seen.composerEmpty !== null;
      }).catch(async (error) => {
        report.pages.unknown = await ask({ probe: "copy" }).catch(() => "");
        throw error;
      });
      await sleep(2e3);
      report.pages.before = await ask({ probe: "copy" });
      await askQuestion(1);
      onStep("covered");
      await askQuestion(2, async () => {
        await chrome.windows.update(own.id, { state: "maximized", focused: true });
      });
      await chrome.windows.update(own.id, { state: "normal" });
      await chrome.windows.update(windowId, { focused: true });
      onStep("finished");
      async function askQuestion(question, afterSending) {
        if (question === 1) onStep("typing");
        const before = await ask({ probe: "look" });
        const text = testQuestion(question);
        report.composer = await ask({ probe: "type", text });
        await sleep(1e3);
        if (question === 1) report.pages.typed = await ask({ probe: "copy" });
        const sendButton = report.composer ? await ask({ probe: "send" }) : null;
        report.sendButton = sendButton;
        const sent = async () => {
          const now = await ask({ probe: "look" });
          return now.composerEmpty === true && now.codes > before.codes;
        };
        const sentAlone = sendButton !== null && await until(8e3, "", sent).then(() => true, () => false);
        if (!sentAlone) {
          onStep("byHand");
          await until(BY_HAND_MS, "the question was not sent", sent);
        }
        await afterSending?.();
        if (question === 1) onStep("answering");
        await watchAnswer(question);
        report.pages[`finished${question}`] = await ask({ probe: "copy" });
      }
      async function watchAnswer(question) {
        const start = Date.now();
        let last = "";
        let quietSince = start;
        let first = null;
        while (Date.now() - start < ANSWER_MS) {
          const seen = await ask({ probe: "look" });
          const now = JSON.stringify(seen);
          if (now !== last) {
            report.timeline.push({ question, seconds: (Date.now() - start) / 1e3, look: seen });
            last = now;
            quietSince = Date.now();
          }
          first ??= seen.textLength;
          if (question === 1 && !report.pages.writing && seen.textLength > first + 40) {
            report.pages.writing = await ask({ probe: "copy" });
          }
          if (Date.now() - quietSince > QUIET_MS && seen.textLength > first) return;
          await sleep(POLL_MS);
        }
      }
    } catch (error) {
      report.error = error instanceof Error ? error.message : "unknown";
      onStep("failed");
    }
    return report;
  }
  async function until(limit, problem, test) {
    const end = Date.now() + limit;
    while (Date.now() < end) {
      if (await test()) return;
      await sleep(POLL_MS);
    }
    throw new Error(problem);
  }
  function newReport(sites) {
    return {
      version: 1,
      chrome: /Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? "",
      language: navigator.language,
      sites
    };
  }

  // src/page/check-view.ts
  var STEP_TEXT = {
    opening: "stepOpening",
    typing: "stepTyping",
    byHand: "stepByHand",
    answering: "stepAnswering",
    covered: "stepCovered",
    finished: "stepFinished",
    failed: "stepFailed"
  };
  async function runCheck() {
    const start = byId("start");
    start.disabled = true;
    byId("result").hidden = true;
    byId("progress").replaceChildren();
    const sites = [];
    for (const chatbot of CHATBOTS) {
      const line = byId("progress").appendChild(document.createElement("li"));
      sites.push(
        await checkSite(chatbot, (step) => {
          line.className = step;
          line.textContent = t(STEP_TEXT[step], chatbot.name);
        })
      );
    }
    const text = JSON.stringify(newReport(sites), null, 1);
    offerFile("download", "roomtalk-site-check.json", text);
    byId("preview").textContent = text;
    byId("result").hidden = false;
    start.disabled = false;
  }
  function setUpCheck() {
    byId("start").addEventListener("click", () => void runCheck());
  }

  // src/core/batch.ts
  var isComplete = (result) => result.status === "done" && result.answers === 4;
  function summarize({ total, results, request }) {
    return {
      version: 1,
      chatbots: request.chatbots,
      language: request.language,
      total,
      completed_rooms: results.filter(isComplete).length,
      rooms: results
    };
  }

  // src/core/export.ts
  var nameOf = (id) => CHATBOTS.find((item) => item.id === id).name;
  function roomToMarkdown(room) {
    const answers = room.steps.filter((step) => step.answer !== null);
    return [`# ${room.question}`, ...answers.map((step) => `## ${step.turn}. ${nameOf(step.chatbot)}

${step.answer}`)].join("\n\n") + "\n";
  }

  // src/page/room-view.ts
  var PAUSE_TEXT = {
    login: "pauseLogin",
    limit: "pauseLimit",
    "human-check": "pauseHuman",
    warning: "pauseWarning",
    unknown: "pauseUnknown",
    timeout: "pauseTimeout",
    "no-code": "pauseNoCode",
    blocked: "pauseBlocked",
    closed: "pauseClosed"
  };
  var send = (order) => chrome.runtime.sendMessage(order);
  function startRoom(form) {
    const data = new FormData(form);
    const first = data.get("first");
    const others = PLUGINS.map((plugin) => plugin.id).filter((id) => id !== first);
    const { availLeft, availTop, availWidth, availHeight } = screen;
    void chrome.storage.local.set({ termsAccepted: true });
    void send({
      order: "start",
      request: {
        question: String(data.get("question")).trim(),
        language: data.get("language"),
        chatbots: [first, ...others]
      },
      area: { left: availLeft, top: availTop, width: availWidth, height: availHeight },
      rooms: Number(data.get("rooms"))
    });
  }
  function statusText(room, chatbot) {
    if (room.status === "running") return t("roomRunning");
    if (room.status === "done") return t("roomDone");
    if (room.status === "stopped" || !room.pauseReason || room.pauseReason === "user") return t("roomStopped");
    return t(PAUSE_TEXT[room.pauseReason], chatbot);
  }
  function draw(room, batch) {
    byId("current").hidden = !room;
    if (!room) return;
    const many = batch !== void 0 && batch.total > 1;
    const paused = room.status === "paused";
    const active = paused || room.status === "running";
    byId("new-room").hidden = active;
    byId("room-status").textContent = statusText(room, nameOf(room.steps.at(-1).chatbot));
    const number = many ? t("roomNumber", String(Math.min(batch.results.length + 1, batch.total)), String(batch.total)) : "";
    byId("room-hint").textContent = [number, room.status === "running" ? t("roomVisible") : ""].filter(Boolean).join(". ");
    byId("steps").replaceChildren(
      ...room.steps.map((step) => {
        const line = document.createElement("li");
        line.textContent = t(step.phase === "answered" ? "stepAnswered" : "stepWaiting", nameOf(step.chatbot));
        return line;
      })
    );
    byId("continue").hidden = !paused || room.pauseReason === "closed";
    byId("skip").hidden = !paused || !many;
    byId("stop").hidden = !active;
    const hasAnswers = room.steps.some((step) => step.answer !== null);
    byId("file-text").hidden = byId("file-data").hidden = !hasAnswers;
    if (hasAnswers) {
      offerFile("file-text", `roomtalk-${room.id}.md`, roomToMarkdown(room));
      offerFile("file-data", `roomtalk-${room.id}.json`, JSON.stringify(room, null, 2));
    }
    byId("file-summary").hidden = !many;
    if (many) offerFile("file-summary", "roomtalk-summary.json", JSON.stringify(summarize(batch), null, 2));
  }
  function setUpRoom() {
    const form = byId("new-room");
    const field = (name) => form.elements.namedItem(name);
    for (const { id } of PLUGINS) field("first").add(new Option(nameOf(id), id));
    const names = new Intl.DisplayNames(chrome.i18n.getUILanguage(), { type: "language" });
    for (const option of field("language").options) option.textContent = names.of(option.value) ?? option.value;
    field("language").value = chrome.i18n.getUILanguage().startsWith("es") ? "es" : "en";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      startRoom(form);
    });
    for (const order of ["stop", "skip", "continue"]) byId(order).addEventListener("click", () => void send({ order }));
    const refresh = async () => {
      const { room, batch, termsAccepted } = await chrome.storage.local.get(["room", "batch", "termsAccepted"]);
      if (termsAccepted) form.elements.namedItem("terms").checked = true;
      draw(room, batch);
    };
    chrome.storage.onChanged.addListener(() => void refresh());
    void refresh();
  }

  // src/page/page.ts
  function show(section) {
    for (const name of ["room", "check"]) {
      byId(name).hidden = name !== section;
      byId(`show-${name}`).setAttribute("aria-current", String(name === section));
    }
  }
  translatePage(document);
  setUpCheck();
  if (PLUGINS.length > 1) {
    setUpRoom();
    byId("tabs").hidden = false;
    byId("show-room").addEventListener("click", () => show("room"));
    byId("show-check").addEventListener("click", () => show("check"));
    show("room");
  }
})();
