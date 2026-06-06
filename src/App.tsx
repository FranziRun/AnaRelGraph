import {
  Activity,
  BookOpen,
  CheckCheck,
  ChevronRight,
  CircleDot,
  Database,
  Download,
  Eye,
  Focus,
  GitBranch,
  Info,
  Link,
  MousePointer2,
  Network,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  Users,
  Waves,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Sigma from "sigma";
import Graph from "graphology";
import FA2Layout from "graphology-layout-forceatlas2/worker";
import betweennessModule from "graphology-metrics/centrality/betweenness";
import louvain from "graphology-communities-louvain";
import { NodeImageProgram } from "@sigma/node-image";
import { DATASETS } from "./datasets";
import {
  createGraph,
  DEFAULT_EDGE_COLOR,
  findNode,
  getConnectionStats,
  getRankedConnected,
  shortestUndirectedNodePath,
  type ConnectionMode,
} from "./graph";
import type { AppDataset, AppEdge, AppNode } from "./types";
import { preloadIcons } from "./icons";

type LoadState = "idle" | "loading" | "ready" | "error";
type LayoutMode = "source" | "community" | "circular";
type EditMode = "select" | "add-node" | "add-link";

const ENTITY_TYPES = [
  { id: "person", label: "Personne", color: "#195a8f" },
  { id: "phone", label: "Téléphone", color: "#059669" },
  { id: "bank", label: "Banque", color: "#d97706" },
  { id: "location", label: "Localisation", color: "#dc2626" },
  { id: "document", label: "Document", color: "#7c3aed" },
  { id: "org", label: "Organisation", color: "#0891b2" },
  { id: "vehicle", label: "Véhicule", color: "#6b7280" },
] as const;

const LINK_TYPES = [
  { id: "relationship", label: "Relation" },
  { id: "call", label: "Appel" },
  { id: "transaction", label: "Transaction" },
  { id: "message", label: "Message" },
  { id: "owns", label: "Possession" },
] as const;

function formatNumber(value: number) {
  return new Intl.NumberFormat("fr-FR").format(value);
}

// ── Tutorial system ────────────────────────────────────────────────────────────

type TutorialCtx = {
  selectedNodeLabel: string | null;
  pathLen: number;
  fa2Running: boolean;
  betweennessActive: boolean;
  timePercent: number;
  visibleNodes: number;
  datasetNodeCount: number;
  datasetEdgeCount: number;
  focusDone: boolean;
  inlineEditDone: boolean;
  communityFilter: string;
  minDegree: number;
  currentDatasetId: string;
};

type TutorialStep = {
  text: (ctx: TutorialCtx) => string;
  check?: (ctx: TutorialCtx) => boolean; // auto-advance when true
};

const TUTORIAL_STEPS: Record<"social" | "temporal" | "blank", TutorialStep[]> = {
  // ── Réseau social ─────────────────────────────────────────────────────────
  // Dataset : Epinions Demo (1 164 personnes, 6 500 liens de confiance)
  social: [
    {
      text: () =>
        "Réseau Epinions — 1 164 personnes, 6 500 relations de confiance en ligne. " +
        "Les nœuds plus grands sont les hubs les plus influents. " +
        "Cliquez sur l'un d'eux pour commencer l'exploration.",
      check: (ctx) => ctx.selectedNodeLabel !== null,
    },
    {
      text: (ctx) =>
        `${ctx.selectedNodeLabel} sélectionné·e. ` +
        "Le panneau droite affiche ses liens entrants (confiance reçue) et sortants (confiance accordée). " +
        "Cliquez 'Voisinage 1-hop' (bas du canvas) pour isoler son réseau direct.",
      check: (ctx) => ctx.focusDone,
    },
    {
      text: () =>
        "Voisinage isolé — seules les connexions directes restent visibles. " +
        "Lancez ForceAtlas2 (panneau gauche → Layouts) : l'algorithme sépare physiquement " +
        "les sous-groupes par forces d'attraction et de répulsion.",
      check: (ctx) => ctx.fa2Running,
    },
    {
      text: () =>
        "Les clusters se distinguent visuellement. " +
        "Arrêtez ForceAtlas2, puis activez Centralité Betweenness — " +
        "les nœuds grossissent selon leur rôle de pont entre communautés.",
      check: (ctx) => ctx.betweennessActive,
    },
    {
      text: () =>
        "Les brokers critiques du réseau sont maintenant identifiés par leur taille. " +
        "Cliquez Réinitialiser (topbar) pour revenir au graphe complet, " +
        "puis filtrez par Communauté (panneau gauche → Filtres) pour isoler un groupe.",
      check: (ctx) => ctx.communityFilter !== "all",
    },
    {
      text: (ctx) =>
        `Communauté isolée — ${formatNumber(ctx.visibleNodes)} membres visibles. ` +
        "Sélectionnez deux nœuds éloignés dans ce groupe et calculez un Connecting Network " +
        "(panneau gauche, bas) pour trouver le chemin le plus court entre eux.",
      check: (ctx) => ctx.pathLen >= 2,
    },
    {
      text: (ctx) =>
        `Connexion en ${ctx.pathLen - 1} saut${ctx.pathLen > 2 ? "s" : ""} ! ` +
        "Le chemin est mis en évidence dans le graphe. " +
        "Vous avez exploré hubs, clusters, brokers et chemins dans un vrai réseau de confiance en ligne.",
    },
  ],

  // ── Temporalité ───────────────────────────────────────────────────────────
  // Dataset : Email Temporal Demo (673 boîtes mail, 4 200 échanges sur 491 jours)
  temporal: [
    {
      text: () =>
        "Réseau d'emails sur 491 jours — 673 boîtes mail, 4 200 échanges. " +
        "Glissez le curseur Période couverte (panneau gauche → Filtres) jusqu'à 10 % " +
        "pour remonter aux tous premiers échanges.",
      check: (ctx) => ctx.timePercent <= 15,
    },
    {
      text: (ctx) =>
        `À ${ctx.timePercent} % : ${formatNumber(ctx.visibleNodes)} boîtes actives seulement. ` +
        "Le réseau est encore épars — quelques pionniers communiquent. " +
        "Avancez le curseur jusqu'à 50 % pour voir la montée en charge.",
      check: (ctx) => ctx.timePercent >= 45,
    },
    {
      text: (ctx) =>
        `À mi-parcours : ${formatNumber(ctx.visibleNodes)} nœuds — le réseau se densifie rapidement. ` +
        "Remontez le curseur à 100 % pour afficher le graphe complet, " +
        "puis activez Centralité Betweenness pour identifier les relais d'information clés.",
      check: (ctx) => ctx.betweennessActive,
    },
    {
      text: () =>
        "Les relais critiques du réseau mail sont mis en évidence. " +
        "Cliquez sur l'un des plus gros nœuds pour l'inspecter, " +
        "puis cliquez Voisinage 1-hop (bas du canvas) pour voir tous ses correspondants.",
      check: (ctx) => ctx.focusDone,
    },
    {
      text: (ctx) =>
        `${ctx.selectedNodeLabel ?? "Ce nœud"} échange avec tous ces correspondants directs. ` +
        "Remontez le curseur Période dans le passé pour observer comment " +
        "ce hub a progressivement construit son réseau de communication.",
      check: (ctx) => ctx.timePercent <= 60,
    },
    {
      text: (ctx) =>
        `À ${ctx.timePercent} % cette boîte avait déjà ${formatNumber(ctx.visibleNodes)} correspondants. ` +
        "Cliquez Réinitialiser pour restaurer la vue complète — " +
        "puis filtrez par Degré minimum ≥ 5 pour ne garder que les mailboxes les plus actives.",
      check: (ctx) => ctx.minDegree >= 5,
    },
    {
      text: (ctx) =>
        `${formatNumber(ctx.visibleNodes)} boîtes très actives constituent le cœur du réseau. ` +
        "Cliquez Réinitialiser pour tout restaurer et explorer librement.",
    },
  ],

  // ── Page blanche ──────────────────────────────────────────────────────────
  // Dataset : graphe vierge — l'utilisateur construit de zéro
  blank: [
    {
      text: () =>
        "Graphe vierge — construisons un réseau d'enquête fictif. " +
        "Le mode + Entité est déjà actif. Choisissez le type Banque dans la palette " +
        "et cliquez sur le canvas pour placer votre première entité.",
      check: (ctx) => ctx.currentDatasetId === "blank-workspace" && ctx.datasetNodeCount >= 1,
    },
    {
      text: () =>
        "Banque placée. Changez le type en Personne (palette en haut du canvas) " +
        "et ajoutez deux personnes en cliquant à des endroits différents du canvas.",
      check: (ctx) => ctx.currentDatasetId === "blank-workspace" && ctx.datasetNodeCount >= 3,
    },
    {
      text: () =>
        "3 entités en place. Activez le mode Lien (bouton en haut du canvas), " +
        "puis cliquez sur une Personne (source) puis sur la Banque (cible) " +
        "pour créer un lien financier.",
      check: (ctx) => ctx.currentDatasetId === "blank-workspace" && ctx.datasetEdgeCount >= 1,
    },
    {
      text: () =>
        "Premier lien créé — une transaction ! " +
        "Reliez maintenant la deuxième Personne à la même Banque. " +
        "Les deux suspects convergent vers le même compte.",
      check: (ctx) => ctx.currentDatasetId === "blank-workspace" && ctx.datasetEdgeCount >= 2,
    },
    {
      text: () =>
        "Structure en étoile autour de la banque. " +
        "Double-cliquez sur un nœud pour éditer son label directement sur le canvas — " +
        "renommez la banque (ex : Crédit Fictif) et validez avec Entrée.",
      check: (ctx) => ctx.inlineEditDone,
    },
    {
      text: () =>
        "Label mis à jour. Repassez en mode Sélection, " +
        "puis lancez ForceAtlas2 (panneau gauche → Layouts) quelques secondes " +
        "pour repositionner automatiquement les nœuds selon leur structure.",
      check: (ctx) => ctx.fa2Running,
    },
    {
      text: () =>
        "Nœuds repositionnés par la physique du réseau. " +
        "Cliquez Exporter (bas du canvas) pour télécharger ce graphe en JSON " +
        "— il peut être rechargé, enrichi et partagé à tout moment.",
    },
  ],
};

// ── Heat color for edge heatmap (gray→blue→red) ───────────────────────────────
function heatColor(t: number): string {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.5) {
    const s = c * 2;
    return `rgba(${Math.round(148+(59-148)*s)},${Math.round(163+(130-163)*s)},${Math.round(184+(246-184)*s)},${(0.2+s*0.45).toFixed(2)})`;
  }
  const s = (c - 0.5) * 2;
  return `rgba(${Math.round(59+(239-59)*s)},${Math.round(130+(68-130)*s)},${Math.round(246+(68-246)*s)},${(0.65+s*0.3).toFixed(2)})`;
}

