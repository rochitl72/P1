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
const RISK = { controlled: 'success', unverified: 'moved', unmitigated: 'removed', accepted: 'inprogress' };

const PROMPTS = {
  REQ_NO_TEST: (g) => `${g.issueKey} has no test. Propose a specific verification test for it and, once I confirm, create it.`,
  TEST_FAILED: (g) => `${g.issueKey} has a failing linked test. Explain the audit impact and the fastest way to resolve it.`,
  TEST_NOT_RUN: (g) => `${g.issueKey} has a linked test (${g.relatedKey || 'see trace'}) with no result. What must I run, and how do I record the result with its build?`,
  STALE_EVIDENCE: (g) =>
    `Review the latest change to ${g.issueKey} using get-change-impact. Is it editorial or substantive? Which linked tests must be re-run, and with which boundary values?`,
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

const tone = {
  good: xcss({ padding: 'space.200', borderRadius: 'border.radius.200', backgroundColor: 'color.background.success', minWidth: '180px' }),
  warn: xcss({ padding: 'space.200', borderRadius: 'border.radius.200', backgroundColor: 'color.background.warning', minWidth: '180px' }),
  bad: xcss({ padding: 'space.200', borderRadius: 'border.radius.200', backgroundColor: 'color.background.danger', minWidth: '180px' }),
  neutral: xcss({ padding: 'space.200', borderRadius: 'border.radius.200', backgroundColor: 'color.background.neutral', minWidth: '180px' }),
};

const node = (bg) =>
  xcss({ padding: 'space.150', borderRadius: 'border.radius.200', backgroundColor: bg, minWidth: '200px' });
const nodeStyles = {
  you: node('color.background.neutral'),
  forge: node('color.background.information'),
  data: node('color.background.neutral'),
  ai: node('color.background.discovery'),
  out: node('color.background.success'),
};

function Node({ kind, title, children }) {
  return (
    <Box xcss={nodeStyles[kind]}>
      <Stack space="space.050">
        <Strong>{title}</Strong>
        {children}
      </Stack>
    </Box>
  );
}

const Arrow = ({ label }) => (
  <Inline space="space.100" alignInline="center">
    <Text>↓ {label}</Text>
  </Inline>
);

function HowItWorks() {
  return (
    <Box paddingBlock="space.200">
      <Stack space="space.200">
        <Heading as="h3">How TraceGuard works</Heading>
        <Text>
          Everything runs inside Atlassian on Forge. Your Jira data is read live, checked by plain deterministic code (no model guesses
          about facts), and the Rovo agent only explains and acts on those results.
        </Text>

        <Inline space="space.150" shouldWrap>
          <Node kind="you" title="1. You or your auditor">
            <Text size="small">Opens the TraceGuard project page, asks the Rovo agent a question, or edits a requirement in Jira.</Text>
          </Node>
          <Node kind="ai" title="2. Rovo agent: TraceGuard Auditor">
            <Text size="small">
              Chat in Jira and Confluence. Calls 8 actions for facts and fixes, cites IEC 62304 / ISO 14971, reviews requirement changes, and
              asks you before any write. Ships with the Rovo skill traceguard-audit-review.
            </Text>
          </Node>
          <Node kind="ai" title="2b. MCP server (rovo:mcp)">
            <Text size="small">
              5 tools for other AI clients: audit readiness, requirement trace, change impact, create a test, publish evidence. Anything that
              can raise the verdict (record a result, link a risk control, waive a change) stays in Rovo behind its confirm card.
            </Text>
          </Node>
        </Inline>
        <Arrow label="actions and UI resolvers call" />

        <Node kind="forge" title="3. Forge app (Atlassian-hosted, runs as the user)">
          <Text size="small">
            Gap engine in plain JavaScript: 7 gap types (no test, failed test, test not run, stale evidence, unmitigated risk, unverified
            control, orphan test), each with its standard clause, safety-critical items first. Change-impact guardrail: an edit that changes
            numbers, units, limits, obligation words, negations or conditions can never be waived as editorial. Live guard: an issue-updated
            event flags a requirement edited after its test passed. Forge key-value storage keeps change decisions, settings and coverage
            history.
          </Text>
        </Node>
        <Arrow label="REST with the user's own permissions" />

        <Inline space="space.150" shouldWrap>
          <Node kind="data" title="Jira: source of truth">
            <Text size="small">
              Issues labelled requirement / test / risk, issue links, changelog (to detect edits after a pass), result labels, and verification
              records stored as issue properties (searchable in JQL as tgResult, tgBuild, tgTester, tgRecordedAt).
            </Text>
          </Node>
          <Node kind="data" title="Confluence: audit evidence">
            <Text size="small">
              One page per release, updated in place: provenance, SHA-256 input hash, verdict, gaps, matrix, risks, change decisions,
              verification records. Page history is the audit trail.
            </Text>
          </Node>
        </Inline>
        <Arrow label="results shown as" />

        <Inline space="space.150" shouldWrap>
          <Node kind="out" title="Project page">
            <Text size="small">Verdict, coverage, trend chart, gaps with Fix with Rovo buttons.</Text>
          </Node>
          <Node kind="out" title="Issue panel">
            <Text size="small">Gaps and test state on each requirement, test or risk.</Text>
          </Node>
          <Node kind="out" title="Evidence page">
            <Text size="small">Point-in-time proof an auditor can read without Jira.</Text>
          </Node>
        </Inline>

        <SectionMessage appearance="information" title="Trust and cost">
          <Text>
            Facts come from code, not from a language model. Code limits the AI: the agent can propose, but the guardrail refuses unsafe
            waivers and a named person confirms every decision. No infrastructure, no external AI keys, and data stays on Atlassian. Checks
            (this page, the issue panel, the live guard, the evidence pack) use zero Rovo credits; only conversations with the agent use the
            site's existing Rovo credits.
          </Text>
        </SectionMessage>
      </Stack>
    </Box>
  );
}

function Stat({ label, value, sub, kind }) {
  return (
    <Box xcss={tone[kind || 'neutral']}>
      <Stack space="space.050">
        <Text size="small">{label}</Text>
        <Heading as="h2">{value}</Heading>
        {sub ? <Lozenge appearance="default">{sub}</Lozenge> : null}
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

  const firstRecorded = (data.history || []).find((h) => h.source !== 'sample');
  const hasSample = (data.history || []).some((h) => h.source === 'sample');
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
              <Inline key={t.key} space="space.050" alignBlock="center">
                <IssueLink base={data.base} k={t.key} />
                <Lozenge appearance={RESULT[t.result]}>{t.result}</Lozenge>
                {t.verification?.build ? <Text size="small">{`build ${t.verification.build}`}</Text> : null}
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
        content: (
          <Stack space="space.025">
            {m.verified ? <Lozenge appearance="success">verified</Lozenge> : <Lozenge appearance="removed">{`${m.gapCount} gap(s)`}</Lozenge>}
            {m.impactDecision ? (
              <Text size="small">{`Change: ${m.impactDecision.decision} (${m.impactDecision.actorName}, ${String(m.impactDecision.at).slice(0, 10)})`}</Text>
            ) : null}
          </Stack>
        ),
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

      {s.truncated ? (
        <SectionMessage appearance="warning" title="Analysed the first 2,000 trace items">
          <Text>This project has more requirement, test and risk issues than TraceGuard reads in one pass. The verdict covers only those.</Text>
        </SectionMessage>
      ) : null}
      <SectionMessage
        appearance={s.auditReady ? 'success' : 'warning'}
        title={s.auditReady ? 'Audit ready' : `Not audit ready: ${s.bySeverity.high} high-severity gap(s)`}
      >
        <Text>
          {s.verifiedRequirements} of {s.requirements} requirements fully verified, {s.controlledRisks} of {s.risks} risks have a verified
          control. Use Fix with Rovo on any gap, or ask the TraceGuard Auditor agent to walk you through them.
        </Text>
      </SectionMessage>

      <Inline space="space.200" shouldWrap>
        <Stat label="Requirement coverage" value={`${s.coverage}%`} sub={`${s.verifiedRequirements}/${s.requirements} verified`} kind={s.coverage >= 90 ? 'good' : 'warn'} />
        <Stat label="Risk control coverage" value={`${s.riskCoverage}%`} sub={`${s.controlledRisks}/${s.risks - (s.acceptedRisks || 0)} controlled${s.acceptedRisks ? `, ${s.acceptedRisks} accepted` : ''}`} kind={s.riskCoverage >= 90 ? 'good' : 'warn'} />
        <Stat label="Open gaps" value={`${s.gapCount}`} sub={`${s.bySeverity.high} high, ${s.bySeverity.medium || 0} medium, ${s.bySeverity.low || 0} low`} kind={s.bySeverity.high ? 'bad' : 'good'} />
        <Stat label="Tests in scope" value={`${s.tests}`} sub="traced to requirements" kind="neutral" />
      </Inline>
      <ProgressBar value={s.coverage / 100} appearance={s.auditReady ? 'success' : 'default'} ariaLabel="Requirement coverage" />

      <Tabs id="tg-tabs">
        <TabList>
          <Tab>
            Gaps <Badge appearance={s.bySeverity.high ? 'important' : 'default'}>{s.gapCount}</Badge>
          </Tab>
          <Tab>Traceability matrix</Tab>
          <Tab>Risk controls</Tab>
          <Tab>Trend</Tab>
          <Tab>Evidence pack</Tab>
          <Tab>How it works</Tab>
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
            {s.acceptedRisks ? (
              <Text size="small">
                Accepted risks carry the label risk-acceptable and need no control. Record the rationale for each in the risk management file
                (ISO 14971 clause 6).
              </Text>
            ) : null}
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            {trend.length > 2 ? (
        <LineChart
          data={trend}
          xAccessor="date"
          yAccessor="value"
          colorAccessor="series"
          title="Audit-readiness trend"
          subtitle="Coverage over time, recorded when this page is opened and once a day by a scheduled check"
          height={260}
          hideMenu
        />
            ) : (
              <Text>The trend chart appears after a few checks of this project.</Text>
            )}
            {hasSample ? (
              <Text size="small">
                Includes 7 days of sample history created by the demo loader
                {firstRecorded ? `; points from ${new Date(firstRecorded.t).toISOString().slice(0, 10)} on are recorded` : ''}.
              </Text>
            ) : null}
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.150">
              <Text>
                Publish the evidence pack to Confluence: one page per release, updated in place, with provenance (who, when, engine version,
                SHA-256 input hash), verdict, gaps, traceability matrix, risk controls, change decisions and verification records. Publishing
                again adds a page version, so page history is the audit trail.
              </Text>
              <Label labelFor="release">Release (optional)</Label>
              <Textfield id="release" placeholder="e.g. 2.1" defaultValue="" onChange={(e) => setRelease(e.target.value)} />
              <Inline>
                <Button appearance="primary" onClick={publish} isDisabled={publishing}>
                  {publishing ? 'Publishing…' : 'Publish evidence page'}
                </Button>
              </Inline>
              {published && published.error ? (
                <SectionMessage appearance="error" title="Could not publish">
                  <Text>{published.message || published.error}</Text>
                </SectionMessage>
              ) : null}
              {published && !published.error ? (
                <SectionMessage appearance="success" title={published.created ? 'Evidence page published' : `Evidence page updated to version ${published.version}`}>
                  <Text>
                    {published.url ? <Link href={published.url} openNewTab>{published.title}</Link> : published.title} in space {published.space}.
                  </Text>
                  <Text size="small">{`Input hash ${published.hash}`}</Text>
                </SectionMessage>
              ) : null}
            </Stack>
          </Box>
        </TabPanel>
        <TabPanel>
          <HowItWorks />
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
