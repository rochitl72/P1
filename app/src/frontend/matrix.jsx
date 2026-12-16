import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Stack,
  Inline,
  Heading,
  Text,
  Strong,
  Lozenge,
  Badge,
  Button,
  DynamicTable,
  ProgressBar,
  SectionMessage,
  Spinner,
  Link,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  Textfield,
  Label,
  LineChart,
  xcss,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

const SEV = { high: 'removed', medium: 'moved', low: 'default' };
const RESULT = { passed: 'success', failed: 'removed', 'not-run': 'default' };
const RISK = { controlled: 'success', unverified: 'moved', unmitigated: 'removed' };

const PROMPTS = {
  REQ_NO_TEST: (g) => `${g.issueKey} has no test. Propose a specific verification test for it and, once I confirm, create it.`,
  TEST_FAILED: (g) => `${g.issueKey} has a failing linked test. Explain the audit impact and the fastest way to resolve it.`,
  TEST_NOT_RUN: (g) => `${g.issueKey} has a linked test with no result. What should I do to close this gap?`,
  STALE_EVIDENCE: (g) => `${g.issueKey} changed after its test passed. Explain what must be re-verified and how to clear the flag.`,
  RISK_UNMITIGATED: (g) => `Risk ${g.issueKey} has no risk control. Suggest the best existing requirement to control it, or wording for a new one.`,
  RISK_CONTROL_UNVERIFIED: (g) => `Risk ${g.issueKey} is controlled by requirements without a passing test. What is the shortest path to verified control?`,
  ORPHAN_TEST: (g) => `Test ${g.issueKey} is not linked to any requirement. Which requirement should it trace to, or should it be removed?`,
};

const openRovo = async (prompt) => {
  try {
    await rovo.open({ type: 'forge', agentName: 'TraceGuard Auditor', agentKey: 'traceguard-auditor', prompt });
  } catch (e) {
    // Rovo disabled or unsupported surface: nothing else to do
  }
};

const card = xcss({
  padding: 'space.200',
  borderRadius: 'border.radius.200',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  minWidth: '160px',
});

function Stat({ label, value, sub, appearance }) {
  return (
    <Box xcss={card}>
      <Stack space="space.050">
        <Text size="small">{label}</Text>
        <Heading as="h2">{value}</Heading>
        {sub ? <Lozenge appearance={appearance || 'default'}>{sub}</Lozenge> : null}
      </Stack>
    </Box>
  );
}

