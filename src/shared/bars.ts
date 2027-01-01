/** The same formula without the sign that ends the cell of a table. */
export const withoutBars = (tex: string): string => tex.replace(/\\\|/g, '\\Vert{}').replace(/\|/g, '\\vert{}');
