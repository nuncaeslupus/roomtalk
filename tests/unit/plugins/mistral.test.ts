// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { mistral } from '../../../src/plugins/mistral/index.ts';

const VOICE = '<button type="button" aria-label="Modo de voz"><svg><path d="M12 22V19V19.5"></path></svg></button>';
const STOP = '<button type="button" aria-label="Arrêter"><svg><path d="M20 4H4V20H20V4Z"></path></svg></button>';
const SUBMIT = '<button type="submit" disabled></button>';
const form = (buttons: string): string => `<form><button type="submit" hidden></button><div class="ProseMirror" contenteditable="true"><p></p></div>${buttons}</form>`;
const CHAT = `<div data-message-author-role="user"><div class="rich-text-editor" contenteditable="false"><p>Which fruit is best?</p><p>RT-7k2m-1-done if nothing is left</p></div><button aria-label="Edit question"></button><div>18:12</div></div>
<div data-message-author-role="assistant"><button>Thought for 1 s</button><div data-message-part-type="reasoning"><p>Secret thought</p></div>
<div data-message-part-type="answer"><div class="markdown-container-style"><p>Plums are <strong>easy</strong>, says <a href="https://plum.example/"><span aria-hidden="true" data-exclude-copy="true"><img alt="" src="https://icons.example/x"></span>Plum</a>:</p>
<div data-rich-table-title=""><div data-exclude-copy="true"><button>More</button></div><table><thead><tr><th>Fruit</th></tr></thead><tbody><tr><td>Plum</td></tr></tbody></table></div>
<div class="markdown-fenced-code-root"><div data-testid="code-block"><div data-exclude-copy="true"><i role="img"></i><span>python</span><button>Copy</button></div><pre class="shiki"><code><span class="line">print("plum")</span></code></pre></div></div><p>RT-7k2m-1-done</p></div></div><div>18:12</div></div>`;

function show(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

test('test_mistral_state', () => {
  expect(mistral.state(show(form(VOICE + SUBMIT)))).toBe('ready');
  expect(mistral.state(show(CHAT + form(VOICE + STOP)))).toBe('writing');
  expect(mistral.state(show(CHAT + form(STOP + SUBMIT)))).toBe('writing');
  expect(mistral.state(show(CHAT + form(VOICE + SUBMIT)))).toBe('ready');
  expect(mistral.state(show(`<a href="/login?x=1">Log in</a>${form(VOICE + SUBMIT)}`))).toBe('login');
  expect(mistral.state(show('<main>Something new</main>'))).toBe('unknown');
});

test('test_mistral_read_leaves_out_reasoning_buttons_and_icons', () => {
  expect(mistral.read(show(CHAT + form(VOICE + SUBMIT)))).toEqual([
    { role: 'user', markdown: 'Which fruit is best?\nRT-7k2m-1-done if nothing is left' },
    { role: 'assistant', markdown: 'Plums are **easy**, says [Plum](https://plum.example/):\n\n| Fruit |\n| --- |\n| Plum |\n\n```python\nprint("plum")\n```\n\nRT-7k2m-1-done' },
  ]);
});

test('test_mistral_chat_id_comes_from_the_address', () => {
  expect(mistral.chatIdFrom('https://chat.mistral.ai/work/0a1b2c3d-1111-4222-8333-444455556666')).toBe('0a1b2c3d-1111-4222-8333-444455556666');
  expect(mistral.chatIdFrom('https://chat.mistral.ai/work')).toBeNull();
});
