// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { claude } from '../../../src/plugins/claude/index.ts';

const BOX = '<div class="ProseMirror" contenteditable="true" data-testid="chat-input"></div>';
const page = (streaming: boolean): string => `<div data-test-render-count="2"><div data-testid="user-message"><p class="whitespace-pre-wrap">Which fruit is best?</p><p class="whitespace-pre-wrap">RT-7k2m-1-done if nothing is left</p></div></div>
<div data-test-render-count="1"><div data-is-streaming="${streaming}"><div class="font-claude-response"><div class="standard-markdown"><p>Plums are <strong>easy</strong>:</p><pre><code class="language-python">print("plum")
</code></pre></div><button>Search</button><div class="standard-markdown"><p>RT-7k2m-1-done</p></div></div></div></div>`;

function show(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

test('test_claude_state', () => {
  expect(claude.state(show(page(true) + BOX))).toBe('writing');
  expect(claude.state(show(page(false) + BOX))).toBe('ready');
  expect(claude.state(show(`${page(false)}${BOX}<button aria-label="Stop response"></button>`))).toBe('writing');
  expect(claude.state(show('<div class="main-wrapper" role="main"><div class="main-content"></div></div>'))).toBe('human-check');
  expect(claude.state(show('<main>Something new</main>'))).toBe('unknown');
});

test('test_claude_read_returns_question_and_markdown_answer', () => {
  expect(claude.read(show(page(false) + BOX))).toEqual([
    { role: 'user', markdown: 'Which fruit is best?\nRT-7k2m-1-done if nothing is left' },
    { role: 'assistant', markdown: 'Plums are **easy**:\n\n```python\nprint("plum")\n```\n\nRT-7k2m-1-done' },
  ]);
});

test('test_claude_chat_id_comes_from_the_address', () => {
  expect(claude.chatIdFrom('https://claude.ai/chat/0a1b2c3d-1111-4222-8333-444455556666')).toBe('0a1b2c3d-1111-4222-8333-444455556666');
  expect(claude.chatIdFrom('https://claude.ai/new')).toBeNull();
});
