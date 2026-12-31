/** Another chatbot cannot see the pictures of an answer, and their long addresses only get in its way. */
export const withoutPictures = (answer: string): string =>
  answer.replace(/!\[([^\]]*)\]\([^)\s]*\)/g, (_, name: string) => (name ? `[${name}]` : '')).replace(/\n{3,}/g, '\n\n').trim();
