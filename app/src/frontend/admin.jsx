import React, { useState } from 'react';
import ForgeReconciler, { Stack, Inline, Heading, Text, Strong, Button, Textfield, Label, SectionMessage, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';

const STEPS = [
  ['project', 'Create or find the Jira project'],
  ['issues', 'Create 22 requirements, 20 tests and 10 risks'],
  ['links', 'Link tests and risk controls to requirements'],
  ['stale', 'Edit one requirement after its test passed'],
];

function App() {
  const [projectKey, setProjectKey] = useState('IPUMP');
  const [log, setLog] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  const run = async () => {
    setRunning(true);
    setError(null);
    setLog([]);
    try {
      for (const [step, label] of STEPS) {
        setLog((l) => [...l, `${label}…`]);
        const r = await invoke('seedStep', { step, projectKey });
        setLog((l) => [...l.slice(0, -1), `✓ ${label}: ${r.message || 'done'}`]);
      }
      setLog((l) => [...l, `Done. Open the ${projectKey} project and choose TraceGuard in the sidebar, or ask the TraceGuard Auditor agent in Rovo.`]);
    } catch (e) {
      setError(e.message || String(e));
    }
    setRunning(false);
  };

  return (
    <Stack space="space.200">
      <Heading as="h1">TraceGuard setup</Heading>
      <Text>
        TraceGuard reads Jira issues labelled <Strong>requirement</Strong>, <Strong>test</Strong> and <Strong>risk</Strong>, and the links
        between them. Tests record their result with the labels <Strong>result-pass</Strong> or <Strong>result-fail</Strong> (or a Done
        status). Risks carry a <Strong>severity-…</Strong> label.
      </Text>
      <Heading as="h3">Load the demo project</Heading>
      <Text>
        Creates "InsulinPump v2", a fictional insulin-dosing controller with safety limits modelled on open-source AndroidAPS and OpenAPS,
        including a few deliberate audit gaps for TraceGuard to find. Not for medical use. Safe to run twice: existing demo items are
        reused.
      </Text>
      <Label labelFor="pk">Project key</Label>
      <Textfield id="pk" value={projectKey} onChange={(e) => setProjectKey(e.target.value.toUpperCase())} />
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={run} isDisabled={running || !projectKey}>
          {running ? 'Loading demo…' : 'Load demo data'}
        </Button>
        {running ? <Spinner /> : null}
      </Inline>
      {log.length ? (
        <Stack space="space.050">
          {log.map((l, i) => (
            <Text key={i}>{l}</Text>
          ))}
        </Stack>
      ) : null}
      {error ? (
        <SectionMessage appearance="error" title="Demo setup stopped">
          <Text>{error}</Text>
          <Text>
            If the project could not be created, create a Kanban software project with key {projectKey} yourself, then run this again.
          </Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
