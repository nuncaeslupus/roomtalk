/** Runs inside a chat page: sends one message at most once, and says when its answer is complete. */
import type { ChatbotPlugin, Message, PageState } from '../plugins/types.ts';
import { maskElement } from '../site-check/mask.ts';
import { CHATBOTS } from '../shared/chatbots.ts';
import type { ChatEvent, ChatOrder, ReadReply, Settled } from '../shared/messages.ts';
import { sleep } from '../shared/sleep.ts';
import { STALLED_MS, STUCK_QUIET_MS, WORDLESS_MS } from '#pace';
import { takeCode, withoutCode } from './code.ts';
import { findLimit } from './limit.ts';
import { readNotice, wordsOfPage } from './notice.ts';

const POLL_MS = 500;
const ALIVE_MS = 20_000;
const SAYS_MS = 3_000;
/** How long the page must look the same before we believe it. */
const QUIET_MS = 2_500;
/** Without its code an answer may only have paused, so we wait longer before asking for the code. */
const NO_CODE_QUIET_MS = 8_000;
/** Pages pass through strange states while they load. */
const PROBLEM_MS = 5_000;
const UNKNOWN_MS = 20_000;
/** Waiting for the user is better than waiting for an answer that does not come. */
const NO_ANSWER_MS = 60_000;
const MAX_SHAPE = 40_000;
const MAX_MODE = 60;
/** Sites can refuse a message of this size, and take longer to show it. */
const LONG_TEXT = 30_000;
const LONG_MS = 60_000;
/** A long message with an answer as short as this was not done. */
const LONG_QUESTION = 1_500;
const SHORT_ANSWER = 500;

type Emit = (event: ChatEvent) => Promise<unknown>;
type Delivery = Extract<ChatOrder, { chat: 'deliver' }>;

interface Before {
  mode: string | null | undefined;
  words: Set<string>;
}

/** What to say, and when, about a page that is ready but does not show what we wait for. */
interface Patience {
  empty: 'unsure' | 'no-answer';
  emptyMs: number;
  mostMs: number;
  quietNeeded?: () => number;
  /** How long it can write without a change, in a page that can stop while its chat goes on. */
  stalledMs?: () => number;
}

/** Between two requests for frames in a tab that nobody sees. */
const DRAW_MS = 100;

const join = (messages: Message[]): string => messages.map((item) => item.markdown).join('\n\n');

export class ChatPage {
  private current = '';
  /** As they were right before our message. Without them, as after the page was loaded again, we don't know what is new. */
  private before: Before | null = null;

  constructor(
    private readonly doc: Document,
    private readonly plugin: ChatbotPlugin,
    private readonly emit: Emit,
  ) {}

  /** What came after the answer to a message: the user can write here too. */
  readAfter({ room, turn }: Extract<ChatOrder, { chat: 'read' }>): ReadReply {
    if (this.plugin.state(this.doc) !== 'ready') return null;
    const messages = this.plugin.read(this.doc);
    const ours = messages.findLastIndex((item) => item.role === 'user' && item.markdown.replaceAll('\\', '').includes(`RT-${room}-${turn}-`));
    if (ours < 0) return null;
    const theirs: string[] = [];
    // Our own messages can be there too, when the room was stopped before their answer.
    let isOurs = true;
    for (const { role, markdown } of messages.slice(ours + 1)) {
      if (role === 'user') isOurs = markdown.replaceAll('\\', '').includes(`RT-${room}-`);
      if (!isOurs) theirs.push(`${role === 'user' ? '**User:**' : '**Lead:**'} ${markdown.trim()}`);
    }
    return theirs;
  }

  handle(order: ChatOrder): void {
    if (order.chat === 'deliver') void this.deliver(order);
    else if (order.chat === 'stop') {
      this.current = '';
      if (this.plugin.state(this.doc) === 'writing') this.plugin.stop(this.doc);
    }
  }

