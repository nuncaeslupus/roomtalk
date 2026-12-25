/**
 * Copies the structure of a page without what it says. Every word becomes `x`, except the
 * few words of our own test question, and only attributes known to describe structure stay.
 */

const DROPPED = new Set(['script', 'style', 'noscript', 'link', 'meta', 'template']);
const EMPTIED = new Set(['svg', 'iframe', 'canvas', 'video', 'audio', 'picture', 'object']);

const KEPT_ATTRIBUTES = new Set([
  'id', 'class', 'role', 'type', 'dir', 'contenteditable', 'disabled', 'hidden', 'tabindex', 'inert',
  'aria-busy', 'aria-disabled', 'aria-hidden', 'aria-expanded', 'aria-current', 'aria-live', 'aria-modal',
  'data-testid', 'data-test-id', 'data-message-author-role', 'data-turn', 'data-state', 'data-is-streaming',
]);

/** Parts of an address that name a kind of page, not a person or a chat. */
const ADDRESS_WORDS = new Set(['c', 'g', 'app', 'chat', 'share', 'project', 'gem', 'gems', 'search', 'library']);

const MAX_REPEATED_CHILDREN = 5;

export function maskText(text: string, known: ReadonlySet<string>): string {
  return text.replace(/\S+/g, (word) => (known.has(word) ? word : 'x'));
}

function maskValue(value: string): string {
  return value
    .split(/(\s+)/)
    .map((word) => {
      if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(word)) return 'x';
      // Identifiers of chats, messages and accounts: long runs with digits in them.
      return word.replace(/[0-9a-z]{4,}(?:[-_][0-9a-z]{4,})+|[0-9a-z]{12,}|\d{4,}/gi, (run) =>
        /\d/.test(run) ? 'ID' : run,
      );
    })
    .join('');
}

export function maskAddress(address: string): string {
  const path = address.replace(/^[a-z]+:\/\/[^/]*/i, '').split(/[?#]/)[0] ?? '';
  return path
    .split('/')
    .map((part) => (part === '' || ADDRESS_WORDS.has(part) ? part : 'x'))
    .join('/');
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function attributes(element: Element): string {
  let result = '';
  for (const { name, value } of element.attributes) {
    if (KEPT_ATTRIBUTES.has(name)) result += ` ${name}="${escape(maskValue(value))}"`;
    else if (name === 'href') result += ` href="${escape(maskAddress(value))}"`;
    else if (name.startsWith('data-') || name.startsWith('aria-')) result += ` ${maskValue(name)}="x"`;
  }
  return result;
}

export function maskElement(element: Element, known: ReadonlySet<string>): string {
  const tag = element.localName;
  if (DROPPED.has(tag)) return '';
  const open = `<${tag}${attributes(element)}>`;
  if (EMPTIED.has(tag)) return `${open}</${tag}>`;

  let inside = element.shadowRoot ? `<shadow-root>${maskChildren(element.shadowRoot, known)}</shadow-root>` : '';
  inside += maskChildren(element, known);
  return `${open}${inside}</${tag}>`;
}

function maskChildren(parent: ParentNode & Node, known: ReadonlySet<string>): string {
  // The list of old chats only needs a few examples.
  const inMenu = parent instanceof Element && parent.closest('nav, aside, [role="navigation"]') !== null;
  let result = '';
  let elements = 0;
  for (const child of parent.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) result += escape(maskText(child.nodeValue ?? '', known));
    else if (child instanceof Element && !(inMenu && ++elements > MAX_REPEATED_CHILDREN)) {
      result += maskElement(child, known);
    }
  }
  return result;
}
