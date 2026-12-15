import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Inline, Text, Strong, Lozenge, Spinner, SectionMessage } from '@forge/react';
import { invoke } from '@forge/bridge';

const RESULT = { passed: 'success', failed: 'removed', 'not-run': 'default' };
const SEV = { high: 'removed', medium: 'moved', low: 'default' };

function App() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    invoke('getIssueTrace')
      .then((r) => (r.error ? setErr(r.error) : setD(r)))
      .catch((e) => setErr(e.message || String(e)));
  }, []);

  if (err) return <Text>{err}</Text>;
  if (!d) return <Spinner />;

  const { row, risk, gaps } = d;
  if (!row && !risk && gaps.length === 0) {
    return <Text>This issue is not part of the trace model. Label it requirement, test or risk to include it.</Text>;
  }

  return (
    <Stack space="space.150">
      {gaps.length === 0 ? (
        <Lozenge appearance="success">No traceability gaps</Lozenge>
      ) : (
        <Stack space="space.075">
          {gaps.map((g, i) => (
            <SectionMessage key={i} appearance={g.severity === 'high' ? 'error' : 'warning'} title={g.title}>
              <Text>{g.detail}</Text>
              <Text size="small">{g.clause}</Text>
            </SectionMessage>
          ))}
        </Stack>
      )}
      {row ? (
        <Stack space="space.050">
          <Strong>Verified by</Strong>
          {row.tests.length ? (
            row.tests.map((t) => (
              <Inline key={t.key} space="space.050">
                <Text>{t.key}</Text>
                <Lozenge appearance={RESULT[t.result]}>{t.result}</Lozenge>
                <Text>{t.summary}</Text>
              </Inline>
            ))
          ) : (
            <Lozenge appearance="removed">no test</Lozenge>
          )}
          <Strong>Controls risks</Strong>
          <Text>{row.risks.map((r) => `${r.key} ${r.summary}`).join('; ') || 'None'}</Text>
        </Stack>
      ) : null}
      {risk ? (
        <Stack space="space.050">
          <Inline space="space.050">
            <Strong>Risk state</Strong>
            <Lozenge appearance={risk.state === 'controlled' ? 'success' : SEV.high}>{risk.state}</Lozenge>
          </Inline>
          <Text>Controlled by: {risk.controls.join(', ') || 'nothing yet'}</Text>
        </Stack>
      ) : null}
      <Text size="small">
        Project coverage {d.summary.coverage}% · {d.summary.gapCount} open gaps
      </Text>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