  /** Repeating the order for the same message only watches it again. */
  private async deliver(order: Delivery): Promise<void> {
    const key = `RT-${order.room}-${order.turn}-`;
    if (this.current === key) return;
    this.current = key;
    this.before = null as Before | null;
    const active = (): boolean => this.current === key;
    const about = { room: order.room, turn: order.turn };
    const chatId = (): string | null => this.plugin.chatIdFrom(this.doc.location.href);

    let said: string | null = null;
    const tellAlive = (): void => {
      said = this.plugin.activity?.(this.doc) ?? null;
      void this.emit({ ...about, event: 'alive', says: said }).catch(() => {});
    };
    tellAlive();
    void this.draw(active);
    const alive = setInterval(tellAlive, ALIVE_MS);
    const activity = setInterval(() => {
      if ((this.plugin.activity?.(this.doc) ?? null) !== said) tellAlive();
    }, SAYS_MS);
    try {
      let result = await this.sendOnce(order, key, active);
      if (!active()) return;
      if (!result) {
        // The address of a new chat can take a moment. Without it the chat is lost if Chrome closes.
        let told: string | null | undefined;
        // A request for the code is not the message: its answer is already there.
        const isNew = this.before !== null && !order.askCode;
        const mode = this.before ? this.before.mode : this.mode();
        const tellId = (): void => {
          if (told === chatId()) return;
          told = chatId();
          void this.emit({ ...about, event: 'sent', chatId: told, ...(mode !== undefined && { mode, isNew }) }).catch(() => (told = undefined));
        };
        tellId();
        const timer = setInterval(tellId, POLL_MS);
        result = await this.watch(order, active).finally(() => clearInterval(timer));
      }
      if (['unknown', 'no-answer', 'unsure', 'no-code'].includes(result.outcome)) {
        const limit = findLimit(this.doc, this.plugin.read(this.doc).map((item) => item.markdown), new Date());
        if (limit) result = { outcome: 'limit', ends: limit.ends };
      }
      if (result.outcome !== 'answered' && result.outcome !== 'timeout') {
        // A long answer without its code is there: nothing was said in its place.
        const notice = result.outcome === 'no-code' && !result.isShort ? null : readNotice(this.doc, this.before?.words ?? null, [order.text, ...this.plugin.read(this.doc).map((item) => item.markdown)]);
        result = { ...result, shape: this.shape(), ...(notice && { notice }) };
      }
      // The background may be restarting: insist until it takes the result.
      while (active()) {
        const taken = await this.emit({ ...about, event: 'settled', chatId: chatId(), result }).catch(() => false);
        if (taken) break;
        await sleep(POLL_MS);
      }
    } finally {
      clearInterval(alive);
      clearInterval(activity);
      if (active()) this.current = '';
    }
  }

  /** Undefined where we don't know yet how the site says it. */
  private mode(): string | null | undefined {
    if (!this.plugin.mode) return undefined;
    return this.plugin.mode(this.doc)?.trim().replace(/\s+/g, ' ').slice(0, MAX_MODE) || null;
  }

  /** `draw.ts` gives frames to a hidden page only while we wait for it. */
  private async draw(active: () => boolean): Promise<void> {
    for (; active(); await sleep(DRAW_MS)) this.doc.dispatchEvent(new this.doc.defaultView!.Event('roomtalk-frames'));
  }

