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

  // src/core/code.ts
  var STATUSES = ["done", "more", "repeating", "blocked"];
  function takeCode(answer, room, turn) {
    const text = answer.trimEnd();
    const start = text.lastIndexOf("\n") + 1;
    const line = text.slice(start).replace(/[\s*_`\\]/g, "");
    const status = STATUSES.find((item) => line === `RT-${room}-${turn}-${item}`);
    return status ? { status, text: text.slice(0, start).trimEnd() } : null;
  }

  // src/core/chat.ts
  var POLL_MS = 500;
  var ALIVE_MS = 2e4;
  var QUIET_MS = 2500;
  var PROBLEM_MS = 5e3;
  var UNKNOWN_MS = 2e4;
  var ANSWER_MS = 10 * 6e4;
  var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  var ChatPage = class {
    constructor(doc, plugin2, emit) {
      this.doc = doc;
      this.plugin = plugin2;
      this.emit = emit;
    }
    doc;
    plugin;
    emit;
    current = "";
    handle(order) {
      if (order.chat === "deliver") void this.deliver(order);
      else {
        this.current = "";
        if (this.plugin.state(this.doc) === "writing") this.plugin.stop(this.doc);
      }
    }
    /** Repeating the order for the same message only watches it again. */
    async deliver(order) {
      const key = `RT-${order.room}-${order.turn}-`;
      if (this.current === key) return;
      this.current = key;
      const active = () => this.current === key;
      const about = { room: order.room, turn: order.turn };
      const chatId = () => this.plugin.chatIdFrom(this.doc.location.href);
      const alive = setInterval(() => void this.emit({ ...about, event: "alive" }).catch(() => {
      }), ALIVE_MS);
      try {
        let result = await this.sendOnce(order, key, active);
        if (!active()) return;
        if (!result) {
          await this.emit({ ...about, event: "sent", chatId: chatId() }).catch(() => {
          });
          result = await this.watch(order, active);
        }
        while (active()) {
          const taken = await this.emit({ ...about, event: "settled", chatId: chatId(), result }).catch(() => false);
          if (taken) break;
          await sleep(POLL_MS);
        }
      } finally {
        clearInterval(alive);
        if (active()) this.current = "";
      }
    }
    /** Returns null once the message is in the chat, or the problem that prevented it. */
    async sendOnce(order, key, active) {
      const wanted = order.askCode ? 2 : 1;
      const count = () => this.plugin.read(this.doc).filter((item) => item.role === "user" && item.markdown.replaceAll("\\", "").includes(key)).length;
      const isThere = () => count() >= wanted;
      const loaded = () => !order.hasHistory || this.plugin.read(this.doc).length > 0;
      const problem = await this.settle(active, (state) => isThere() || state === "ready" && loaded());
      if (problem || !active() || isThere()) return problem;
      await this.plugin.send(this.doc, order.askCode ?? order.text);
      for (let waited = 0; waited < UNKNOWN_MS && active(); waited += POLL_MS) {
        if (isThere()) return null;
        await sleep(POLL_MS);
      }
      return { outcome: "unknown" };
    }
    async watch(order, active) {
      let answers = [];
      const problem = await this.settle(active, (state) => {
        const messages = this.plugin.read(this.doc);
        answers = messages.slice(messages.findLastIndex((item) => item.role === "user") + 1);
        return state === "ready" && answers.length > 0;
      });
      if (problem) return problem;
      const newest = answers.map((item) => item.markdown).join("\n\n");
      const taken = takeCode(newest, order.room, order.turn);
      if (!taken) return { outcome: "no-code" };
      if (taken.text) return { outcome: "answered", code: taken.status, text: taken.text };
      const all = this.plugin.read(this.doc).filter((item) => item.role === "assistant");
      const text = all.at(-1 - answers.length)?.markdown ?? "";
      return text || taken.status === "blocked" ? { outcome: "answered", code: taken.status, text } : { outcome: "no-code" };
    }
    /** Waits until `good` holds and nothing changes for a moment. Returns the problem that lasted, if any. */
    async settle(active, good) {
      const start = Date.now();
      let since = start;
      let last = "";
      while (active()) {
        const state = this.plugin.state(this.doc);
        const isGood = good(state);
        const seen = `${state} ${isGood} ${JSON.stringify(this.plugin.read(this.doc).at(-1))}`;
        const now = Date.now();
        if (seen !== last) {
          last = seen;
          since = now;
        }
        const quiet = now - since;
        if (isGood && quiet >= QUIET_MS) return null;
        if (!isGood && state !== "writing" && state !== "ready" && quiet >= (state === "unknown" ? UNKNOWN_MS : PROBLEM_MS)) {
          return { outcome: state };
        }
        if (now - start > ANSWER_MS) return { outcome: "timeout" };
        await sleep(POLL_MS);
      }
      return null;
    }
  };

  // src/site-check/mask.ts
  var DROPPED = /* @__PURE__ */ new Set(["script", "style", "noscript", "link", "meta", "template"]);
  var EMPTIED = /* @__PURE__ */ new Set(["svg", "iframe", "canvas", "video", "audio", "picture", "object"]);
  var KEPT_ATTRIBUTES = /* @__PURE__ */ new Set([
    "id",
    "class",
    "role",
    "type",
    "dir",
    "contenteditable",
    "disabled",
    "hidden",
    "tabindex",
    "inert",
    "aria-busy",
    "aria-disabled",
    "aria-hidden",
    "aria-expanded",
    "aria-current",
    "aria-live",
    "aria-modal",
    "data-testid",
    "data-test-id",
    "data-message-author-role",
    "data-turn",
    "data-state",
    "data-is-streaming"
  ]);
  var ADDRESS_WORDS = /* @__PURE__ */ new Set(["c", "g", "app", "chat", "share", "project", "gem", "gems", "search", "library"]);
  var MAX_REPEATED_CHILDREN = 5;
  function maskText(text, known) {
    return text.replace(/\S+/g, (word) => known.has(word) ? word : "x");
  }
  function maskValue(value) {
    return value.split(/(\s+)/).map((word) => {
      if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(word)) return "x";
      return word.replace(
        /[0-9a-z]{4,}(?:[-_][0-9a-z]{4,})+|[0-9a-z]{12,}|\d{4,}/gi,
        (run) => /\d/.test(run) ? "ID" : run
      );
    }).join("");
  }
  function maskAddress(address) {
    const path = address.replace(/^[a-z]+:\/\/[^/]*/i, "").split(/[?#]/)[0] ?? "";
    return path.split("/").map((part) => part === "" || ADDRESS_WORDS.has(part) ? part : "x").join("/");
  }
  function escape(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }
  function attributes(element) {
    let result = "";
    for (const { name, value } of element.attributes) {
      if (KEPT_ATTRIBUTES.has(name)) result += ` ${name}="${escape(maskValue(value))}"`;
      else if (name === "href") result += ` href="${escape(maskAddress(value))}"`;
      else if (name.startsWith("data-") || name.startsWith("aria-")) result += ` ${maskValue(name)}="x"`;
    }
    return result;
  }
  function maskElement(element, known) {
    const tag = element.localName;
    if (DROPPED.has(tag)) return "";
    const open = `<${tag}${attributes(element)}>`;
    if (EMPTIED.has(tag)) return `${open}</${tag}>`;
    let inside = element.shadowRoot ? `<shadow-root>${maskChildren(element.shadowRoot, known)}</shadow-root>` : "";
    inside += maskChildren(element, known);
    return `${open}${inside}</${tag}>`;
  }
  function maskChildren(parent, known) {
    const inMenu = parent instanceof Element && parent.closest('nav, aside, [role="navigation"]') !== null;
    let result = "";
    let elements = 0;
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) result += escape(maskText(child.nodeValue ?? "", known));
      else if (child instanceof Element && !(inMenu && ++elements > MAX_REPEATED_CHILDREN)) {
        result += maskElement(child, known);
      }
    }
    return result;
  }

  // src/site-check/question.ts
  var TEST_CODES = ["RT-test-1-done", "RT-test-2-done"];
  var ITEMS = "apple pear plum red green blue";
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

  // src/site-check/probe.ts
  var GUESSES = {
    composer: ["#prompt-textarea", 'rich-textarea [contenteditable="true"]', 'main [contenteditable="true"]', '[contenteditable="true"]', "main textarea", "textarea"],
    send: ['[data-testid="send-button"]', "button.send-button", 'button[aria-label*="send" i]', 'button[aria-label*="enviar" i]', 'form button[type="submit"]'],
    stop: ['[data-testid="stop-button"]', "button.stop", 'button[aria-label*="stop" i]', 'button[aria-label*="detener" i]']
  };
  function findFirst(doc, selectors) {
    for (const selector of selectors) {
      const element = [...doc.querySelectorAll(selector)].find((item) => item.getClientRects().length > 0);
      if (element) return { element, selector };
    }
    return null;
  }
  var composerText = (element) => element instanceof HTMLTextAreaElement ? element.value : element.textContent ?? "";
  function look(doc) {
    const text = (doc.querySelector("main") ?? doc.body).textContent ?? "";
    const composer = findFirst(doc, GUESSES.composer);
    return {
      textLength: text.length,
      codes: text.match(/RT-test-\d-done/g)?.length ?? 0,
      busyParts: doc.querySelectorAll('[aria-busy="true"]').length,
      stopButtons: doc.querySelectorAll(GUESSES.stop.join()).length,
      composerEmpty: composer && composerText(composer.element).trim() === "",
      visible: !doc.hidden,
      address: maskAddress(doc.location.href)
    };
  }
  function typeText(doc, text) {
    const found = findFirst(doc, GUESSES.composer);
    if (!found) return null;
    found.element.focus();
    doc.execCommand("insertText", false, text);
    return composerText(found.element).includes(text.slice(0, 20)) ? found.selector : null;
  }
  function pressSend(doc) {
    const found = findFirst(doc, GUESSES.send);
    if (!found || found.element.disabled) return null;
    found.element.click();
    return found.selector;
  }
  function answerProbe(doc, request) {
    switch (request.probe) {
      case "ping":
        return true;
      case "look":
        return look(doc);
      case "copy":
        return maskElement(doc.body, KNOWN_WORDS);
      case "type":
        return typeText(doc, request.text);
      case "send":
        return pressSend(doc);
    }
  }

  // src/content.ts
  var plugin = PLUGINS.find((item) => item.origin === location.origin);
  var chat = plugin && new ChatPage(document, plugin, (event) => chrome.runtime.sendMessage(event));
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if ("probe" in message) reply(answerProbe(document, message));
    else if (chat) {
      chat.handle(message);
      reply(true);
    }
  });
})();
