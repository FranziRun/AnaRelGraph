export type AppNode = {
  id: string;
  label: string;
  type: string;
  x: number;
  y: number;
  size: number;
  color: string;
  attributes: Record<string, string | number | boolean>;
};

export type AppEdge = {
  id: string;
  source: string;
  target: string;
  label: string;
  type: string;
  directed: boolean;
  weight: number;
  attributes: Record<string, string | number | boolean>;
};

export type AppDataset = {
  metadata: {
    id: string;
    name: string;
    description: string;
    source: string;
    directed: boolean;
    temporal: boolean;
    generatedAt: string;
    nodeCount: number;
    edgeCount: number;
  };
  nodes: AppNode[];
  edges: AppEdge[];
};

export type DatasetOption = {
  id: string;
  label: string;
  file: string;
};

