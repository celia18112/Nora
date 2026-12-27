"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";
import {
  Download,
  Maximize2,
  Network,
  Plus,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  MindMap,
  MindMapNode,
  ResourceDocument,
  ResourceFolder,
} from "@/lib/types";
import { FOLDER_COLORS } from "@/lib/resourcesSeed";

interface MindMapBoardProps {
  mindMaps: MindMap[];
  activeMapId: string | null;
  onSelectMap: (id: string) => void;
  onSaveMindMap: (map: MindMap) => void;
  onDeleteMindMap: (id: string) => void;
  documents: ResourceDocument[];
  folders: ResourceFolder[];
  generating: boolean;
  onGenerateFromCourse: (doc: ResourceDocument) => void;
  onCreateBlankMap: () => void;
}

interface FlatEdge {
  id: string;
  from: MindMapNode;
  to: MindMapNode;
}

function collectNodesAndEdges(
  node: MindMapNode,
  depth = 0
): {
  nodes: Array<{ node: MindMapNode; depth: number }>;
  edges: FlatEdge[];
} {
  const nodes: Array<{ node: MindMapNode; depth: number }> = [{ node, depth }];
  const edges: FlatEdge[] = [];
  for (const child of node.children) {
    edges.push({ id: `${node.id}->${child.id}`, from: node, to: child });
    const sub = collectNodesAndEdges(child, depth + 1);
    nodes.push(...sub.nodes);
    edges.push(...sub.edges);
  }
  return { nodes, edges };
}

function updateNodeInTree(
  node: MindMapNode,
  targetId: string,
  updater: (n: MindMapNode) => MindMapNode
): MindMapNode {
  if (node.id === targetId) return updater(node);
  return {
    ...node,
    children: node.children.map((c) => updateNodeInTree(c, targetId, updater)),
  };
}

function removeNodeFromTree(node: MindMapNode, targetId: string): MindMapNode {
  return {
    ...node,
    children: node.children
      .filter((c) => c.id !== targetId)
      .map((c) => removeNodeFromTree(c, targetId)),
  };
}

function findNodeInTree(
  node: MindMapNode,
  targetId: string
): MindMapNode | null {
  if (node.id === targetId) return node;
  for (const c of node.children) {
    const found = findNodeInTree(c, targetId);
    if (found) return found;
  }
  return null;
}