  /** Returns null once the message is in the chat, or the problem that prevented it. */
  private async sendOnce(order: Delivery, key: string, active: () => boolean): Promise<Settled | null> {
    // Our second message of the turn, if any, is the one that asks for the code again.
    const wanted = order.askCode ? 2 : 1;
    const count = (): number =>
      this.plugin.read(this.doc).filter((item) => item.role === 'user' && item.markdown.replaceAll('\\', '').includes(key)).length;
    const isThere = (): boolean => count() >= wanted || isKnown();
    // Claude and ChatGPT take out of the page the messages that are far from what is seen, and a long answer hides its question.
    const isKnown = (): boolean => {
      if (order.askCode || isLost()) return false;
      const messages = this.plugin.read(this.doc);
      return (messages.length > 0 && (order.wasSent === true || order.startedChat !== null))
        || messages.some((item) => item.role === 'assistant' && item.markdown.replaceAll('\\', '').includes(key));
    };

    // An old chat that shows no messages has not loaded: sending now could repeat a message.
    const loaded = (): boolean => !order.hasHistory || this.plugin.read(this.doc).length > 0 || isLost();
    // Gemini forgets a chat that was closed during its first answer, and shows a new one in its place.
    const isLost = (): boolean =>
      order.startedChat !== null && !order.askCode && this.plugin.chatIdFrom(this.doc.location.href) !== order.startedChat;
    const problem = await this.settle(active, (state) => isThere() || (state === 'ready' && loaded()), { empty: 'unsure', emptyMs: UNKNOWN_MS, mostMs: order.minutes * 60_000 });
    if (problem || !active()) return problem;
    if (isThere()) return this.askAnswer(order, active);

    if (!(await this.maySend(order, active))) return null;
    const text = order.askCode ?? order.text;
    const isLong = text.length > LONG_TEXT;
    const chatId = (): string | null => this.plugin.chatIdFrom(this.doc.location.href);
    const before = chatId();
    if (order.deep && !order.askCode) await this.plugin.deep?.turnOn(this.doc);
    this.before = { mode: this.mode(), words: wordsOfPage(this.doc) };
    await this.plugin.send(this.doc, text);
    // A new chat has our message, also when the page shows nothing: Claude can do that in a tab that nobody sees.
    const isTaken = (): boolean => isThere() || this.plugin.state(this.doc) === 'writing' || (before === null && chatId() !== null);
    for (const end = Date.now() + (isLong ? LONG_MS : UNKNOWN_MS); Date.now() < end && active(); await sleep(POLL_MS)) if (isTaken()) return null;
    return { outcome: isLong ? 'too-long' : 'unknown' };
  }

  /** After a usage limit the message can be in the chat with nothing below it. */
  private async askAnswer(order: Delivery, active: () => boolean): Promise<Settled | null> {
    const messages = (): Message[] => this.plugin.read(this.doc);
    const before = messages().length;
    if (!order.askAnswer || this.plugin.state(this.doc) !== 'ready' || messages().at(-1)?.role !== 'user') return null;
    if (!(await this.maySend(order, active))) return null;
    this.before = { mode: this.mode(), words: wordsOfPage(this.doc) };
    await this.plugin.send(this.doc, order.askAnswer);
    for (let waited = 0; waited < UNKNOWN_MS && active(); waited += POLL_MS) {
      if (messages().length > before) return null;
      await sleep(POLL_MS);
    }
    return { outcome: 'unknown' };
  }

  /** The background writes down that the message is on its way. If it says no, this page forgets the order. */
  private async maySend({ room, turn }: Delivery, active: () => boolean): Promise<boolean> {
    while (active()) {
      const leave = await this.emit({ room, turn, event: 'sending' }).catch(() => undefined);
      if (leave === true) return active();
      if (leave === false) this.current = '';
      else await sleep(POLL_MS);
    }
    return false;
  }

