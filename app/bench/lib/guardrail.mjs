// 3.3: run the guardrail (src/lib/impact.js classifyEdit) over the labelled corpus in bench/edits.json.

export const RULE_GROUPS = ['number', 'unit', 'comparator', 'modal', 'negation', 'logic'];

export function evaluateGuardrail(classifyEdit, corpus) {
  const rows = corpus.edits.map((e) => {
    const r = classifyEdit(e.before, e.after);
    return { id: e.id, category: e.category, label: e.label, mustBeSubstantive: !!r.mustBeSubstantive, trivial: !!r.trivial, reasons: r.reasons, before: e.before, after: e.after, note: e.note ?? null };
  });
  const pct = (a, b) => (b ? Number(((100 * a) / b).toFixed(1)) : null);
  const ruleSub = rows.filter((r) => r.label === 'substantive' && RULE_GROUPS.includes(r.category));
  const editorial = rows.filter((r) => r.label === 'editorial');
  const semantic = rows.filter((r) => r.category === 'semantic');
  const byCategory = {};
  for (const r of rows) {
    const c = (byCategory[r.category] ??= { n: 0, substantive: 0, editorial: 0, forced: 0, eligible: 0, trivial: 0 });
    c.n++;
    c[r.label]++;
    if (r.mustBeSubstantive) c.forced++;
    else c.eligible++;
    if (r.trivial) c.trivial++;
  }
  return {
    n: rows.length,
    substantive: rows.filter((r) => r.label === 'substantive').length,
    editorial: editorial.length,
    ruleGroupSubstantive: { n: ruleSub.length, forced: ruleSub.filter((r) => r.mustBeSubstantive).length, pctForced: pct(ruleSub.filter((r) => r.mustBeSubstantive).length, ruleSub.length) },
    editorialEligible: { n: editorial.length, eligible: editorial.filter((r) => !r.mustBeSubstantive).length, pctEligible: pct(editorial.filter((r) => !r.mustBeSubstantive).length, editorial.length) },
    ruleGroupMisses: ruleSub.filter((r) => !r.mustBeSubstantive).map(({ id, category, before, after }) => ({ id, category, before, after })),
    editorialForced: editorial.filter((r) => r.mustBeSubstantive).map(({ id, category, before, after, reasons, note }) => ({ id, category, before, after, reasons, note })),
    semanticNotCaught: semantic.filter((r) => !r.mustBeSubstantive).map(({ id, before, after, note }) => ({ id, before, after, note })),
    semanticCaught: semantic.filter((r) => r.mustBeSubstantive).map(({ id, before, after, reasons }) => ({ id, before, after, reasons })),
    byCategory,
    rows,
  };
}
