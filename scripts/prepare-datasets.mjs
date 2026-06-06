import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";

const rawDir = join(process.cwd(), "datasets/raw");
const publicDir = join(process.cwd(), "public/datasets");
mkdirSync(publicDir, { recursive: true });

function colorForIndex(index) {
  const palette = [
    "#2563eb",
    "#0f766e",
    "#d97706",
    "#7c3aed",
    "#dc2626",
    "#4d7c0f",
    "#0891b2",
    "#be123c",
  ];
  return palette[index % palette.length];
}

function deterministicPosition(id, radius = 12) {
  const n = Number(id);
  const angle = (n * 2.399963229728653) % (Math.PI * 2);
  const r = radius * Math.sqrt(((n * 9301 + 49297) % 233280) / 233280);
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
  };
}

async function readGzipLines(filePath, onLine) {
  const rl = createInterface({
    input: createReadStream(filePath).pipe(createGunzip()),
    crlfDelay: Infinity,
  });

  for await (const rawLine of rl) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    await onLine(line);
  }
}

function pickTopNodes(degrees, limit) {
  return new Set(
    [...degrees.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id),
  );
}

function buildGraph({ id, name, source, description, directed, candidateEdges, maxNodes, maxEdges, temporal }) {
  const degrees = new Map();
  for (const edge of candidateEdges) {
    degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
  }

  const selected = pickTopNodes(degrees, maxNodes);
  const filteredEdges = [];
  const usedNodes = new Set();

  for (const edge of candidateEdges) {
    if (!selected.has(edge.source) || !selected.has(edge.target)) continue;
    filteredEdges.push(edge);
    usedNodes.add(edge.source);
    usedNodes.add(edge.target);
    if (filteredEdges.length >= maxEdges) break;
  }

  const maxDegree = Math.max(1, ...[...usedNodes].map((node) => degrees.get(node) ?? 1));
  const nodes = [...usedNodes].map((nodeId) => {
    const degree = degrees.get(nodeId) ?? 1;
    const community = Number(nodeId) % 8;
    const position = deterministicPosition(nodeId, Math.max(8, Math.sqrt(usedNodes.size) * 0.75));

    return {
      id: nodeId,
      label: temporal ? `Mailbox ${nodeId}` : `Person ${nodeId}`,
      type: temporal ? "mailbox" : "person",
      x: position.x,
      y: position.y,
      size: 3 + Math.sqrt(degree / maxDegree) * 10,
      color: colorForIndex(community),
      attributes: {
        degree,
        community,
        source,
      },
    };
  });

  const edges = filteredEdges.map((edge, index) => ({
    id: `${id}-e${index}`,
    source: edge.source,
    target: edge.target,
    label: temporal ? "message" : "trusts",
    type: temporal ? "message" : "relationship",
    directed,
    weight: edge.weight ?? 1,
    attributes: temporal
      ? {
          timestamp: edge.timestamp,
          date: new Date(edge.timestamp * 1000).toISOString().slice(0, 10),
        }
      : {},
  }));

  return {
    metadata: {
      id,
      name,
      description,
      source,
      directed,
      temporal,
      generatedAt: new Date().toISOString(),
      nodeCount: nodes.length,
      edgeCount: edges.length,
    },
    nodes,
    edges,
  };
}

async function prepareEpinions() {
  const edges = [];
  await readGzipLines(join(rawDir, "soc-Epinions1.txt.gz"), (line) => {
    const [source, target] = line.split(/\s+/);
    if (source && target && source !== target) edges.push({ source, target });
  });

  const variants = [
    ["epinions-small", 350, 1200],
    ["epinions-demo", 1800, 6500],
  ];

  for (const [id, maxNodes, maxEdges] of variants) {
    const graph = buildGraph({
      id,
      name: id === "epinions-small" ? "Epinions Small" : "Epinions Demo",
      source: "SNAP soc-Epinions1",
      description: "Directed trust network sample for social graph exploration.",
      directed: true,
      candidateEdges: edges,
      maxNodes,
      maxEdges,
      temporal: false,
    });
    writeFileSync(join(publicDir, `${id}.json`), JSON.stringify(graph));
    console.log(`${id}: ${graph.metadata.nodeCount} nodes, ${graph.metadata.edgeCount} edges`);
  }
}

async function prepareEmail() {
  const eventMap = new Map();

  await readGzipLines(join(rawDir, "email-Eu-core-temporal.txt.gz"), (line) => {
    const [source, target, timestampRaw] = line.split(/\s+/);
    if (!source || !target || source === target) return;
    const timestamp = Number(timestampRaw);
    const key = `${source}->${target}`;
    const existing = eventMap.get(key);
    if (existing) {
      existing.weight += 1;
      existing.timestamp = Math.min(existing.timestamp, timestamp);
    } else {
      eventMap.set(key, { source, target, timestamp, weight: 1 });
    }
  });

  const edges = [...eventMap.values()].sort((a, b) => b.weight - a.weight);
  const variants = [
    ["email-temporal-small", 250, 1200],
    ["email-temporal-demo", 750, 4200],
  ];

  for (const [id, maxNodes, maxEdges] of variants) {
    const graph = buildGraph({
      id,
      name: id === "email-temporal-small" ? "Email Temporal Small" : "Email Temporal Demo",
      source: "SNAP email-Eu-core-temporal",
      description: "Temporal email communication sample aggregated by sender and recipient.",
      directed: true,
      candidateEdges: edges,
      maxNodes,
      maxEdges,
      temporal: true,
    });
    writeFileSync(join(publicDir, `${id}.json`), JSON.stringify(graph));
    console.log(`${id}: ${graph.metadata.nodeCount} nodes, ${graph.metadata.edgeCount} edges`);
  }
}

await prepareEpinions();
await prepareEmail();