const IssueLink = ({ base, k }) => (base ? <Link href={`${base}/browse/${k}`} openNewTab>{k}</Link> : <Text>{k}</Text>);

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(null);
  const [release, setRelease] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await invoke('getMatrix');
      if (d.error) setError(d.error);
      setData(d);
    } catch (e) {
      setError(e.message || String(e));
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const publish = async () => {
    setPublishing(true);
    setPublished(null);
    try {
      const r = await invoke('publishEvidence', { release });
      setPublished(r);
    } catch (e) {
      setPublished({ error: e.message || String(e) });
    }
    setPublishing(false);
  };

  if (loading && !data) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner />
        <Text>Building the traceability matrix from live Jira data…</Text>
      </Inline>
    );
  }
  if (error) {
    return (
      <SectionMessage appearance="error" title="TraceGuard could not read this project">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const s = data.summary;
  if (s.requirements === 0) {
    return (
      <SectionMessage appearance="information" title="No traceable items yet">
        <Text>
          TraceGuard reads Jira issues labelled <Strong>requirement</Strong>, <Strong>test</Strong> and <Strong>risk</Strong>, and the
          links between them. Add those labels and link tests and risks to requirements, or load the InsulinPump demo from Jira
          settings, Apps, TraceGuard setup.
        </Text>
      </SectionMessage>
    );
  }

  const gapRows = data.gaps.map((g, i) => ({
    key: `g${i}`,
    cells: [
      { key: 'sev', content: <Lozenge appearance={SEV[g.severity]}>{g.severity}</Lozenge> },
      { key: 'issue', content: <IssueLink base={data.base} k={g.issueKey} /> },
      {
        key: 'finding',
        content: (
          <Stack space="space.025">
            <Strong>{g.title}</Strong>
            <Text>{g.detail}</Text>
          </Stack>
        ),
      },
      { key: 'std', content: <Text size="small">{g.clause}</Text> },
      {
        key: 'fix',
        content: (
          <Button appearance="subtle" onClick={() => openRovo((PROMPTS[g.type] || PROMPTS.REQ_NO_TEST)(g))}>
            Fix with Rovo
          </Button>
        ),
      },
    ],
  }));

  const trend = (data.history || []).flatMap((h) => {
    const date = new Date(h.t).toISOString().slice(5, 10);
    return [
      { date, value: h.coverage, series: 'Requirement coverage %' },
      { date, value: h.riskCoverage, series: 'Risk control coverage %' },
    ];
  });

  const matrixRows = data.matrix.map((m) => ({
    key: m.key,
    cells: [
      { key: 'k', content: <IssueLink base={data.base} k={m.key} /> },
      {
        key: 's',
        content: (
          <Inline space="space.050" shouldWrap>
            <Text>{m.summary}</Text>
            {m.safety ? <Lozenge appearance="new">safety</Lozenge> : null}
          </Inline>
        ),
      },
      {
        key: 't',
        content: m.tests.length ? (
          <Stack space="space.025">
            {m.tests.map((t) => (
              <Inline key={t.key} space="space.050">
                <IssueLink base={data.base} k={t.key} />
                <Lozenge appearance={RESULT[t.result]}>{t.result}</Lozenge>
              </Inline>
            ))}
          </Stack>
        ) : (
          <Lozenge appearance="removed">no test</Lozenge>
        ),
      },
      { key: 'r', content: <Text>{m.risks.map((r) => r.key).join(', ') || '–'}</Text> },
      {
        key: 'v',
        content: m.verified ? <Lozenge appearance="success">verified</Lozenge> : <Lozenge appearance="removed">{`${m.gapCount} gap(s)`}</Lozenge>,
      },
    ],
  }));

  const riskRows = data.risks.map((r) => ({
    key: r.key,
    cells: [
      { key: 'k', content: <IssueLink base={data.base} k={r.key} /> },
      { key: 's', content: <Text>{r.summary}</Text> },
      { key: 'sev', content: <Text>{r.severity || '–'}</Text> },
      { key: 'c', content: <Text>{r.controls.join(', ') || '–'}</Text> },
      { key: 'st', content: <Lozenge appearance={RISK[r.state]}>{r.state}</Lozenge> },
    ],
  }));

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading as="h1">TraceGuard</Heading>
          <Text>Live traceability for {data.projectKey}: requirements → tests → risks, checked against IEC 62304 and ISO 14971.</Text>
        </Stack>
        <Inline space="space.100">
          <Button appearance="primary" onClick={() => openRovo(`Are we audit ready for project ${data.projectKey}? Walk me through the highest-severity gaps first.`)}>
            Ask TraceGuard Auditor
          </Button>
          <Button onClick={load} isDisabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
        </Inline>
      </Inline>

      <SectionMessage
        appearance={s.auditReady ? 'success' : 'warning'}
        title={s.auditReady ? 'Audit ready' : `Not audit ready: ${s.bySeverity.high} high-severity gap(s)`}
      >
        <Text>
          {s.verifiedRequirements} of {s.requirements} requirements fully verified, {s.controlledRisks} of {s.risks} risks have a verified
          control. Ask the TraceGuard Auditor agent in Rovo to explain and fix the gaps.
        </Text>
      </SectionMessage>

      <Inline space="space.200" shouldWrap>
        <Stat label="Requirement coverage" value={`${s.coverage}%`} sub={`${s.verifiedRequirements}/${s.requirements} verified`} appearance={s.coverage >= 90 ? 'success' : 'moved'} />
        <Stat label="Risk control coverage" value={`${s.riskCoverage}%`} sub={`${s.controlledRisks}/${s.risks} controlled`} appearance={s.riskCoverage >= 90 ? 'success' : 'moved'} />
        <Stat label="Open gaps" value={`${s.gapCount}`} sub={`${s.bySeverity.high} high`} appearance={s.bySeverity.high ? 'removed' : 'success'} />
        <Stat label="Tests in scope" value={`${s.tests}`} />
      </Inline>
      {trend.length > 2 ? (
        <LineChart
          data={trend}
          xAccessor="date"
          yAccessor="value"
          colorAccessor="series"
          title="Audit-readiness trend"
          subtitle="Coverage over time, recorded each time this page or the agent checks the project"
          height={260}
          hideMenu
        />
      ) : null}
      <ProgressBar value={s.coverage / 100} appearance={s.auditReady ? 'success' : 'default'} ariaLabel="Requirement coverage" />

      <Tabs id="tg-tabs">
        <TabList>
          <Tab>
            Gaps <Badge appearance={s.bySeverity.high ? 'important' : 'default'}>{s.gapCount}</Badge>
          </Tab>
          <Tab>Traceability matrix</Tab>
          <Tab>Risk controls</Tab>
          <Tab>Evidence pack</Tab>
        </TabList>
        <TabPanel>
          <Box paddingBlock="space.200">
            <DynamicTable
              head={{ cells: [{ key: 'sev', content: 'Severity' }, { key: 'issue', content: 'Item' }, { key: 'finding', content: 'Finding' }, { key: 'std', content: 'Standard' }, { key: 'fix', content: '' }] }}
              rows={gapRows}
              emptyView="No gaps. Every requirement is verified and every risk is controlled."
            />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <DynamicTable
              head={{ cells: [{ key: 'k', content: 'Requirement' }, { key: 's', content: 'Summary' }, { key: 't', content: 'Tests' }, { key: 'r', content: 'Risks' }, { key: 'v', content: 'Status' }] }}
              rows={matrixRows}
              rowsPerPage={25}
            />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <DynamicTable
              head={{ cells: [{ key: 'k', content: 'Risk' }, { key: 's', content: 'Hazardous situation' }, { key: 'sev', content: 'Severity' }, { key: 'c', content: 'Controls' }, { key: 'st', content: 'State' }] }}
              rows={riskRows}
            />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.150">
              <Text>
                Publish a point-in-time evidence page to Confluence with the verdict, gaps, traceability matrix, risk controls and a
                sign-off table for your design history file.
              </Text>
              <Label labelFor="release">Release (optional)</Label>
              <Textfield id="release" placeholder="e.g. 2.1" value={release} onChange={(e) => setRelease(e.target.value)} />
              <Inline>
                <Button appearance="primary" onClick={publish} isDisabled={publishing}>
                  {publishing ? 'Publishing…' : 'Publish evidence page'}
                </Button>
              </Inline>
              {published && published.error ? (
                <SectionMessage appearance="error" title="Could not publish">
                  <Text>{published.error}</Text>
                </SectionMessage>
              ) : null}
              {published && !published.error ? (
                <SectionMessage appearance="success" title="Evidence page published">
                  <Text>
                    {published.url ? <Link href={published.url} openNewTab>{published.title}</Link> : published.title} in space {published.space}.
                  </Text>
                </SectionMessage>
              ) : null}
            </Stack>
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