function createBlankDataset(): AppDataset {
  return {
    metadata: {
      id: "blank-workspace",
      name: "Page blanche",
      description: "Graphe éditable créé localement.",
      source: "local workspace",
      directed: true,
      temporal: false,
      generatedAt: new Date().toISOString(),
      nodeCount: 0,
      edgeCount: 0,
    },
    nodes: [],
    edges: [],
  };
}

function nextId(prefix: string, existing: Set<string>) {
  let index = existing.size + 1;
  while (existing.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const rendererRef = useRef<Sigma | null>(null);
  const graphRef = useRef<Graph | null>(null);
  const dragNodeRef = useRef<string | null>(null);
  const fa2Ref = useRef<FA2Layout | null>(null);
  const origNodeAttrsRef = useRef<Map<string, { size: number; color: string; community: string }>>(new Map());

  // Edit mode refs for use in sigma event closures
  const editModeRef = useRef<EditMode>("select");
  const addNodeTypeRef = useRef("person");
  const addLinkTypeRef = useRef("relationship");
  const linkSourceRef = useRef<string | null>(null);

  const [datasetId, setDatasetId] = useState(DATASETS[0].id);
  const [dataset, setDataset] = useState<AppDataset | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<AppNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<AppEdge | null>(null);
  const [query, setQuery] = useState("");
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>("all");
  const [minDegree, setMinDegree] = useState(0);
  const [communityFilter, setCommunityFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [timePercent, setTimePercent] = useState(100);
  const [visibleCounts, setVisibleCounts] = useState({ nodes: 0, edges: 0 });
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("source");
  const [pathStartId, setPathStartId] = useState<string | null>(null);
  const [pathEndId, setPathEndId] = useState<string | null>(null);
  const [pathNodeIds, setPathNodeIds] = useState<string[]>([]);
  const [analysisMessage, setAnalysisMessage] = useState("Sélectionne deux entités pour calculer un connecting network.");
  const [focusMessage, setFocusMessage] = useState("Aucun sous-graphe isolé.");
  const [activeScenario, setActiveScenario] = useState<"social" | "temporal" | "blank" | null>(null);
  const [demoMessage, setDemoMessage] = useState("Choisis un scénario ou explore librement le graphe.");
  const [nodeDraft, setNodeDraft] = useState({ label: "Nouvelle entité", type: "person", properties: "{}" });
  const [edgeDraft, setEdgeDraft] = useState({ label: "relation", type: "relationship", properties: "{}" });

  // Icons preloaded state
  const [iconsReady, setIconsReady] = useState(false);

  // Tutorial state
  const [tutorialStep, setTutorialStep] = useState(-1);
  const [focusDone, setFocusDone] = useState(false);
  const [inlineEditDone, setInlineEditDone] = useState(false);

  // Analysis state
  const [fa2Running, setFa2Running] = useState(false);
  const [betweennessActive, setBetweennessActive] = useState(false);
  const [edgeHeatmap, setEdgeHeatmap] = useState(false);
  const [louvainApplied, setLouvainApplied] = useState(false);

  // Timeline playback
  const [isPlaying, setIsPlaying] = useState(false);
  const playIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Direct manipulation state
  const [editMode, setEditMode] = useState<EditMode>("select");
  const [addNodeType, setAddNodeType] = useState("person");
  const [addLinkType, setAddLinkType] = useState("relationship");
  const [linkSource, setLinkSource] = useState<string | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{ nodeId: string; label: string; x: number; y: number } | null>(null);

  // Sync refs on every render so sigma closures always read fresh values
  editModeRef.current = editMode;
  addNodeTypeRef.current = addNodeType;
  addLinkTypeRef.current = addLinkType;
  linkSourceRef.current = linkSource;

  const datasetOption = useMemo(
    () => DATASETS.find((item) => item.id === datasetId) ?? DATASETS[0],
    [datasetId],
  );

  useEffect(() => {
    if (!selectedNode) return;
    const editableProperties = { ...selectedNode.attributes };
    delete editableProperties.degree;
    delete editableProperties.community;
    setNodeDraft({
      label: selectedNode.label,
      type: selectedNode.type,
      properties: JSON.stringify(editableProperties, null, 2),
    });
  }, [selectedNode]);

  useEffect(() => {
    if (!selectedEdge) return;
    setEdgeDraft({
      label: selectedEdge.label,
      type: selectedEdge.type,
      properties: JSON.stringify(selectedEdge.attributes, null, 2),
    });
  }, [selectedEdge]);

  useEffect(() => {
    let cancelled = false;
    setLoadState("loading");
    setError(null);
    setSelectedNode(null);
    setSelectedEdge(null);
    setPathStartId(null);
    setPathEndId(null);
    setPathNodeIds([]);
    setAnalysisMessage("Sélectionne deux entités pour calculer un connecting network.");
    setFocusMessage("Aucun sous-graphe isolé.");

    if (datasetId === "blank-workspace") {
      setDataset(createBlankDataset());
      setLoadState("ready");
      return () => {
        cancelled = true;
      };
    }

    fetch(datasetOption.file)
      .then((response) => {
        if (!response.ok) throw new Error(`Dataset introuvable: ${datasetOption.file}`);
        return response.json() as Promise<AppDataset>;
      })
      .then((loaded) => {
        if (cancelled) return;
        setDataset(loaded);
        setLoadState("ready");
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setDataset(null);
        setLoadState("error");
        setError(reason instanceof Error ? reason.message : "Erreur de chargement");
      });

    return () => {
      cancelled = true;
    };
  }, [datasetId, datasetOption]);

  useEffect(() => {
    if (!dataset || !activeScenario) return;
    if (activeScenario === "social" && dataset.metadata.id.includes("epinions")) {
      setConnectionMode("all");
      setMinDegree(0);
      setCommunityFilter("all");
      setTypeFilter("all");
      setTimePercent(100);
      setDemoMessage("Scénario social: repère les acteurs les plus connectés, isole leur voisinage, puis cherche un chemin.");
    }
    if (activeScenario === "temporal" && dataset.metadata.id.includes("email")) {
      setConnectionMode("all");
      setMinDegree(0);
      setCommunityFilter("all");
      setTypeFilter("all");
      setTimePercent(100);
      setDemoMessage("Scénario temporel: fais varier la période couverte et observe les communications visibles.");
    }
    if (activeScenario === "blank" && dataset.metadata.id === "blank-workspace") {
      setMinDegree(0);
      setCommunityFilter("all");
      setTypeFilter("all");
      setTimePercent(100);
      setDemoMessage("Scénario page blanche: choisis un type, clique sur le canvas pour créer une entité, puis relie-les.");
    }
  }, [activeScenario, dataset]);

  // Escape key: cancel current mode or inline edit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (inlineEdit) {
          setInlineEdit(null);
          return;
        }
        if (editMode !== "select") {
          setEditMode("select");
          setLinkSource(null);
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [editMode, inlineEdit]);

  // Preload entity type icons once on mount
  useEffect(() => {
    preloadIcons(64).then(() => setIconsReady(true));
  }, []);

  // Focus the inline input when it appears
  useEffect(() => {
    if (inlineEdit) {
      setTimeout(() => inlineInputRef.current?.focus(), 0);
    }
  }, [inlineEdit]);

  const addNodeAtPosition = useCallback((type: string, position: { x: number; y: number }) => {
    const entityType = ENTITY_TYPES.find((t) => t.id === type) ?? ENTITY_TYPES[0];
    setDataset((current) => {
      const base = current ?? createBlankDataset();
      const ids = new Set(base.nodes.map((n) => n.id));
      const id = nextId("node", ids);
      const newNode: AppNode = {
        id,
        label: `${entityType.label} ${base.nodes.length + 1}`,
        type,
        x: position.x,
        y: position.y,
        size: 8,
        color: entityType.color,
        attributes: { degree: 0, community: base.nodes.length % 8 },
      };
      return {
        ...base,
        metadata: {
          ...base.metadata,
          id: base.metadata.id === "blank-workspace" ? "local-workspace" : base.metadata.id,
          name: base.metadata.name === "Page blanche" ? "Graphe local" : base.metadata.name,
          source: "local workspace",
          nodeCount: base.nodes.length + 1,
          edgeCount: base.edges.length,
        },
        nodes: [...base.nodes, newNode],
      };
    });
  }, []);

  const createLinkBetween = useCallback((sourceId: string, targetId: string, type: string) => {
    const linkTypeDef = LINK_TYPES.find((l) => l.id === type);
    setDataset((current) => {
      if (!current) return current;
      const ids = new Set(current.edges.map((e) => e.id));
      const id = nextId("edge", ids);
      const newEdge: AppEdge = {
        id,
        source: sourceId,
        target: targetId,
        label: linkTypeDef?.label ?? "Relation",
        type,
        directed: true,
        weight: 1,
        attributes: {},
      };
      return {
        ...current,
        metadata: {
          ...current.metadata,
          source: current.metadata.source === "local workspace" ? "local workspace" : current.metadata.source,
          edgeCount: current.edges.length + 1,
          nodeCount: current.nodes.length,
        },
        edges: [...current.edges, newEdge],
      };
    });
  }, []);

  // Refs so sigma closures can call these without re-running the effect
  const addNodeAtPositionRef = useRef(addNodeAtPosition);
  addNodeAtPositionRef.current = addNodeAtPosition;
  const createLinkBetweenRef = useRef(createLinkBetween);
  createLinkBetweenRef.current = createLinkBetween;

  const confirmInlineEdit = useCallback((nodeId: string, newLabel: string) => {
    const trimmed = newLabel.trim();
    setInlineEdit(null);
    if (!trimmed) return;
    setInlineEditDone(true);
    setDataset((current) => {
      if (!current) return current;
      return {
        ...current,
        nodes: current.nodes.map((n) => (n.id === nodeId ? { ...n, label: trimmed } : n)),
      };
    });
    const graph = graphRef.current;
    if (graph?.hasNode(nodeId)) {
      graph.setNodeAttribute(nodeId, "label", trimmed);
      rendererRef.current?.refresh();
    }
  }, []);

  useEffect(() => {
    if (!containerRef.current || !dataset || !iconsReady) return;

    // Reset link source and FA2 when sigma is (re)created
    setLinkSource(null);
    linkSourceRef.current = null;
    setInlineEdit(null);
    fa2Ref.current?.stop();
    fa2Ref.current = null;
    setFa2Running(false);
    setBetweennessActive(false);
    setEdgeHeatmap(false);
    setLouvainApplied(false);

    rendererRef.current?.kill();
    const graph = createGraph(dataset);
    graphRef.current = graph;

    // Snapshot original node visual attrs for fullReset
    const origMap = new Map<string, { size: number; color: string; community: string }>();
    graph.forEachNode((node, attrs) => {
      origMap.set(node, { size: attrs.size, color: attrs.color, community: String(attrs.community ?? "") });
    });
    origNodeAttrsRef.current = origMap;

    const renderer = new Sigma(graph, containerRef.current, {
      allowInvalidContainer: true,
      renderEdgeLabels: dataset.edges.length <= 200,
      defaultEdgeType: "arrow",
      labelDensity: 0.08,
      labelRenderedSizeThreshold: 8,
      zIndex: true,
      nodeProgramClasses: {
        image: NodeImageProgram,
      },
    });

    renderer.on("clickNode", ({ node }) => {
      const mode = editModeRef.current;

      if (mode === "add-link") {
        const source = linkSourceRef.current;
        if (!source) {
          setLinkSource(node);
          // Highlight source node
          graph.forEachNode((n) => graph.setNodeAttribute(n, "highlighted", false));
          graph.setNodeAttribute(node, "highlighted", true);
          renderer.refresh();
        } else if (source !== node) {
          createLinkBetweenRef.current(source, node, addLinkTypeRef.current);
          setLinkSource(null);
          graph.forEachNode((n) => graph.setNodeAttribute(n, "highlighted", false));
          renderer.refresh();
        }
        return;
      }

      // Select mode
      const found = dataset.nodes.find((item) => item.id === node) ?? null;
      setSelectedNode(found);
      setSelectedEdge(null);
      highlightNeighborhood(node);
    });

    renderer.on("doubleClickNode", ({ node, event }) => {
      event.preventSigmaDefault();
      const found = dataset.nodes.find((item) => item.id === node);
      if (!found) return;
      const pos = renderer.graphToViewport({ x: found.x, y: found.y });
      setInlineEdit({ nodeId: node, label: found.label, x: pos.x, y: pos.y });
    });

    renderer.on("downNode", ({ node, event }) => {
      if (dataset.metadata.source !== "local workspace" && dataset.metadata.source !== "local import") return;
      dragNodeRef.current = node;
      event.preventSigmaDefault();
    });

    renderer.on("moveBody", ({ event }) => {
      const node = dragNodeRef.current;
      if (!node) return;
      const position = renderer.viewportToGraph({ x: event.x, y: event.y });
      graph.setNodeAttribute(node, "x", position.x);
      graph.setNodeAttribute(node, "y", position.y);
      setDataset((current) => {
        if (!current) return current;
        return {
          ...current,
          nodes: current.nodes.map((item) => item.id === node ? { ...item, x: position.x, y: position.y } : item),
        };
      });
      renderer.refresh({ skipIndexation: true });
    });

    renderer.getMouseCaptor().on("mouseup", () => {
      dragNodeRef.current = null;
    });

    renderer.on("clickEdge", ({ edge }) => {
      const found = dataset.edges.find((item) => item.id === edge) ?? null;
      setSelectedEdge(found);
      setSelectedNode(null);
    });

    renderer.on("clickStage", ({ event }) => {
      if (editModeRef.current === "add-node") {
        const position = renderer.viewportToGraph({ x: event.x, y: event.y });
        addNodeAtPositionRef.current(addNodeTypeRef.current, position);
        return;
      }
      setSelectedNode(null);
      setSelectedEdge(null);
      clearHighlight();
    });

    rendererRef.current = renderer;

    return () => {
      fa2Ref.current?.stop();
      fa2Ref.current = null;
      renderer.kill();
      rendererRef.current = null;
      graphRef.current = null;
    };
  }, [dataset, iconsReady]);

  const clearHighlight = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.forEachNode((node) => graph.setNodeAttribute(node, "highlighted", false));
    graph.forEachEdge((edge) => graph.setEdgeAttribute(edge, "color", "rgba(74, 85, 104, 0.34)"));
    rendererRef.current?.refresh();
  }, []);

  const resetVisibility = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.forEachNode((node) => graph.setNodeAttribute(node, "hidden", false));
    graph.forEachEdge((edge) => graph.setEdgeAttribute(edge, "hidden", false));
    setMinDegree(0);
    setCommunityFilter("all");
    setTypeFilter("all");
    setTimePercent(100);
    setFocusMessage("Aucun sous-graphe isolé.");
    rendererRef.current?.refresh();
    rendererRef.current?.getCamera().animatedReset();
  }, []);

  const fullReset = useCallback(() => {
    const graph = graphRef.current;

    // Stop FA2
    fa2Ref.current?.stop();
    fa2Ref.current = null;
    setFa2Running(false);

    // Restore original node sizes, colors, communities
    if (graph && origNodeAttrsRef.current.size > 0) {
      graph.forEachNode((node) => {
        const orig = origNodeAttrsRef.current.get(node);
        if (orig) {
          graph.setNodeAttribute(node, "size", orig.size);
          graph.setNodeAttribute(node, "color", orig.color);
          graph.setNodeAttribute(node, "community", orig.community);
        }
      });
    }
    setBetweennessActive(false);
    setLouvainApplied(false);

    // Restore edge colors
    if (graph) {
      graph.forEachEdge((edge) => graph.setEdgeAttribute(edge, "color", DEFAULT_EDGE_COLOR));
    }
    setEdgeHeatmap(false);

    // Reset all filters, show all nodes, recenter
    resetVisibility();

    // Restart tutorial at step 0 if in a demo
    if (activeScenario) {
      setTutorialStep(0);
      setFocusDone(false);
      setInlineEditDone(false);
      setSelectedNode(null);
      setSelectedEdge(null);
      setPathNodeIds([]);
      setPathStartId(null);
      setPathEndId(null);
    }
  }, [resetVisibility, activeScenario]);

  const highlightNeighborhood = useCallback((nodeId: string) => {
    const graph = graphRef.current;
    if (!graph || !graph.hasNode(nodeId)) return;
    const neighbors = new Set(graph.neighbors(nodeId));
    neighbors.add(nodeId);

    graph.forEachNode((node) => {
      const active = neighbors.has(node);
      graph.setNodeAttribute(node, "highlighted", active);
      graph.setNodeAttribute(node, "zIndex", active ? 10 : 0);
    });

    graph.forEachEdge((edge, attributes, source, target) => {
      const active = neighbors.has(source) && neighbors.has(target);
      graph.setEdgeAttribute(edge, "color", active ? "rgba(15, 23, 42, 0.82)" : "rgba(148, 163, 184, 0.16)");
      graph.setEdgeAttribute(edge, "zIndex", active ? 8 : 0);
    });

    rendererRef.current?.refresh();
  }, []);

  const highlightPath = useCallback((path: string[]) => {
    const graph = graphRef.current;
    if (!graph) return;
    const nodes = new Set(path);
    const pathPairs = new Set(path.slice(1).map((node, index) => `${path[index]}->${node}`));
    const reversePairs = new Set(path.slice(1).map((node, index) => `${node}->${path[index]}`));

    graph.forEachNode((node) => {
      const active = nodes.has(node);
      graph.setNodeAttribute(node, "highlighted", active);
      graph.setNodeAttribute(node, "zIndex", active ? 20 : 0);
    });

    graph.forEachEdge((edge, attributes, source, target) => {
      const active = pathPairs.has(`${source}->${target}`) || reversePairs.has(`${source}->${target}`);
      graph.setEdgeAttribute(edge, "color", active ? "rgba(220, 38, 38, 0.92)" : "rgba(148, 163, 184, 0.12)");
      graph.setEdgeAttribute(edge, "size", active ? 3 : Math.max(0.5, Math.min(4, Math.log2(Number(attributes.weight ?? 1) + 1))));
      graph.setEdgeAttribute(edge, "zIndex", active ? 20 : 0);
    });

    rendererRef.current?.refresh();
  }, []);

  const focusNode = useCallback((node: AppNode) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    setSelectedNode(node);
    highlightNeighborhood(node.id);
    renderer.getCamera().animate({ x: node.x, y: node.y, ratio: 0.18 }, { duration: 450 });
  }, [highlightNeighborhood]);

  const isolateNeighborhood = useCallback((nodeId: string, depth = 1) => {
    const graph = graphRef.current;
    if (!graph || !graph.hasNode(nodeId)) return;
    const visible = new Set<string>([nodeId]);
    let frontier = new Set<string>([nodeId]);

    for (let level = 0; level < depth; level += 1) {
      const next = new Set<string>();
      frontier.forEach((node) => {
        graph.neighbors(node).forEach((neighbor) => {
          if (!visible.has(neighbor)) next.add(neighbor);
          visible.add(neighbor);
        });
      });
      frontier = next;
    }

    let visibleEdges = 0;
    graph.forEachNode((node) => graph.setNodeAttribute(node, "hidden", !visible.has(node)));
    graph.forEachEdge((edge, attributes, source, target) => {
      const show = visible.has(source) && visible.has(target);
      graph.setEdgeAttribute(edge, "hidden", !show);
      if (show) visibleEdges += 1;
    });

    setFocusMessage(`${visible.size} entités et ${visibleEdges} liens dans le voisinage ${depth}-hop.`);
    setFocusDone(true);
    rendererRef.current?.refresh();
    rendererRef.current?.getCamera().animatedReset();
  }, []);

  const exportVisibleSubgraph = useCallback(() => {
    const graph = graphRef.current;
    if (!graph || !dataset) return;
    const visibleNodeIds = new Set<string>();
    graph.forEachNode((node, attributes) => {
      if (!attributes.hidden) visibleNodeIds.add(node);
    });
    const visibleEdgeIds = new Set<string>();
    graph.forEachEdge((edge, attributes, source, target) => {
      if (!attributes.hidden && visibleNodeIds.has(source) && visibleNodeIds.has(target)) visibleEdgeIds.add(edge);
    });

    const payload = {
      metadata: {
        ...dataset.metadata,
        exportedAt: new Date().toISOString(),
        exportType: "visible-subgraph",
        nodeCount: visibleNodeIds.size,
        edgeCount: visibleEdgeIds.size,
      },
      nodes: dataset.nodes.filter((node) => visibleNodeIds.has(node.id)),
      edges: dataset.edges.filter((edge) => visibleEdgeIds.has(edge.id)),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${dataset.metadata.id}-visible-subgraph.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [dataset]);

  const saveCurrentGraph = useCallback(() => {
    if (!dataset) return;
    const payload = {
      ...dataset,
      metadata: {
        ...dataset.metadata,
        savedAt: new Date().toISOString(),
        nodeCount: dataset.nodes.length,
        edgeCount: dataset.edges.length,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${dataset.metadata.id || "ana-rel-graph"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [dataset]);

  const parseProperties = useCallback((raw: string) => {
    try {
      const parsed = JSON.parse(raw || "{}");
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed as Record<string, string | number | boolean> : {};
    } catch {
      return {};
    }
  }, []);

  const addNode = useCallback(() => {
    setDataset((current) => {
      const base = current ?? createBlankDataset();
      const ids = new Set(base.nodes.map((node) => node.id));
      const id = nextId("node", ids);
      const positionSeed = base.nodes.length + 1;
      const entityType = ENTITY_TYPES.find((t) => t.id === nodeDraft.type);
      const newNode: AppNode = {
        id,
        label: nodeDraft.label.trim() || id,
        type: nodeDraft.type.trim() || "entity",
        x: Math.cos(positionSeed * 2.399963229728653) * Math.max(3, Math.sqrt(base.nodes.length + 1)),
        y: Math.sin(positionSeed * 2.399963229728653) * Math.max(3, Math.sqrt(base.nodes.length + 1)),
        size: 8,
        color: entityType?.color ?? "#195a8f",
        attributes: {
          degree: 0,
          community: base.nodes.length % 8,
          ...parseProperties(nodeDraft.properties),
        },
      };
      return {
        ...base,
        metadata: {
          ...base.metadata,
          id: base.metadata.id === "blank-workspace" ? "local-workspace" : base.metadata.id,
          name: base.metadata.name === "Page blanche" ? "Graphe local" : base.metadata.name,
          source: "local workspace",
          nodeCount: base.nodes.length + 1,
          edgeCount: base.edges.length,
        },
        nodes: [...base.nodes, newNode],
      };
    });
  }, [nodeDraft, parseProperties]);

  const loadDemoScenario = useCallback((scenario: "social" | "temporal" | "blank") => {
    setActiveScenario(scenario);
    setTutorialStep(0);
    setFocusDone(false);
    setInlineEditDone(false);
    setSelectedNode(null);
    setSelectedEdge(null);
    setPathNodeIds([]);
    setPathStartId(null);
    setPathEndId(null);
    setBetweennessActive(false);
    if (scenario === "social") {
      setDatasetId("epinions-demo");
    }
    if (scenario === "temporal") {
      setDatasetId("email-temporal-demo");
    }
    if (scenario === "blank") {
      setDatasetId("blank-workspace");
      setEditMode("add-node");
    }
  }, []);

  const addEdge = useCallback(() => {
    if (!pathStartId || !pathEndId || pathStartId === pathEndId) {
      setAnalysisMessage("Définis deux entités différentes pour créer un lien.");
      return;
    }
    setDataset((current) => {
      if (!current) return current;
      const ids = new Set(current.edges.map((edge) => edge.id));
      const id = nextId("edge", ids);
      const newEdge = {
        id,
        source: pathStartId,
        target: pathEndId,
        label: edgeDraft.label.trim() || "relation",
        type: edgeDraft.type.trim() || "relationship",
        directed: true,
        weight: 1,
        attributes: parseProperties(edgeDraft.properties),
      };
      return {
        ...current,
        metadata: {
          ...current.metadata,
          source: current.metadata.source === "local workspace" ? "local workspace" : current.metadata.source,
          edgeCount: current.edges.length + 1,
          nodeCount: current.nodes.length,
        },
        edges: [...current.edges, newEdge],
      };
    });
  }, [edgeDraft, parseProperties, pathEndId, pathStartId]);

  const updateSelectedEdge = useCallback(() => {
    if (!selectedEdge) return;
    setDataset((current) => {
      if (!current) return current;
      return {
        ...current,
        edges: current.edges.map((edge) =>
          edge.id === selectedEdge.id
            ? {
                ...edge,
                label: edgeDraft.label.trim() || edge.label,
                type: edgeDraft.type.trim() || edge.type,
                attributes: {
                  ...edge.attributes,
                  ...parseProperties(edgeDraft.properties),
                },
              }
            : edge,
        ),
      };
    });
  }, [edgeDraft, parseProperties, selectedEdge]);

  const updateSelectedNode = useCallback(() => {
    if (!selectedNode) return;
    setDataset((current) => {
      if (!current) return current;
      return {
        ...current,
        nodes: current.nodes.map((node) =>
          node.id === selectedNode.id
            ? {
                ...node,
                label: nodeDraft.label.trim() || node.label,
                type: nodeDraft.type.trim() || node.type,
                attributes: {
                  ...node.attributes,
                  ...parseProperties(nodeDraft.properties),
                },
              }
            : node,
        ),
      };
    });
  }, [nodeDraft, parseProperties, selectedNode]);

  const handleImportFile = useCallback((file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result)) as AppDataset;
        if (!Array.isArray(imported.nodes) || !Array.isArray(imported.edges)) {
          throw new Error("Format de graphe invalide");
        }
        setDataset({
          ...imported,
          metadata: {
            ...imported.metadata,
            id: imported.metadata?.id || "imported-graph",
            name: imported.metadata?.name || file.name.replace(/\.json$/i, ""),
            description: imported.metadata?.description || "Graphe importé localement.",
            source: "local import",
            directed: imported.metadata?.directed ?? true,
            temporal: imported.metadata?.temporal ?? false,
            generatedAt: imported.metadata?.generatedAt || new Date().toISOString(),
            nodeCount: imported.nodes.length,
            edgeCount: imported.edges.length,
          },
        });
        setSelectedNode(null);
        setLoadState("ready");
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Impossible d'importer ce fichier");
        setLoadState("error");
      }
    };
    reader.readAsText(file);
  }, []);

  const applyLayout = useCallback((mode: LayoutMode) => {
    const graph = graphRef.current;
    if (!graph) return;
    setLayoutMode(mode);

    const nodes = graph.nodes();
    const radius = Math.max(10, Math.sqrt(nodes.length) * 0.85);
    const communities = new Map<number, string[]>();

    if (mode === "source") {
      nodes.forEach((node) => {
        const original = dataset?.nodes.find((item) => item.id === node);
        if (!original) return;
        graph.setNodeAttribute(node, "x", original.x);
        graph.setNodeAttribute(node, "y", original.y);
      });
    }

    if (mode === "circular") {
      nodes.forEach((node, index) => {
        const angle = (index / nodes.length) * Math.PI * 2;
        graph.setNodeAttribute(node, "x", Math.cos(angle) * radius);
        graph.setNodeAttribute(node, "y", Math.sin(angle) * radius);
      });
    }

    if (mode === "community") {
      nodes.forEach((node) => {
        const community = Number(graph.getNodeAttribute(node, "community") ?? 0);
        communities.set(community, [...(communities.get(community) ?? []), node]);
      });
      const groupCount = Math.max(1, communities.size);
      [...communities.entries()].forEach(([community, group], groupIndex) => {
        const centerAngle = (groupIndex / groupCount) * Math.PI * 2;
        const centerX = Math.cos(centerAngle) * radius;
        const centerY = Math.sin(centerAngle) * radius;
        const localRadius = Math.max(2, Math.sqrt(group.length) * 0.7);
        group.forEach((node, index) => {
          const angle = (index / group.length) * Math.PI * 2 + community * 0.2;
          graph.setNodeAttribute(node, "x", centerX + Math.cos(angle) * localRadius);
          graph.setNodeAttribute(node, "y", centerY + Math.sin(angle) * localRadius);
        });
      });
    }

    rendererRef.current?.refresh();
    rendererRef.current?.getCamera().animatedReset();
  }, [dataset]);

  const toggleForce = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;

    if (fa2Running) {
      fa2Ref.current?.stop();
      fa2Ref.current = null;
      setFa2Running(false);
      return;
    }

    const fa2 = new FA2Layout(graph, {
      settings: {
        gravity: 1,
        scalingRatio: 2,
        slowDown: 1 + Math.log(Math.max(1, graph.order)),
        barnesHutOptimize: graph.order > 500,
      },
    });
    fa2.start();
    fa2Ref.current = fa2;
    setFa2Running(true);
    setLayoutMode("source");
  }, [fa2Running]);

  const toggleBetweenness = useCallback(() => {
    const graph = graphRef.current;
    if (!graph || !dataset) return;

    if (betweennessActive) {
      graph.forEachNode((node) => {
        const original = dataset.nodes.find((n) => n.id === node);
        if (original) graph.setNodeAttribute(node, "size", original.size);
      });
      setBetweennessActive(false);
      rendererRef.current?.refresh();
      return;
    }

    const scores = betweennessModule(graph, { normalized: true });
    const values = Object.values(scores);
    const maxScore = Math.max(...values, 0.001);

    Object.entries(scores).forEach(([node, score]) => {
      const normalized = score / maxScore;
      graph.setNodeAttribute(node, "size", 4 + normalized * 22);
      graph.setNodeAttribute(node, "betweenness", score.toFixed(5));
    });

    setBetweennessActive(true);
    rendererRef.current?.refresh();
  }, [betweennessActive, dataset]);

  // ── Louvain community detection ────────────────────────────────────────────
  const runLouvain = useCallback(() => {
    const graph = graphRef.current;
    if (!graph || !dataset) return;

    // Louvain works on any graph type; wrap in try/catch for edge cases (empty graph, etc.)
    let communities: Record<string, number>;
    try {
      communities = louvain(graph, { resolution: 1 });
    } catch {
      return;
    }
    const palette = [
      "#3b82f6", "#10b981", "#f59e0b", "#ef4444",
      "#8b5cf6", "#06b6d4", "#f97316", "#84cc16",
      "#ec4899", "#14b8a6", "#a855f7", "#eab308",
    ];
    const colorMap = new Map<string, string>();
    let idx = 0;
    Object.values(communities).forEach((c) => {
      const key = String(c);
      if (!colorMap.has(key)) {
        colorMap.set(key, palette[idx % palette.length]);
        idx++;
      }
    });

    graph.forEachNode((node) => {
      const community = String(communities[node] ?? 0);
      const color = colorMap.get(community) ?? "#94a3b8";
      graph.setNodeAttribute(node, "community", community);
      graph.setNodeAttribute(node, "color", color);
    });

    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        nodes: prev.nodes.map((n) => {
          const community = String(communities[n.id] ?? 0);
          return {
            ...n,
            color: colorMap.get(community) ?? n.color,
            attributes: { ...n.attributes, community },
          };
        }),
      };
    });

    setLouvainApplied(true);
    rendererRef.current?.refresh();
  }, [dataset]);

  // ── Edge heatmap ───────────────────────────────────────────────────────────
  const toggleEdgeHeatmap = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;

    if (edgeHeatmap) {
      graph.forEachEdge((edge) => graph.setEdgeAttribute(edge, "color", DEFAULT_EDGE_COLOR));
      setEdgeHeatmap(false);
      rendererRef.current?.refresh();
      return;
    }

    let maxW = 1;
    graph.forEachEdge((_, attrs) => { maxW = Math.max(maxW, attrs.weight ?? 1); });
    const logMax = Math.log(maxW + 1);

    graph.forEachEdge((edge, attrs) => {
      const t = Math.log((attrs.weight ?? 1) + 1) / logMax;
      graph.setEdgeAttribute(edge, "color", heatColor(t));
    });

    setEdgeHeatmap(true);
    rendererRef.current?.refresh();
  }, [edgeHeatmap]);

  // ── Timeline playback ──────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    if (isPlaying) {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
      playIntervalRef.current = null;
      setIsPlaying(false);
      return;
    }
    // Restart from beginning if already at 100%
    if (timePercent >= 100) setTimePercent(5);
    setIsPlaying(true);
    playIntervalRef.current = setInterval(() => {
      setTimePercent((prev) => {
        const next = prev + 1;
        if (next >= 100) {
          clearInterval(playIntervalRef.current!);
          playIntervalRef.current = null;
          setIsPlaying(false);
          return 100;
        }
        return next;
      });
    }, 80); // 80ms × 95 steps ≈ 7.6 secondes
  }, [isPlaying, timePercent]);

  // Stop playback when the scenario/dataset changes
  useEffect(() => {
    if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    playIntervalRef.current = null;
    setIsPlaying(false);
  }, [datasetId]);

  const runConnectingNetwork = useCallback(() => {
    const graph = graphRef.current;
    if (!graph || !pathStartId || !pathEndId) {
      setAnalysisMessage("Choisis une entité départ et une entité arrivée.");
      return;
    }
    const path = shortestUndirectedNodePath(graph, pathStartId, pathEndId);
    if (!path) {
      setPathNodeIds([]);
      setAnalysisMessage("Aucun chemin trouvé dans le graphe filtré courant.");
      return;
    }
    setPathNodeIds(path);
    highlightPath(path);
    setAnalysisMessage(`${path.length} entités sur le chemin le plus court.`);
  }, [highlightPath, pathEndId, pathStartId]);

  const temporalBounds = useMemo(() => {
    if (!dataset?.metadata.temporal) return null;
    const timestamps = dataset.edges
      .map((edge) => Number(edge.attributes.timestamp))
      .filter((timestamp) => Number.isFinite(timestamp));
    if (timestamps.length === 0) return null;
    return {
      min: Math.min(...timestamps),
      max: Math.max(...timestamps),
    };
  }, [dataset]);

  const temporalCutoffLabel = useMemo(() => {
    if (!temporalBounds) return null;
    const cutoff = temporalBounds.min + ((temporalBounds.max - temporalBounds.min) * timePercent) / 100;
    const day = Math.max(1, Math.ceil((cutoff - temporalBounds.min) / 86_400));
    const totalDays = Math.max(1, Math.ceil((temporalBounds.max - temporalBounds.min) / 86_400));
    return `jour ${day} / ${totalDays}`;
  }, [temporalBounds, timePercent]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !dataset) return;

    const cutoff = temporalBounds ? temporalBounds.min + ((temporalBounds.max - temporalBounds.min) * timePercent) / 100 : null;
    const baseVisibleNodes = new Set<string>();
    const edgeVisibleNodes = new Set<string>();
    let visibleEdges = 0;

    graph.forEachNode((node, attributes) => {
      const degree = Number(attributes.degree ?? 0);
      const community = String(attributes.community ?? "");
      const entityType = String(attributes.entityType ?? "").toLowerCase();
      const visible =
        degree >= minDegree &&
        (communityFilter === "all" || community === communityFilter) &&
        (typeFilter === "all" || entityType === typeFilter);
      if (visible) baseVisibleNodes.add(node);
    });

    graph.forEachEdge((edge, attributes, source, target) => {
      const timestamp = typeof attributes.timestamp === "number" ? attributes.timestamp : null;
      const insideTime = cutoff === null || timestamp === null || timestamp <= cutoff;
      const visible = baseVisibleNodes.has(source) && baseVisibleNodes.has(target) && insideTime;
      graph.setEdgeAttribute(edge, "hidden", !visible);
      if (visible) {
        visibleEdges += 1;
        edgeVisibleNodes.add(source);
        edgeVisibleNodes.add(target);
      }
    });

    let visibleNodes = 0;
    graph.forEachNode((node) => {
      const visible = baseVisibleNodes.has(node) && (!dataset.metadata.temporal || edgeVisibleNodes.has(node));
      graph.setNodeAttribute(node, "hidden", !visible);
      if (visible) visibleNodes += 1;
    });

    setVisibleCounts({ nodes: visibleNodes, edges: visibleEdges });
    rendererRef.current?.refresh();
  }, [communityFilter, dataset, minDegree, temporalBounds, timePercent, typeFilter]);

  const searchResults = useMemo(() => {
    if (!dataset || query.trim().length < 2) return [];
    const normalized = query.trim().toLowerCase();
    return dataset.nodes
      .filter((node) => node.label.toLowerCase().includes(normalized) || node.id.includes(normalized))
      .slice(0, 12);
  }, [dataset, query]);

  const connectionStats = useMemo(() => (dataset ? getConnectionStats(dataset) : new Map()), [dataset]);
  const topConnected = useMemo(
    () => (dataset ? getRankedConnected(dataset, connectionMode, 10) : []),
    [connectionMode, dataset],
  );
  const maxDegree = useMemo(() => {
    if (!dataset) return 0;
    return Math.max(0, ...dataset.nodes.map((node) => Number(node.attributes.degree ?? 0)));
  }, [dataset]);
  const communities = useMemo(() => {
    if (!dataset) return [];
    return [...new Set(dataset.nodes.map((node) => String(node.attributes.community ?? "")))].sort((a, b) => Number(a) - Number(b));
  }, [dataset]);
  const entityTypes = useMemo(() => {
    if (!dataset) return [];
    return [...new Set(dataset.nodes.map((node) => node.type.toLowerCase()))].sort();
  }, [dataset]);
  const communityStats = useMemo(() => {
    if (!dataset) return [];
    const stats = new Map<string, { count: number; color: string }>();
    for (const node of dataset.nodes) {
      const community = String(node.attributes.community ?? "");
      const existing = stats.get(community);
      if (existing) existing.count += 1;
      else stats.set(community, { count: 1, color: node.color });
    }
    return [...stats.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8);
  }, [dataset]);
  const typeStats = useMemo(() => {
    if (!dataset) return { nodes: [], edges: [] };
    const nodeTypes = new Map<string, number>();
    const edgeTypes = new Map<string, number>();
    for (const node of dataset.nodes) nodeTypes.set(node.type, (nodeTypes.get(node.type) ?? 0) + 1);
    for (const edge of dataset.edges) edgeTypes.set(edge.type, (edgeTypes.get(edge.type) ?? 0) + 1);
    return {
      nodes: [...nodeTypes.entries()],
      edges: [...edgeTypes.entries()],
    };
  }, [dataset]);
  const visibleItems = useMemo(() => {
    const graph = graphRef.current;
    if (!dataset || !graph) return { nodes: [], edges: [] };
    const nodes = dataset.nodes.filter((node) => graph.hasNode(node.id) && !graph.getNodeAttribute(node.id, "hidden")).slice(0, 12);
    const edges = dataset.edges
      .filter((edge) => graph.hasEdge(edge.id) && !graph.getEdgeAttribute(edge.id, "hidden"))
      .slice(0, 12);
    return { nodes, edges };
  }, [dataset, visibleCounts, selectedNode, selectedEdge, focusMessage]);
  const pathStart = useMemo(() => findNode(dataset, pathStartId), [dataset, pathStartId]);
  const pathEnd = useMemo(() => findNode(dataset, pathEndId), [dataset, pathEndId]);

  // Tutorial: build context and auto-advance when current step's check passes
  const tutorialCtx = useMemo<TutorialCtx>(() => ({
    selectedNodeLabel: selectedNode?.label ?? null,
    pathLen: pathNodeIds.length,
    fa2Running,
    betweennessActive,
    timePercent,
    visibleNodes: visibleCounts.nodes,
    datasetNodeCount: dataset?.nodes.length ?? 0,
    datasetEdgeCount: dataset?.edges.length ?? 0,
    focusDone,
    inlineEditDone,
    communityFilter,
    minDegree,
    currentDatasetId: dataset?.metadata.id ?? "",
  }), [selectedNode, pathNodeIds, fa2Running, betweennessActive, timePercent, visibleCounts, dataset, focusDone, inlineEditDone, communityFilter, minDegree]);

  useEffect(() => {
    if (tutorialStep < 0 || !activeScenario) return;
    const steps = TUTORIAL_STEPS[activeScenario];
    if (tutorialStep >= steps.length) return;
    const currentCheck = steps[tutorialStep].check;
    if (currentCheck && currentCheck(tutorialCtx)) {
      setTutorialStep((s) => s + 1);
    }
  }, [tutorialCtx, tutorialStep, activeScenario]);

  const tutorialText = useMemo(() => {
    if (tutorialStep < 0 || !activeScenario) return null;
    const steps = TUTORIAL_STEPS[activeScenario];
    const step = steps[Math.min(tutorialStep, steps.length - 1)];
    return step.text(tutorialCtx);
  }, [tutorialStep, activeScenario, tutorialCtx]);

  const tutorialTotal = activeScenario ? TUTORIAL_STEPS[activeScenario].length : 0;
  const tutorialIsLast = tutorialStep >= tutorialTotal - 1;

  const guidanceText = useMemo(() => {
    if (editMode === "add-node") {
      const typeDef = ENTITY_TYPES.find((t) => t.id === addNodeType);
      return `Cliquez sur le canvas pour placer un·e ${typeDef?.label ?? addNodeType}. Esc pour annuler.`;
    }
    if (editMode === "add-link") {
      if (!linkSource) return "Cliquez sur l'entité source. Esc pour annuler.";
      const sourceNode = dataset?.nodes.find((n) => n.id === linkSource);
      return `Source : ${sourceNode?.label ?? linkSource}. Cliquez maintenant sur l'entité cible.`;
    }
    return "Cliquez sur une entité pour la sélectionner. Double-clic pour éditer son label. Faites glisser un nœud local pour le repositionner.";
  }, [editMode, addNodeType, linkSource, dataset]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Network size={24} />
          <div>
            <h1>AnaRelGraph</h1>
            <span>Analyse relationnelle</span>
          </div>
        </div>

        <div className="toolbar">
          <label className="dataset-picker">
            <Database size={15} />
            <select
              value={datasetId}
              onChange={(event) => {
                setActiveScenario(null);
                setDemoMessage("Choisis un scénario ou explore librement le graphe.");
                setTimePercent(100);
                setDatasetId(event.target.value);
              }}
            >
              <option value="blank-workspace">Page blanche</option>
              {DATASETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={fileInputRef}
            className="file-input"
            type="file"
            accept="application/json,.json"
            onChange={(event) => handleImportFile(event.target.files?.[0] ?? null)}
          />

          {/* Fichier */}
          <div className="toolbar-group">
            <button type="button" title="Nouveau graphe vierge (page blanche)" onClick={() => loadDemoScenario("blank")}>
              <Plus size={14} />
            </button>
            <button type="button" title="Ouvrir un fichier JSON" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} />
            </button>
            <button type="button" title="Sauvegarder en JSON" onClick={saveCurrentGraph}>
              <Save size={14} />
            </button>
          </div>

          {/* Vue */}
          <div className="toolbar-group">
            <button type="button" title="Recentrer le graphe" onClick={() => rendererRef.current?.getCamera().animatedReset()}>
              <Focus size={14} />
            </button>
            <button type="button" title="Zoom avant" onClick={() => rendererRef.current?.getCamera().animatedZoom({ duration: 240 })}>
              <ZoomIn size={14} />
            </button>
            <button type="button" title="Zoom arrière" onClick={() => rendererRef.current?.getCamera().animatedUnzoom({ duration: 240 })}>
              <ZoomOut size={14} />
            </button>
            <button type="button" title="Réinitialiser la démo : step 1, filtres, vue centrée" onClick={fullReset}>
              <RotateCcw size={14} /> Réinitialiser
            </button>
            <button type="button" title="Exporter le sous-graphe visible en JSON" onClick={exportVisibleSubgraph}>
              <Download size={14} />
            </button>
          </div>
        </div>
      </header>

      <section className="workbench">
        <aside className="side-panel left-panel">
          <section className="panel-section">
            <div className="section-title">
              <Activity size={16} />
              <h2>Démo guidée</h2>
            </div>
            <div className="demo-cards">
              <button type="button" className={activeScenario === "social" ? "active" : ""} onClick={() => loadDemoScenario("social")}>
                <b>Réseau social</b>
                <span>Hubs, communautés, voisinages</span>
              </button>
              <button type="button" className={activeScenario === "temporal" ? "active" : ""} onClick={() => loadDemoScenario("temporal")}>
                <b>Temporalité</b>
                <span>Communications filtrées par période</span>
              </button>
              <button type="button" className={activeScenario === "blank" ? "active" : ""} onClick={() => loadDemoScenario("blank")}>
                <b>Page blanche</b>
                <span>Créer, relier, sauvegarder</span>
              </button>
            </div>
            <p className="demo-message">{demoMessage}</p>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <Search size={16} />
              <h2>Recherche</h2>
            </div>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Person 123, Mailbox 42..."
            />
            <div className="result-list">
              {searchResults.map((node) => (
                <button key={node.id} type="button" onClick={() => focusNode(node)}>
                  <span>{node.label}</span>
                  <small>deg {node.attributes.degree}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <SlidersHorizontal size={16} />
              <h2>Filtres</h2>
            </div>
            {entityTypes.length > 1 && (
              <label className="field-label">
                Type d'entité
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="all">Tous</option>
                  {entityTypes.map((t) => {
                    const def = ENTITY_TYPES.find((et) => et.id === t);
                    return (
                      <option key={t} value={t}>
                        {def?.label ?? t}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
            <label className="field-label">
              Communauté
              <select value={communityFilter} onChange={(event) => setCommunityFilter(event.target.value)}>
                <option value="all">Toutes</option>
                {communities.map((community) => (
                  <option key={community} value={community}>
                    Groupe {community}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Degré minimum: {minDegree}
              <input
                type="range"
                min="0"
                max={Math.min(120, maxDegree)}
                value={minDegree}
                onChange={(event) => setMinDegree(Number(event.target.value))}
              />
            </label>
            {temporalBounds && (
              <label className="field-label">
                <span className="timeline-label">
                  Période couverte: {timePercent}%
                  {temporalCutoffLabel ? ` · ${temporalCutoffLabel}` : ""}
                  <button
                    type="button"
                    className={`play-btn${isPlaying ? " playing" : ""}`}
                    title={isPlaying ? "Pause" : "Animer la timeline"}
                    onClick={togglePlay}
                  >
                    {isPlaying ? <Pause size={11} /> : <Play size={11} />}
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                </span>
                <input
                  type="range"
                  min="5"
                  max="100"
                  step="1"
                  value={timePercent}
                  onChange={(event) => { setTimePercent(Number(event.target.value)); }}
                />
              </label>
            )}
          </section>

          <section className="panel-section">
            <div className="section-title">
              <CircleDot size={16} />
              <h2>Layouts</h2>
            </div>
            <div className="segmented">
              <button type="button" className={layoutMode === "source" ? "active" : ""} onClick={() => applyLayout("source")}>
                Source
              </button>
              <button type="button" className={layoutMode === "community" ? "active" : ""} onClick={() => applyLayout("community")}>
                Groupé
              </button>
              <button type="button" className={layoutMode === "circular" ? "active" : ""} onClick={() => applyLayout("circular")}>
                Cercle
              </button>
            </div>
            <button type="button" className={`force-btn${fa2Running ? " running" : ""}`} onClick={toggleForce}>
              {fa2Running ? <><Square size={14} /> Arrêter ForceAtlas2</> : <><Play size={14} /> ForceAtlas2</>}
            </button>
            <button type="button" className={`betweenness-btn${betweennessActive ? " active" : ""}`} onClick={toggleBetweenness}>
              <Activity size={14} />
              {betweennessActive ? "Réinitialiser tailles" : "Centralité Betweenness"}
            </button>
            <button type="button" className={`betweenness-btn${louvainApplied ? " active" : ""}`} onClick={runLouvain} title="Détecte automatiquement les communautés par l'algorithme Louvain et recolorie les nœuds">
              <Sparkles size={14} />
              {louvainApplied ? "Louvain appliqué" : "Louvain (communautés)"}
            </button>
            <button type="button" className={`betweenness-btn${edgeHeatmap ? " active" : ""}`} onClick={toggleEdgeHeatmap} title="Colorie les liens selon leur poids : gris (rare) → bleu → rouge (fréquent)">
              <Waves size={14} />
              {edgeHeatmap ? "Heatmap désactivée" : "Heatmap des liens"}
            </button>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <Users size={16} />
              <h2>Plus connectés</h2>
            </div>
            <div className="segmented compact">
              <button type="button" className={connectionMode === "all" ? "active" : ""} onClick={() => setConnectionMode("all")}>
                Tous
              </button>
              <button type="button" className={connectionMode === "out" ? "active" : ""} onClick={() => setConnectionMode("out")}>
                Sortants
              </button>
              <button type="button" className={connectionMode === "in" ? "active" : ""} onClick={() => setConnectionMode("in")}>
                Entrants
              </button>
            </div>
            <div className="ranking">
              {topConnected.map(({ node, score }, index) => (
                <button key={node.id} type="button" onClick={() => focusNode(node)}>
                  <strong>{index + 1}</strong>
                  <span>{node.label}</span>
                  <small>{score}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <GitBranch size={16} />
              <h2>Réseau connectant</h2>
            </div>
            <div className="path-box">
              <p>{analysisMessage}</p>
              {selectedNode && (
                <div className="inspector-actions">
                  <button type="button" onClick={() => setPathStartId(selectedNode.id)}>
                    Définir départ
                  </button>
                  <button type="button" onClick={() => setPathEndId(selectedNode.id)}>
                    Définir arrivée
                  </button>
                </div>
              )}
              <dl>
                <dt>Départ</dt>
                <dd>{pathStart?.label ?? "non défini"}</dd>
                <dt>Arrivée</dt>
                <dd>{pathEnd?.label ?? "non défini"}</dd>
              </dl>
              <button type="button" onClick={runConnectingNetwork}>
                Calculer le chemin
              </button>
            </div>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <Eye size={16} />
              <h2>Focalisation</h2>
            </div>
            <div className="path-box">
              <p>{focusMessage}</p>
              <div className="inspector-actions">
                <button type="button" disabled={!selectedNode} onClick={() => selectedNode && isolateNeighborhood(selectedNode.id, 1)}>
                  1-hop
                </button>
                <button type="button" disabled={!selectedNode} onClick={() => selectedNode && isolateNeighborhood(selectedNode.id, 2)}>
                  2-hop
                </button>
              </div>
              <button type="button" onClick={fullReset}>
                Restaurer le graphe
              </button>
            </div>
          </section>
        </aside>

        <div className="chart-area">
          {/* Mode toolbar */}
          <div className="mode-toolbar">
            <button
              type="button"
              className={editMode === "select" ? "active" : ""}
              title="Mode sélection (Échap)"
              onClick={() => { setEditMode("select"); setLinkSource(null); }}
            >
              <MousePointer2 size={15} />
              Sélection
            </button>
            <button
              type="button"
              className={editMode === "add-node" ? "active" : ""}
              title="Ajouter une entité"
              onClick={() => { setEditMode("add-node"); setLinkSource(null); }}
            >
              <Plus size={15} />
              Entité
            </button>
            <button
              type="button"
              className={editMode === "add-link" ? "active" : ""}
              title="Ajouter un lien"
              onClick={() => { setEditMode("add-link"); setLinkSource(null); }}
            >
              <Link size={15} />
              Lien
            </button>
          </div>

          {/* Entity type picker */}
          {editMode === "add-node" && (
            <div className="type-picker">
              {ENTITY_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={addNodeType === t.id ? "active" : ""}
                  onClick={() => setAddNodeType(t.id)}
                >
                  <span className="type-dot" style={{ background: t.color }} />
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* Link type picker */}
          {editMode === "add-link" && (
            <div className="type-picker">
              {LINK_TYPES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={addLinkType === l.id ? "active" : ""}
                  onClick={() => setAddLinkType(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          )}

          <div className="chart-status">
            {dataset && (
              <>
                <span>{dataset.metadata.name}</span>
                <b>{formatNumber(dataset.metadata.nodeCount)}</b> nœuds
                <b>{formatNumber(dataset.metadata.edgeCount)}</b> liens
                {(minDegree > 0 || communityFilter !== "all" || typeFilter !== "all" || timePercent < 100) && (
                  <>
                    <b>{formatNumber(visibleCounts.nodes)}</b> visibles
                    <b>{formatNumber(visibleCounts.edges)}</b> liens filtrés
                  </>
                )}
              </>
            )}
            {loadState === "loading" && <span>Chargement du graphe...</span>}
            {loadState === "error" && <span>{error}</span>}
          </div>

          <div className="chart-actions">
            <button type="button" onClick={() => selectedNode && isolateNeighborhood(selectedNode.id, 1)} disabled={!selectedNode}>
              Voisinage 1-hop
            </button>
            <button type="button" onClick={fullReset}>
              Tout afficher
            </button>
            <button type="button" onClick={exportVisibleSubgraph}>
              Exporter
            </button>
          </div>

          <div
            ref={containerRef}
            className={`graph-container${editMode !== "select" ? ` mode-${editMode}` : ""}`}
          />

          {/* Inline label editor */}
          {inlineEdit && (
            <div
              className="inline-edit-overlay"
              style={{ left: inlineEdit.x, top: inlineEdit.y }}
            >
              <input
                ref={inlineInputRef}
                value={inlineEdit.label}
                onChange={(e) => setInlineEdit({ ...inlineEdit, label: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") confirmInlineEdit(inlineEdit.nodeId, inlineEdit.label);
                  if (e.key === "Escape") setInlineEdit(null);
                }}
                onBlur={() => confirmInlineEdit(inlineEdit.nodeId, inlineEdit.label)}
              />
            </div>
          )}
        </div>

        <aside className="side-panel right-panel">
          <section className="panel-section">
            <div className="section-title">
              <Info size={16} />
              <h2>Inspecteur</h2>
            </div>

            {selectedNode ? (
              <div className="inspector">
                <div className="node-chip" style={{ borderColor: selectedNode.color }}>
                  <span style={{ background: selectedNode.color }} />
                  <div>
                    <h3>{selectedNode.label}</h3>
                    <p>{selectedNode.type}</p>
                  </div>
                </div>
                <dl>
                  <dt>Identifiant</dt>
                  <dd>{selectedNode.id}</dd>
                  <dt>Entrants</dt>
                  <dd>{connectionStats.get(selectedNode.id)?.in ?? 0}</dd>
                  <dt>Sortants</dt>
                  <dd>{connectionStats.get(selectedNode.id)?.out ?? 0}</dd>
                  {Object.entries(selectedNode.attributes).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="inspector-actions">
                  <button type="button" onClick={() => setPathStartId(selectedNode.id)}>
                    Définir départ
                  </button>
                  <button type="button" onClick={() => setPathEndId(selectedNode.id)}>
                    Définir arrivée
                  </button>
                  <button type="button" onClick={() => isolateNeighborhood(selectedNode.id, 1)}>
                    Isoler 1-hop
                  </button>
                  <button type="button" onClick={() => isolateNeighborhood(selectedNode.id, 2)}>
                    Isoler 2-hop
                  </button>
                </div>

                {/* Quick edit for local graphs */}
                {(dataset?.metadata.source === "local workspace" || dataset?.metadata.source === "local import") && (
                  <div className="quick-edit">
                    <label className="field-label">
                      Label
                      <input value={nodeDraft.label} onChange={(e) => setNodeDraft({ ...nodeDraft, label: e.target.value })} />
                    </label>
                    <label className="field-label">
                      Type
                      <input value={nodeDraft.type} onChange={(e) => setNodeDraft({ ...nodeDraft, type: e.target.value })} />
                    </label>
                    <button type="button" onClick={updateSelectedNode} className="apply-btn">
                      Appliquer
                    </button>
                  </div>
                )}
              </div>
            ) : selectedEdge ? (
              <div className="inspector">
                <div className="node-chip edge-chip">
                  <span />
                  <div>
                    <h3>{selectedEdge.label}</h3>
                    <p>{selectedEdge.type}</p>
                  </div>
                </div>
                <dl>
                  <dt>Identifiant</dt>
                  <dd>{selectedEdge.id}</dd>
                  <dt>Source</dt>
                  <dd>{findNode(dataset, selectedEdge.source)?.label ?? selectedEdge.source}</dd>
                  <dt>Cible</dt>
                  <dd>{findNode(dataset, selectedEdge.target)?.label ?? selectedEdge.target}</dd>
                  <dt>Poids</dt>
                  <dd>{selectedEdge.weight}</dd>
                  {Object.entries(selectedEdge.attributes).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
                {(dataset?.metadata.source === "local workspace" || dataset?.metadata.source === "local import") && (
                  <div className="quick-edit">
                    <label className="field-label">
                      Étiquette
                      <input value={edgeDraft.label} onChange={(e) => setEdgeDraft({ ...edgeDraft, label: e.target.value })} />
                    </label>
                    <label className="field-label">
                      Type
                      <input value={edgeDraft.type} onChange={(e) => setEdgeDraft({ ...edgeDraft, type: e.target.value })} />
                    </label>
                    <button type="button" onClick={updateSelectedEdge} className="apply-btn">
                      Appliquer
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state">
                <Activity size={30} />
                <p>Sélectionne une entité dans le graphe pour afficher ses propriétés et son voisinage.</p>
              </div>
            )}
          </section>

          {dataset && (
            <section className="panel-section dataset-summary">
              <div className="section-title">
                <Database size={16} />
                <h2>Jeu de données</h2>
              </div>
              <p>{dataset.metadata.description}</p>
              <dl>
                <dt>Source</dt>
                <dd>{dataset.metadata.source}</dd>
                <dt>Temporel</dt>
                <dd>{dataset.metadata.temporal ? "oui" : "non"}</dd>
                <dt>Direction</dt>
                <dd>{dataset.metadata.directed ? "orienté" : "non orienté"}</dd>
                {temporalBounds && (
                  <>
                    <dt>Fenêtre</dt>
                    <dd>{temporalCutoffLabel}</dd>
                  </>
                )}
              </dl>
              <div className="mini-stats">
                {typeStats.nodes.map(([type, count]) => (
                  <span key={type}>{type}: {formatNumber(count)}</span>
                ))}
                {typeStats.edges.map(([type, count]) => (
                  <span key={type}>{type}: {formatNumber(count)}</span>
                ))}
              </div>
            </section>
          )}
          {communityStats.length > 0 && (
            <section className="panel-section">
              <div className="section-title">
                <CircleDot size={16} />
                <h2>Communautés</h2>
              </div>
              <div className="legend-list">
                {communityStats.map(([community, stats]) => (
                  <button key={community} type="button" onClick={() => setCommunityFilter(community)}>
                    <span style={{ background: stats.color }} />
                    <b>Groupe {community}</b>
                    <small>{formatNumber(stats.count)}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          {dataset && (
            <section className="panel-section">
              <div className="section-title">
                <Users size={16} />
                <h2>Éléments visibles</h2>
              </div>
              <div className="items-table">
                <h3>Noeuds</h3>
                {visibleItems.nodes.map((node) => (
                  <button key={node.id} type="button" onClick={() => focusNode(node)}>
                    <span>{node.label}</span>
                    <small>{node.type}</small>
                  </button>
                ))}
                <h3>Liens</h3>
                {visibleItems.edges.map((edge) => (
                  <button key={edge.id} type="button" onClick={() => setSelectedEdge(edge)}>
                    <span>{edge.label}</span>
                    <small>{findNode(dataset, edge.source)?.label ?? edge.source} → {findNode(dataset, edge.target)?.label ?? edge.target}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          {pathNodeIds.length > 0 && dataset && (
            <section className="panel-section">
              <div className="section-title">
                <GitBranch size={16} />
                <h2>Chemin</h2>
              </div>
              <div className="path-list">
                {pathNodeIds.map((nodeId) => {
                  const node = findNode(dataset, nodeId);
                  return (
                    <button key={nodeId} type="button" onClick={() => node && focusNode(node)}>
                      {node?.label ?? nodeId}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </section>

      {/* Guidance bar */}
      {tutorialStep >= 0 && tutorialText ? (
        <div className={`guidance-bar tutorial-bar${tutorialIsLast ? " tutorial-done" : ""}`}>
          <span className="guidance-tutorial-badge">
            <BookOpen size={13} />
            {Math.min(tutorialStep + 1, tutorialTotal)} / {tutorialTotal}
          </span>
          <span className="guidance-text tutorial-text">{tutorialText}</span>
          {tutorialIsLast ? (
            <button
              type="button"
              className="guidance-next guidance-finish"
              onClick={() => setTutorialStep(-1)}
            >
              <CheckCheck size={13} /> Terminé
            </button>
          ) : (
            <button
              type="button"
              className="guidance-next"
              onClick={() => setTutorialStep((s) => s + 1)}
            >
              Passer <ChevronRight size={13} />
            </button>
          )}
        </div>
      ) : (
        <div className={`guidance-bar mode-${editMode}`}>
          <span className="guidance-mode-badge">
            {editMode === "select" && <><MousePointer2 size={13} /> Sélection</>}
            {editMode === "add-node" && <><Plus size={13} /> Entité</>}
            {editMode === "add-link" && <><Link size={13} /> Lien</>}
          </span>
          <span className="guidance-text">{guidanceText}</span>
          {editMode !== "select" && (
            <button type="button" className="guidance-cancel" onClick={() => { setEditMode("select"); setLinkSource(null); }}>
              Annuler (Esc)
            </button>
          )}
        </div>
      )}
    </main>
  );
}

export default App;
