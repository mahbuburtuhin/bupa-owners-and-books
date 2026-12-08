import axe from 'axe-core';

/**
 * Runs axe over the whole document and returns readable violations ([] means none).
 * jsdom does no layout, so colour contrast can't be measured here. It's checked in a real
 * browser by the end-to-end tests instead.
 */
export async function axeViolations(root: Element = document.body): Promise<string[]> {
  const { violations } = await axe.run(root, {
    resultTypes: ['violations'],
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map(
    ({ id, help, nodes }) =>
      `${id}: ${help} → ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
  );
}