  private async watch(order: Delivery, active: () => boolean): Promise<Settled> {
    let answers: Message[] = [];
    let shown = '';
    const { forgetsUnanswered } = CHATBOTS.find((item) => item.id === this.plugin.id)!;
    let research = 'none' as 'none' | 'working' | 'report';
    const problem = await this.settle(active, (state) => {
      if (order.deep && state === 'ready') research = this.plugin.deep?.advance(this.doc) ?? 'none';
      const messages = this.plugin.read(this.doc);
      const asked = messages.findLastIndex((item) => item.role === 'user');
      // Without its question in the page, only the last answer is surely the one we wait for.
      answers = asked < 0 ? messages.slice(-1) : messages.slice(asked + 1);
      const text = withoutCode(join(answers));
      if (text && text !== shown && state === 'writing') {
        shown = text;
        void this.emit({ room: order.room, turn: order.turn, event: 'growing', text }).catch(() => {});
      }
      return state === 'ready' && answers.length > 0 && research !== 'working';
    }, {
      empty: 'no-answer',
      emptyMs: NO_ANSWER_MS,
      stalledMs: () => {
        if (!this.plugin.stalls || order.deep) return Infinity;
        if (shown) return STALLED_MS;
        // Without a word yet it may only be thinking, so that is tried once, and later where the chat can be lost.
        return order.wasStuck ? Infinity : forgetsUnanswered ? WORDLESS_MS : STALLED_MS;
      },
      mostMs: order.minutes * 60_000,
      quietNeeded: () => (research === 'report' || takeCode(join(answers), order.room, order.turn) ? QUIET_MS : order.wasStuck ? STUCK_QUIET_MS : NO_CODE_QUIET_MS),
    });
    if (problem) return problem;

    const taken = takeCode(join(answers), order.room, order.turn);
    // A report of the site's research mode ends when it ends, and seldom with our code.
    if (!taken && research === 'report') return { outcome: 'answered', code: 'done', text: join(answers).trim(), copies: this.copies(order) };
    if (!taken) {
      const text = order.acceptAsIs ? this.firstAnswer(`RT-${order.room}-${order.turn}-`) : '';
      return text ? { outcome: 'answered', code: null, text, copies: this.copies(order) } : { outcome: 'no-code', isShort: order.text.length > LONG_QUESTION && join(answers).length < SHORT_ANSWER };
    }
    const copies = this.copies(order);
    if (taken.text) return { outcome: 'answered', code: taken.status, text: taken.text, copies };

    // Only the code: it was asked for again, so the answer is the one before that request.
    const all = this.plugin.read(this.doc).filter((item) => item.role === 'assistant');
    const text = all.at(-1 - answers.length)?.markdown ?? '';
    return text || taken.status === 'blocked' ? { outcome: 'answered', code: taken.status, text, copies } : { outcome: 'no-code' };
  }

  /** Only the message itself offers the code for "blocked"; the request for the code does not. */
  private copies({ room, turn }: Delivery): number {
    const mark = `RT-${room}-${turn}-blocked`;
    return this.plugin.read(this.doc).filter((item) => item.role === 'user' && item.markdown.replaceAll('\\', '').includes(mark)).length;
  }

  /** What the page looks like, without a word of what it says. */
  private shape(): string {
    return maskElement(this.doc.querySelector('main') ?? this.doc.body, new Set()).slice(0, MAX_SHAPE);
  }

  /** The answer to the message itself, not to the request for the code. */
  private firstAnswer(key: string): string {
    const all = this.plugin.read(this.doc);
    const after = all.slice(all.findIndex((item) => item.role === 'user' && item.markdown.replaceAll('\\', '').includes(key)) + 1);
    const end = after.findIndex((item) => item.role === 'user');
    return join(end < 0 ? after : after.slice(0, end)).trim();
  }

  /** Waits until `good` holds and nothing changes for a moment. Returns the problem that lasted, if any. */
  private async settle(active: () => boolean, good: (state: PageState) => boolean, options: Patience): Promise<Settled | null> {
    const start = Date.now();
    let since = start;
    let last = '';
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
      if (isGood && quiet >= (options.quietNeeded?.() ?? QUIET_MS)) return null;
      if (!isGood && state === 'ready' && quiet >= options.emptyMs) return { outcome: options.empty };
      if (!isGood && state !== 'writing' && state !== 'ready' && quiet >= (state === 'unknown' ? UNKNOWN_MS : PROBLEM_MS)) {
        return { outcome: state };
      }
      if (state === 'writing' && quiet >= (options.stalledMs?.() ?? Infinity)) return { outcome: 'unknown' };
      if (now - start > options.mostMs) return { outcome: 'timeout' };
      await sleep(POLL_MS);
    }
    return null;
  }
}
