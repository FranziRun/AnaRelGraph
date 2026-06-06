import Graph from "graphology";
import type { AppDataset, AppNode } from "./types";
import { getEntityIcon } from "./icons";

export type ConnectionMode = "all" | "in" | "out";

const LOCAL_EDGE_COLOR = "rgba(99, 102, 241, 0.75)";
export const DEFAULT_EDGE_COLOR = "rgba(74, 85, 104, 0.38)";

export function createGraph(dataset: AppDataset): Graph {
  const graph = new Graph({ type: dataset.metadata.directed ? "directed" : "undirected" });
  const isLocal = dataset.metadata.source === "local workspace" || dataset.metadata.source === "local import";

  for (const node of dataset.nodes) {
    const icon = getEntityIcon(node.type);
    graph.addNode(node.id, {
      ...node.attributes,
      label: node.label,
      x: node.x,
      y: node.y,
      size: node.size,
      color: node.color,
      type: icon ? "image" : "circle",
      image: icon,
      entityType: node.type,
      highlighted: false,
    });
  }

  for (const edge of dataset.edges) {
    if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
    graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
      ...edge.attributes,
      label: edge.label,
      size: Math.max(0.5, Math.min(4, Math.log2(edge.weight + 1))),
      color: isLocal ? LOCAL_EDGE_COLOR : DEFAULT_EDGE_COLOR,
      type: "arrow",
      linkType: edge.type,
      weight: edge.weight,
    });
  }

  return graph;
}

export function getTopConnected(dataset: AppDataset, limit = 8) {
  return getRankedConnected(dataset, "all", limit);
}

export function getConnectionStats(dataset: AppDataset) {
  const stats = new Map<string, { in: number; out: number; all: number }>();

  for (const node of dataset.nodes) {
    stats.set(node.id, { in: 0, out: 0, all: 0 });
  }

  for (const edge of dataset.edges) {
    const source = stats.get(edge.source);
    const target = stats.get(edge.target);
    if (source) {
      source.out += 1;
      source.all += 1;
    }
    if (target) {
      target.in += 1;
      target.all += 1;
    }
  }

  return stats;
}

export function getRankedConnected(dataset: AppDataset, mode: ConnectionMode, limit = 10) {
  const stats = getConnectionStats(dataset);
  return [...dataset.nodes]
    .sort((a, b) => (stats.get(b.id)?.[mode] ?? 0) - (stats.get(a.id)?.[mode] ?? 0))
    .slice(0, limit)
    .map((node) => ({ node, score: stats.get(node.id)?.[mode] ?? 0 }));
}

export function findNode(dataset: AppDataset | null, id: string | null): AppNode | null {
  if (!dataset || !id) return null;
  return dataset.nodes.find((node) => node.id === id) ?? null;
}

export function shortestUndirectedNodePath(graph: Graph, start: string, end: string) {
  if (!graph.hasNode(start) || !graph.hasNode(end)) return null;
  if (start === end) return [start];

  const queue = [start];
  const previous = new Map<string, string | null>([[start, null]]);

  for (let index = 0; index < queue.length; index += 1) {
    const node = queue[index];
    for (const neighbor of graph.neighbors(node)) {
      if (previous.has(neighbor)) continue;
      previous.set(neighbor, node);
      if (neighbor === end) {
        const path = [end];
        let cursor: string | null = node;
        while (cursor) {
          path.push(cursor);
          cursor = previous.get(cursor) ?? null;
        }
        return path.reverse();
      }
      queue.push(neighbor);
    }
  }

  return null;
}
