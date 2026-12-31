import { JSDOM } from 'jsdom';
import { beforeAll, expect, test, vi } from 'vitest';
import { drawMarkdown } from '../../src/page/markdown.ts';

beforeAll(() => {
  const { document, DOMParser } = new JSDOM('').window;
  vi.stubGlobal('document', document);
  vi.stubGlobal('DOMParser', DOMParser);
});

test('test_answer_is_drawn_with_its_format', () => {
  const box = drawMarkdown('1\\. **Better air:** less\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |');
  expect(box.querySelector('p')!.textContent).toBe('1. Better air: less');
  expect(box.querySelector('strong')!.textContent).toBe('Better air:');
  expect(box.querySelectorAll('li')).toHaveLength(2);
  expect(box.querySelectorAll('td')).toHaveLength(2);
});

test('test_answer_cannot_bring_code_or_load_anything', () => {
  const box = drawMarkdown(
    '<img src="https://bad.example/a.png" onerror="x()"><script>x()</script>\n\n![a](https://bad.example/b.png)\n\n[c](javascript:x())\n\n[d](https://good.example)\n\n<iframe src="https://bad.example"></iframe>',
  );
  expect(box.querySelectorAll('img, script, iframe, [onerror]')).toHaveLength(0);
  const links = [...box.querySelectorAll('a')];
  expect(links.every((link) => /^https:/.test(link.href) && link.rel === 'noopener noreferrer')).toBe(true);
});

test('test_pictures_show_only_from_the_site_of_a_chatbot', () => {
  const box = drawMarkdown('![a](https://images.openai.com/a?purpose=inline)\n\n![b](https://images.openai.com/b)\n\nText\n\n![c](https://bad.example/c.png) ![d](/d.png)');
  expect([...box.querySelectorAll('.pictures')].map((group) => group.querySelectorAll('a > img').length)).toEqual([2]);
  expect([...box.querySelectorAll('img')].every((image) => image.referrerPolicy === 'no-referrer' || image.getAttribute('referrerpolicy') === 'no-referrer')).toBe(true);
  expect(box.querySelector<HTMLAnchorElement>('a[href="https://bad.example/c.png"]')!.textContent).toBe('c');
});
