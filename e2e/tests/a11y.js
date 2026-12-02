import AxeBuilder from '@axe-core/playwright';

// WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's own best-practice rules.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

export const COLOR_SCHEMES = ['light', 'dark'];

function describeViolation(violation) {
  const nodes = violation.nodes
    .map((node) => {
      const summary = (node.failureSummary ?? '').split('\n').slice(0, 3).join(' ');
      const html = node.html.length > 140 ? `${node.html.slice(0, 140)}...` : node.html;
      return `    - ${node.target.join(' ')}\n      ${html}\n      ${summary}`;
    })
    .join('\n');

  return `  [${violation.impact}] ${violation.id}: ${violation.help}\n  ${violation.helpUrl}\n${nodes}`;
}

// Runs axe on the page as it is right now. Returns '' when it is clean, otherwise a
// readable report, so a test can collect several pages and fail once with all of them.
export async function auditPage(page, label) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();

  if (violations.length === 0) {
    return '';
  }

  return `${label}: ${violations.length} rule(s) failed\n${violations.map(describeViolation).join('\n')}`;
}

// Collects the reports of several audits in one test. Call `check(label)` on each page
// or state, then `done()` once: it fails with every problem found, not only the first.
export function createAudit(page, scheme) {
  const problems = [];

  return {
    async check(label) {
      const report = await auditPage(page, `${label} (${scheme})`);
      if (report) {
        problems.push(report);
      }
    },
    report() {
      return problems.join('\n\n');
    },
  };
}