export function MindMapBoard({
  mindMaps,
  activeMapId,
  onSelectMap,
  onSaveMindMap,
  onDeleteMindMap,
  documents,
  folders,
  generating,
  onGenerateFromCourse,
  onCreateBlankMap,
}: MindMapBoardProps) {
  const activeMap = useMemo(
    () =>
      mindMaps.find((m) => m.id === activeMapId) ?? mindMaps[0] ?? null,
    [mindMaps, activeMapId]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    documents[0]?.id ?? ""
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [editingLabel, setEditingLabel] = useState("");

  const dragStateRef = useRef<
    | {
        mode: "node";
        nodeId: string;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        mode: "pan";
        startClientX: number;
        startClientY: number;
        origPanX: number;
        origPanY: number;
      }
    | null
  >(null);

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders]
  );

  const graph = useMemo(() => {
    if (!activeMap) return { nodes: [], edges: [] };
    return collectNodesAndEdges(activeMap.root);
  }, [activeMap]);

  const selectedNode = useMemo(() => {
    if (!activeMap || !selectedNodeId) return null;
    return findNodeInTree(activeMap.root, selectedNodeId);
  }, [activeMap, selectedNodeId]);

  const handleSelectNode = (node: MindMapNode) => {
    setSelectedNodeId(node.id);
    setEditingLabel(node.label);
  };

  const handlePointerDownCanvas = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    setSelectedNodeId(null);
    dragStateRef.current = {
      mode: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerDownNode = (
    e: PointerEvent<HTMLButtonElement>,
    node: MindMapNode
  ) => {
    e.stopPropagation();
    handleSelectNode(node);
    dragStateRef.current = {
      mode: "node",
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = (e.clientX - st.startClientX) / zoom;
    const dy = (e.clientY - st.startClientY) / zoom;

    if (st.mode === "pan") {
      setPan({
        x: st.origPanX + (e.clientX - st.startClientX),
        y: st.origPanY + (e.clientY - st.startClientY),
      });
      return;
    }

    if (st.mode === "node" && activeMap) {
      const nextRoot = updateNodeInTree(activeMap.root, st.nodeId, (n) => ({
        ...n,
        x: Math.round(st.origX + dx),
        y: Math.round(st.origY + dy),
      }));
      onSaveMindMap({
        ...activeMap,
        root: nextRoot,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleCommitNodeLabel = (nextLabel: string) => {
    setEditingLabel(nextLabel);
    if (!activeMap || !selectedNodeId) return;
    const nextRoot = updateNodeInTree(activeMap.root, selectedNodeId, (n) => ({
      ...n,
      label: nextLabel,
    }));
    onSaveMindMap({
      ...activeMap,
      root: nextRoot,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleChangeNodeColor = (color: string) => {
    if (!activeMap || !selectedNodeId) return;
    const nextRoot = updateNodeInTree(activeMap.root, selectedNodeId, (n) => ({
      ...n,
      color,
    }));
    onSaveMindMap({
      ...activeMap,
      root: nextRoot,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddChildNode = () => {
    if (!activeMap) return;
    const targetId = selectedNodeId ?? activeMap.root.id;
    const parent = findNodeInTree(activeMap.root, targetId) ?? activeMap.root;
    const count = parent.children.length;
    const angle = ((count % 6) / 6) * Math.PI * 2 - Math.PI / 3;
    const childColor =
      parent.id === activeMap.root.id
        ? FOLDER_COLORS[count % FOLDER_COLORS.length]
        : parent.color;

    const newChild: MindMapNode = {
      id: `mm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: "Nouvelle idée",
      color: childColor,
      x: Math.round(parent.x + Math.cos(angle) * 185),
      y: Math.round(parent.y + Math.sin(angle) * 125),
      children: [],
    };

    const nextRoot = updateNodeInTree(activeMap.root, parent.id, (n) => ({
      ...n,
      children: [...n.children, newChild],
    }));
    onSaveMindMap({
      ...activeMap,
      root: nextRoot,
      updatedAt: new Date().toISOString(),
    });
    handleSelectNode(newChild);
  };

  const handleDeleteSelectedNode = () => {
    if (!activeMap || !selectedNodeId || selectedNodeId === activeMap.root.id) {
      return;
    }
    const nextRoot = removeNodeFromTree(activeMap.root, selectedNodeId);
    onSaveMindMap({
      ...activeMap,
      root: nextRoot,
      updatedAt: new Date().toISOString(),
    });
    setSelectedNodeId(null);
  };

  const handleExportSvg = () => {
    if (!activeMap) return;
    const edgePaths = graph.edges
      .map((e) => {
        const mx = (e.from.x + e.to.x) / 2;
        return `<path d="M ${e.from.x} ${e.from.y} C ${mx} ${e.from.y}, ${mx} ${e.to.y}, ${e.to.x} ${e.to.y}" fill="none" stroke="${e.to.color}" stroke-width="3" stroke-opacity="0.55"/>`;
      })
      .join("\n");

    const nodeRects = graph.nodes
      .map(({ node, depth }) => {
        const w = depth === 0 ? 220 : 180;
        const h = depth === 0 ? 52 : 40;
        const safe = node.label
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `<g transform="translate(${node.x - w / 2},${node.y - h / 2})">
          <rect width="${w}" height="${h}" rx="16" fill="${
            depth === 0 ? node.color : "#FFFFFF"
          }" stroke="${node.color}" stroke-width="2.5"/>
          <text x="${w / 2}" y="${
            h / 2 + 5
          }" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="${
            depth === 0 ? "#FFFFFF" : "#111113"
          }">${safe}</text>
        </g>`;
      })
      .join("\n");

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 1000 660" width="1000" height="660">
  <rect x="-40" y="-40" width="1000" height="660" fill="#F2F2F7"/>
  ${edgePaths}
  ${nodeRects}
</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeMap.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Generate from course bar */}
      <div className="ios-card p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <select
              aria-label="Choisir un cours de Ressources"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="h-10 min-w-[200px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none"
            >
              {documents.map((doc) => {
                const folder = folderMap.get(doc.folderId);
                return (
                  <option key={doc.id} value={doc.id}>
                    {doc.semester} {folder ? `· ${folder.code}` : ""} — {doc.title}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              disabled={!selectedCourseId || generating}
              onClick={() => {
                const doc = documents.find((d) => d.id === selectedCourseId);
                if (doc) onGenerateFromCourse(doc);
              }}
              className="ios-press inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[#AF52DE] px-4 text-[13px] font-semibold text-white shadow-sm disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {generating ? "Génération…" : "Transformer ce cours en carte"}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onCreateBlankMap}
            className="ios-press inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[var(--bg-surface-secondary)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)]"
          >
            <Plus className="h-4 w-4 text-[var(--accent)]" />
            <span>Tableau vierge</span>
          </button>
        </div>

        {/* Saved mind maps pills */}
        {mindMaps.length > 0 && (
          <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto border-t border-[var(--border-subtle)] pt-3">
            {mindMaps.map((m) => {
              const active = m.id === activeMap?.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMap(m.id);
                    setSelectedNodeId(null);
                    setPan({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                  className={`ios-press inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ${
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                      : "bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Network className="h-3.5 w-3.5" />
                  <span className="max-w-[180px] truncate">{m.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Whiteboard Canvas */}
      {activeMap ? (
        <div className="ios-card overflow-hidden">
          {/* Board toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-bold text-[var(--text-primary)]">
                {activeMap.title}
              </p>
              <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                {activeMap.sourceLabel} · Glisse les nœuds ou le fond pour organiser
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddChildNode}
                className="ios-press inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 text-[12px] font-semibold text-[var(--accent)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Branche</span>
              </button>

              <div className="flex items-center gap-0.5 rounded-full bg-[var(--bg-surface-secondary)] p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  aria-label="Dézoomer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-bold tabular-nums text-[var(--text-secondary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))))
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  aria-label="Zoomer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                  title="Recentrer"
                  aria-label="Recentrer le tableau"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportSvg}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                title="Exporter la carte mentale en SVG"
                aria-label="Exporter en SVG"
              >
                <Download className="h-3.5 w-3.5" />
              </button>

              {mindMaps.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteMindMap(activeMap.id)}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[#FF3B30]/10 text-[#FF3B30]"
                  title="Supprimer cette carte mentale"
                  aria-label="Supprimer cette carte mentale"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Whiteboard surface with dot grid */}
          <div
            onPointerDown={handlePointerDownCanvas}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative h-[440px] w-full cursor-grab touch-none overflow-hidden bg-[var(--bg-surface-secondary)]/55 active:cursor-grabbing sm:h-[500px]"
            style={{
              backgroundImage:
                "radial-gradient(circle, var(--border-strong) 1.15px, transparent 1.15px)",
              backgroundSize: "22px 22px",
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 origin-center"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "420px 260px",
              }}
            >
              {/* Curved Connectors */}
              <svg
                className="overflow-visible"
                width="900"
                height="560"
                viewBox="0 0 900 560"
              >
                {graph.edges.map((edge) => {
                  const mx = (edge.from.x + edge.to.x) / 2;
                  const d = `M ${edge.from.x} ${edge.from.y} C ${mx} ${edge.from.y}, ${mx} ${edge.to.y}, ${edge.to.x} ${edge.to.y}`;
                  return (
                    <path
                      key={edge.id}
                      d={d}
                      fill="none"
                      stroke={edge.to.color}
                      strokeWidth="3"
                      strokeOpacity="0.52"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              {/* Draggable Nodes */}
              {graph.nodes.map(({ node, depth }) => {
                const isRoot = depth === 0;
                const isSelected = node.id === selectedNodeId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onPointerDown={(e) => handlePointerDownNode(e, node)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 select-none rounded-2xl px-3.5 py-2 text-center shadow-sm transition-shadow ${
                      isRoot
                        ? "max-w-[230px] text-[13.5px] font-bold text-white shadow-md"
                        : "max-w-[190px] border-2 bg-[var(--bg-surface)] text-[12.5px] font-semibold text-[var(--text-primary)]"
                    } ${isSelected ? "ring-4 ring-[var(--accent)]/35 z-20" : "z-10"}`}
                    style={{
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      backgroundColor: isRoot ? node.color : undefined,
                      borderColor: isRoot ? "transparent" : node.color,
                    }}
                  >
                    <span className="line-clamp-2 leading-snug">
                      {node.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Node Inspector Bar */}
          {selectedNode && (
            <div className="animate-fade-in flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="text"
                  value={editingLabel}
                  onChange={(e) => handleCommitNodeLabel(e.target.value)}
                  className="h-9 min-w-[160px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  aria-label="Texte du nœud"
                />
                <button
                  type="button"
                  onClick={handleAddChildNode}
                  className="ios-press inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Sous-idée</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {FOLDER_COLORS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleChangeNodeColor(c)}
                      className={`h-6 w-6 rounded-full ${
                        selectedNode.color === c
                          ? "ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]"
                          : "opacity-80"
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Couleur ${c}`}
                    />
                  ))}
                </div>

                {selectedNode.id !== activeMap.root.id && (
                  <button
                    type="button"
                    onClick={handleDeleteSelectedNode}
                    className="ios-press flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF3B30]/12 text-[#FF3B30]"
                    aria-label="Supprimer ce nœud"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
