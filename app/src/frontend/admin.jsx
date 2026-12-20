import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Inline, Heading, Text, Strong, Button, Textfield, Label, SectionMessage, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';

const STEPS = [
  ['project', 'Create or find the Jira project'],
  ['issues', 'Create 22 requirements, 20 tests and 10 risks'],
  ['links', 'Link tests and risk controls to requirements'],
  ['stale', 'Edit one requirement after its test passed'],
  ['space', 'Create the Confluence evidence space'],
  ['history', 'Add 7 days of sample coverage history for the trend chart (labelled as sample)'],
];

function App() {
  const [rawKey, setRawKey] = useState('IPUMP');
  const projectKey = rawKey.trim().toUpperCase();
  const [log, setLog] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [spaceKey, setSpaceKey] = useState('');
  const [settingsMsg, setSettingsMsg] = useState(null);
  const [savedSpace, setSavedSpace] = useState(null);

  const loadSettings = async (pk) => {
    if (!pk) return;
    try {
      const r = await invoke('getSettings', { projectKey: pk });
      setSavedSpace(r.evidenceSpaceKey || null);
    } catch {
      setSavedSpace(null);
    }
  };
  useEffect(() => {
    loadSettings(projectKey);
  }, [projectKey]);

  const saveSpace = async () => {
    setSettingsMsg(null);
    try {
      const r = await invoke('saveSettings', { projectKey, evidenceSpaceKey: spaceKey });
      setSavedSpace(r.evidenceSpaceKey || null);
      setSettingsMsg({ ok: true, text: r.message });
    } catch (e) {
      setSettingsMsg({ ok: false, text: e.message || String(e) });
    }
  };

  const createSpace = async () => {
    setSettingsMsg({ ok: true, text: 'Creating the space…' });
    try {
      const r = await invoke('createEvidenceSpace', { projectKey, spaceKey });
      setSavedSpace(r.spaceKey);
      setSettingsMsg({ ok: true, text: r.message });
    } catch (e) {
      setSettingsMsg({ ok: false, text: e.message || String(e) });
    }
  };

  const reset = async () => {
    setConfirmReset(false);
    setRunning(true);
    setError(null);
    setLog(['Deleting the demo issues…']);
    try {
      const r = await invoke('resetDemo', { projectKey });
      setLog([`✓ ${r.message}`]);
    } catch (e) {
      setError(e.message || String(e));
    }
    setRunning(false);
  };

  const run = async () => {
    setRunning(true);
    setError(null);
    setLog([]);
    try {
      for (const [step, label] of STEPS) {
        setLog((l) => [...l, `${label}…`]);
        let r = await invoke('seedStep', { step, projectKey });
        // The issues step creates a batch per call; keep calling until it is done.
        for (let i = 0; r?.more && i < 10; i++) {
          setLog((l) => [...l.slice(0, -1), `${label}: ${r.message}`]);
          r = await invoke('seedStep', { step, projectKey });
        }
        setLog((l) => [...l.slice(0, -1), `${r?.warning ? '⚠' : '✓'} ${label}: ${r.message || 'done'}`]);
      }
      loadSettings(projectKey);
      setLog((l) => [...l, `Done. Open the ${projectKey} project and choose TraceGuard in the sidebar, or ask the TraceGuard Auditor agent in Rovo.`]);
    } catch (e) {
      setError(e.message || String(e));
    }
    setRunning(false);
  };

  return (
    <Stack space="space.200">
      <Text>
        TraceGuard reads Jira issues labelled <Strong>requirement</Strong>, <Strong>test</Strong> and <Strong>risk</Strong>, and the links
        between them. Tests record their result with the labels <Strong>result-pass</Strong> or <Strong>result-fail</Strong>, or with a
        verification record (result, build, tester, date) written by the TraceGuard Auditor. A Done status alone is not a pass. Risks carry a <Strong>severity-…</Strong> label; a risk judged acceptable under ISO 14971
        carries <Strong>risk-acceptable</Strong>.
      </Text>
      <Heading as="h3">Load the demo project</Heading>
      <Text>
        Creates "InsulinPump v2", a fictional insulin-dosing controller with safety limits modelled on open-source AndroidAPS and OpenAPS,
        including a few deliberate audit gaps for TraceGuard to find. Not for medical use. Safe to run twice: existing demo items are
        reused.
      </Text>
      <Label labelFor="pk">Project key</Label>
      <Textfield id="pk" defaultValue="IPUMP" onChange={(e) => setRawKey(e.target.value)} />
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={run} isDisabled={running || !projectKey}>
          {running ? 'Loading demo…' : 'Load demo data'}
        </Button>
        {confirmReset ? (
          <>
            <Button appearance="danger" onClick={reset} isDisabled={running}>
              Yes, delete all issues in {projectKey}
            </Button>
            <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          </>
        ) : (
          <Button onClick={() => setConfirmReset(true)} isDisabled={running || !projectKey}>
            Reset demo
          </Button>
        )}
        {running ? <Spinner /> : null}
      </Inline>
      {confirmReset ? (
        <SectionMessage appearance="warning" title="This deletes every issue in the demo project">
          <Text>
            Only projects created by the demo loader can be reset. After resetting, click Load demo data to rebuild the original dataset.
          </Text>
        </SectionMessage>
      ) : null}
      {log.length ? (
        <Stack space="space.050">
          {log.map((l, i) => (
            <Text key={i}>{l}</Text>
          ))}
        </Stack>
      ) : null}
      <Heading as="h3">Evidence space</Heading>
      <Text>
        Evidence packs for {projectKey || 'a project'} are published to one Confluence space. TraceGuard never falls back to another space.
        Current setting: <Strong>{savedSpace || `none (a space with key ${projectKey || '…'} is used if it exists)`}</Strong>.
      </Text>
      <Label labelFor="space">Confluence space key</Label>
      <Textfield id="space" placeholder={projectKey || 'IPUMP'} onChange={(e) => setSpaceKey(e.target.value.trim().toUpperCase())} />
      <Inline space="space.100">
        <Button onClick={saveSpace} isDisabled={!projectKey}>
          Save evidence space
        </Button>
        <Button onClick={createSpace} isDisabled={!projectKey}>
          Create evidence space
        </Button>
      </Inline>
      {settingsMsg ? (
        <SectionMessage appearance={settingsMsg.ok ? 'information' : 'error'}>
          <Text>{settingsMsg.text}</Text>
        </SectionMessage>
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
