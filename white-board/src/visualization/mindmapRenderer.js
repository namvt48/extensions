/**
 * Custom SVG Mindmap Renderer (no external dependencies)
 * Supports: balanced two-sided tree layout, pan/zoom, and collapse/expand.
 */

import { COLORS } from '../utils/constants.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const VERTICAL_GAP = 30;
const ROOT_BRANCH_GAP = 120;
const BRANCH_GAP = 104;

export class MindmapRenderer {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.nodes = [];
    this.edges = [];
    this.svg = null;
    this.g = null;
    this.width = 0;
    this.height = 0;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.lastPanPos = null;
    this.collapsedNodes = new Set();
    this.selectedNode = null;
    this.onNodeClick = null;
    this.onViewChange = null;
    this.boundSvg = null;
    this.boundGraph = null;
    this.childrenMap = new Map();
    this.nodeMap = new Map();
    this.suspendViewEvents = false;

    this.handleMouseDown = (e) => {
      if (e.target === this.svg || e.target === this.g) {
        this.isPanning = true;
        this.lastPanPos = { x: e.clientX, y: e.clientY };
        if (this.svg) this.svg.style.cursor = 'grabbing';
      }
    };

    this.handleMouseMove = (e) => {
      if (!this.isPanning || !this.g || !this.lastPanPos) return;
      const dx = e.clientX - this.lastPanPos.x;
      const dy = e.clientY - this.lastPanPos.y;
      this.panX += dx;
      this.panY += dy;
      this.lastPanPos = { x: e.clientX, y: e.clientY };
      this.applyTransform();
    };

    this.handleMouseUp = () => {
      this.isPanning = false;
      this.lastPanPos = null;
      if (this.svg) this.svg.style.cursor = 'grab';
    };

    this.handleWheel = (e) => {
      if (!this.svg || !this.g) return;
      e.preventDefault();

      const scaleFactor = e.deltaY > 0 ? 0.9 : 1.1;
      const nextZoom = clamp(this.zoom * scaleFactor, MIN_ZOOM, MAX_ZOOM);
      const zoomRatio = nextZoom / this.zoom;

      const rect = this.svg.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      this.panX = mouseX - (mouseX - this.panX) * zoomRatio;
      this.panY = mouseY - (mouseY - this.panY) * zoomRatio;
      this.zoom = nextZoom;
      this.applyTransform();
    };

    this.handleNodeClick = (e) => {
      const nodeEl = e.target.closest('.node');
      if (!nodeEl) return;

      const nodeId = nodeEl.dataset.nodeId;
      const node = this.nodeMap.get(nodeId);
      if (!node) return;

      if (this.isExpandable(node)) {
        if (this.collapsedNodes.has(nodeId)) {
          this.collapsedNodes.delete(nodeId);
        } else {
          this.collapsedNodes.add(nodeId);
        }
        this.computeLayout();
      }

      this.selectedNode = nodeId;
      this.render();

      if (this.onNodeClick) {
        this.onNodeClick(node);
      }
    };

    this.handleMouseOver = (e) => {
      const nodeEl = e.target.closest('.node');
      if (!nodeEl) return;
      nodeEl.style.filter = 'brightness(1.04)';
    };

    this.handleMouseOut = (e) => {
      const nodeEl = e.target.closest('.node');
      if (!nodeEl) return;
      nodeEl.style.filter = '';
    };
  }

  init(nodes, edges, viewState = null) {
    this.nodes = nodes || [];
    this.edges = edges || [];
    this.nodeMap = new Map(this.nodes.map((node) => [node.id, node]));
    const persistedCollapsed = Array.isArray(viewState?.collapsedNodeIds) ? viewState.collapsedNodeIds : [];
    this.collapsedNodes = new Set(persistedCollapsed);
    this.width = this.container.clientWidth || 800;
    this.height = this.container.clientHeight || 500;
    this.suspendViewEvents = true;

    this.container.innerHTML = '';
    this.createSVG();
    this.computeLayout();
    if (viewState && Number.isFinite(viewState.zoom) && Number.isFinite(viewState.panX) && Number.isFinite(viewState.panY)) {
      this.zoom = clamp(viewState.zoom, MIN_ZOOM, MAX_ZOOM);
      this.panX = viewState.panX;
      this.panY = viewState.panY;
      this.applyTransform();
    }
    this.render();
    this.setupInteractions();
    this.suspendViewEvents = false;
  }

  createSVG() {
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('width', '100%');
    this.svg.setAttribute('height', '100%');
    this.svg.style.cursor = 'grab';

    const defs = document.createElementNS(SVG_NS, 'defs');
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'shadow');
    filter.setAttribute('x', '-20%');
    filter.setAttribute('y', '-20%');
    filter.setAttribute('width', '140%');
    filter.setAttribute('height', '140%');

    const feDropShadow = document.createElementNS(SVG_NS, 'feDropShadow');
    feDropShadow.setAttribute('dx', '0');
    feDropShadow.setAttribute('dy', '3');
    feDropShadow.setAttribute('stdDeviation', '4');
    feDropShadow.setAttribute('flood-color', cssVar('--mindmap-shadow', 'rgba(15, 23, 42, 0.18)'));
    filter.appendChild(feDropShadow);
    defs.appendChild(filter);
    this.svg.appendChild(defs);

    this.g = document.createElementNS(SVG_NS, 'g');
    this.svg.appendChild(this.g);
    this.container.appendChild(this.svg);
  }

  buildChildrenMap() {
    const children = new Map();
    this.nodes.forEach((node) => children.set(node.id, []));
    this.edges.forEach((edge) => {
      if (!edge.isRelationship && children.has(edge.source)) {
        children.get(edge.source).push(edge.target);
      }
    });
    this.childrenMap = children;
  }

  computeLayout() {
    if (!this.nodes.length) return;

    this.buildChildrenMap();
    this.nodes.forEach((node) => {
      node.visible = false;
      this.measureNode(node);
    });

    const root = this.nodes.find((node) => node.type === 'root');
    if (!root) return;

    const subtreeHeights = new Map();
    const computeSubtreeHeight = (nodeId) => {
      const node = this.nodeMap.get(nodeId);
      if (!node) return 0;

      const children = this.getVisibleChildren(nodeId);
      if (!children.length) {
        subtreeHeights.set(nodeId, node.height);
        return node.height;
      }

      const childrenHeight = children
        .map((childId) => computeSubtreeHeight(childId))
        .reduce((sum, value) => sum + value, 0);

      const totalChildrenHeight = childrenHeight + VERTICAL_GAP * Math.max(children.length - 1, 0);
      const height = Math.max(node.height, totalChildrenHeight);
      subtreeHeights.set(nodeId, height);
      return height;
    };

    computeSubtreeHeight(root.id);

    root.visible = true;
    root.x = this.width / 2;
    root.y = this.height / 2;
    root.side = 0;

    const rootChildren = this.getVisibleChildren(root.id).map((childId) => ({
      id: childId,
      height: subtreeHeights.get(childId) || this.nodeMap.get(childId)?.height || 0,
    }));

    const leftChildren = [];
    const rightChildren = [];
    let leftHeight = 0;
    let rightHeight = 0;

    rootChildren.forEach((entry) => {
      if (leftHeight <= rightHeight) {
        leftChildren.push(entry);
        leftHeight += entry.height;
      } else {
        rightChildren.push(entry);
        rightHeight += entry.height;
      }
    });

    this.layoutBranchGroup(root, leftChildren, -1, subtreeHeights);
    this.layoutBranchGroup(root, rightChildren, 1, subtreeHeights);

    this.fitToScreen();
  }

  layoutBranchGroup(root, entries, side, subtreeHeights) {
    if (!entries.length) return;
    const totalHeight = entries.reduce((sum, entry) => sum + entry.height, 0) + VERTICAL_GAP * Math.max(entries.length - 1, 0);
    let cursorY = root.y - totalHeight / 2;

    entries.forEach((entry) => {
      const child = this.nodeMap.get(entry.id);
      if (!child) return;

      const childY = cursorY + entry.height / 2;
      const childX = root.x + side * (root.width / 2 + ROOT_BRANCH_GAP + child.width / 2);
      this.assignSubtree(entry.id, childX, childY, side, subtreeHeights);
      cursorY += entry.height + VERTICAL_GAP;
    });
  }

  assignSubtree(nodeId, x, y, side, subtreeHeights) {
    const node = this.nodeMap.get(nodeId);
    if (!node) return;

    node.visible = true;
    node.x = x;
    node.y = y;
    node.side = side;

    const children = this.getVisibleChildren(nodeId);
    if (!children.length) return;

    const totalHeight = children
      .map((childId) => subtreeHeights.get(childId) || this.nodeMap.get(childId)?.height || 0)
      .reduce((sum, value) => sum + value, 0)
      + VERTICAL_GAP * Math.max(children.length - 1, 0);

    let cursorY = y - totalHeight / 2;

    children.forEach((childId) => {
      const child = this.nodeMap.get(childId);
      if (!child) return;

      const childHeight = subtreeHeights.get(childId) || child.height;
      const childY = cursorY + childHeight / 2;
      const childX = x + side * (node.width / 2 + BRANCH_GAP + child.width / 2);
      this.assignSubtree(childId, childX, childY, side, subtreeHeights);
      cursorY += childHeight + VERTICAL_GAP;
    });
  }

  measureNode(node) {
    const fontSize = node.type === 'root' ? 16 : node.type === 'category' ? 13 : node.type === 'action' ? 11 : 12;
    const lineHeight = Math.round(fontSize * 1.35);
    const maxChars = node.type === 'root' ? 20 : node.type === 'category' ? 18 : node.type === 'action' ? 24 : 28;
    const paddingX = node.type === 'root' ? 24 : node.type === 'category' ? 20 : 16;
    const paddingY = node.type === 'root' ? 16 : 12;
    const indicatorWidth = this.isExpandable(node) ? 18 : 0;
    const lines = wrapText(node.label || '', maxChars);
    const widestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);
    const charWidth = fontSize * 0.58;

    node.fontSize = fontSize;
    node.lineHeight = lineHeight;
    node.lines = lines;
    node.width = Math.max(
      node.type === 'root' ? 156 : node.type === 'category' ? 132 : 140,
      Math.min(360, widestLine * charWidth + paddingX * 2 + indicatorWidth)
    );
    node.height = Math.max(
      node.type === 'root' ? 58 : node.type === 'category' ? 48 : 44,
      lines.length * lineHeight + paddingY * 2
    );
  }

  getVisibleChildren(nodeId) {
    if (this.collapsedNodes.has(nodeId)) return [];
    return this.childrenMap.get(nodeId) || [];
  }

  hasChildren(nodeId) {
    return (this.childrenMap.get(nodeId) || []).length > 0;
  }

  isExpandable(node) {
    return node && node.type !== 'root' && this.hasChildren(node.id);
  }

  applyTransform() {
    if (!this.g) return;
    this.g.setAttribute('transform', `translate(${this.panX},${this.panY}) scale(${this.zoom})`);
    if (!this.suspendViewEvents && this.onViewChange) {
      this.onViewChange(this.getViewState());
    }
  }

  render() {
    if (!this.g) return;
    this.g.innerHTML = '';
    this.applyTransform();
    this.renderEdges();
    this.renderNodes();
  }

  renderEdges() {
    const edgeGroup = document.createElementNS(SVG_NS, 'g');
    edgeGroup.setAttribute('class', 'edges');

    this.edges.forEach((edge) => {
      const sourceNode = this.nodeMap.get(edge.source);
      const targetNode = this.nodeMap.get(edge.target);
      if (!sourceNode?.visible || !targetNode?.visible) return;

      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', this.computeCurvedPath(sourceNode, targetNode));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', edge.color || cssVar('--border-color', COLORS.NEUTRAL.edge));
      path.setAttribute('stroke-width', edge.isRelationship ? '1.2' : String(edge.weight || 1.6));
      path.setAttribute('opacity', edge.isRelationship ? '0.45' : '0.8');
      path.setAttribute('stroke-linecap', 'round');

      if (edge.dashed || edge.isRelationship) {
        path.setAttribute('stroke-dasharray', edge.isRelationship ? '6,5' : '5,4');
      }

      edgeGroup.appendChild(path);
    });

    this.g.appendChild(edgeGroup);
  }

  computeCurvedPath(source, target) {
    const direction = target.x >= source.x ? 1 : -1;
    const sourceX = source.x + direction * source.width / 2;
    const targetX = target.x - direction * target.width / 2;
    const sourceY = source.y;
    const targetY = target.y;
    const distance = Math.max(Math.abs(targetX - sourceX), 48);
    const bend = Math.min(180, Math.max(54, distance * 0.42));

    return `M ${sourceX} ${sourceY} C ${sourceX + direction * bend} ${sourceY}, ${targetX - direction * bend} ${targetY}, ${targetX} ${targetY}`;
  }

  renderNodes() {
    const nodeGroup = document.createElementNS(SVG_NS, 'g');
    nodeGroup.setAttribute('class', 'nodes');

    this.nodes
      .filter((node) => node.visible)
      .forEach((node) => {
        const nodeEl = document.createElementNS(SVG_NS, 'g');
        nodeEl.setAttribute('class', `node node-${node.type}`);
        nodeEl.setAttribute('transform', `translate(${node.x},${node.y})`);
        nodeEl.dataset.nodeId = node.id;
        nodeEl.style.cursor = 'pointer';

        const isSelected = this.selectedNode === node.id;
        const shape = document.createElementNS(SVG_NS, 'rect');
        shape.setAttribute('x', String(-node.width / 2));
        shape.setAttribute('y', String(-node.height / 2));
        shape.setAttribute('width', String(node.width));
        shape.setAttribute('height', String(node.height));
        shape.setAttribute('rx', node.type === 'root' ? '18' : node.type === 'category' ? '16' : '14');
        shape.setAttribute('fill', getNodeFill(node));
        shape.setAttribute('stroke', getNodeStroke(node, isSelected));
        shape.setAttribute('stroke-width', isSelected ? '2.8' : node.type === 'idea' ? '1.4' : '1.2');
        if (node.type === 'root' || node.type === 'category') {
          shape.setAttribute('filter', 'url(#shadow)');
        }
        nodeEl.appendChild(shape);

        if (node.type === 'idea' && node.priority) {
          const dot = document.createElementNS(SVG_NS, 'circle');
          dot.setAttribute('cx', String(-node.width / 2 + 10));
          dot.setAttribute('cy', String(-node.height / 2 + 10));
          dot.setAttribute('r', '4');
          dot.setAttribute('fill', COLORS.PRIORITY[node.priority] || COLORS.PRIORITY.default);
          nodeEl.appendChild(dot);
        }

        if (this.isExpandable(node)) {
          const collapsed = this.collapsedNodes.has(node.id);
          const badge = document.createElementNS(SVG_NS, 'circle');
          badge.setAttribute('cx', String(node.width / 2 - 12));
          badge.setAttribute('cy', String(-node.height / 2 + 12));
          badge.setAttribute('r', '8');
          badge.setAttribute('fill', collapsed ? cssVar('--bg-card', '#ffffff') : 'rgba(255,255,255,0.16)');
          badge.setAttribute('stroke', collapsed ? getNodeStroke(node, false) : cssVar('--bg-card', '#ffffff'));
          badge.setAttribute('stroke-width', '1.2');
          nodeEl.appendChild(badge);

          const badgeText = document.createElementNS(SVG_NS, 'text');
          badgeText.setAttribute('x', String(node.width / 2 - 12));
          badgeText.setAttribute('y', String(-node.height / 2 + 12));
          badgeText.setAttribute('text-anchor', 'middle');
          badgeText.setAttribute('dominant-baseline', 'central');
          badgeText.setAttribute('font-size', '10');
          badgeText.setAttribute('font-weight', '700');
          badgeText.setAttribute('fill', collapsed ? getNodeStroke(node, false) : cssVar('--bg-card', '#ffffff'));
          badgeText.setAttribute('pointer-events', 'none');
          badgeText.textContent = collapsed ? '+' : '−';
          nodeEl.appendChild(badgeText);
        }

        const textEl = document.createElementNS(SVG_NS, 'text');
        textEl.setAttribute('text-anchor', 'middle');
        textEl.setAttribute('fill', getTextColor(node));
        textEl.setAttribute('font-family', "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif");
        textEl.setAttribute('font-size', String(node.fontSize));
        textEl.setAttribute('font-weight', node.type === 'root' || node.type === 'category' ? '600' : '500');
        textEl.setAttribute('pointer-events', 'none');

        const totalTextHeight = (node.lines.length - 1) * node.lineHeight;
        node.lines.forEach((line, index) => {
          const tspan = document.createElementNS(SVG_NS, 'tspan');
          tspan.setAttribute('x', '0');
          tspan.setAttribute('y', String(-totalTextHeight / 2 + index * node.lineHeight + node.fontSize * 0.35));
          tspan.textContent = line;
          textEl.appendChild(tspan);
        });

        nodeEl.appendChild(textEl);
        nodeGroup.appendChild(nodeEl);
      });

    this.g.appendChild(nodeGroup);
  }

  fitToScreen() {
    const visibleNodes = this.nodes.filter((node) => node.visible);
    if (!visibleNodes.length) return;

    const minX = Math.min(...visibleNodes.map((node) => node.x - node.width / 2));
    const maxX = Math.max(...visibleNodes.map((node) => node.x + node.width / 2));
    const minY = Math.min(...visibleNodes.map((node) => node.y - node.height / 2));
    const maxY = Math.max(...visibleNodes.map((node) => node.y + node.height / 2));

    const padding = 70;
    const layoutW = Math.max(maxX - minX + padding * 2, 1);
    const layoutH = Math.max(maxY - minY + padding * 2, 1);

    const scaleX = this.width / layoutW;
    const scaleY = this.height / layoutH;
    this.zoom = Math.min(scaleX, scaleY, 1.18);
    this.panX = (this.width - layoutW * this.zoom) / 2 - (minX - padding) * this.zoom;
    this.panY = (this.height - layoutH * this.zoom) / 2 - (minY - padding) * this.zoom;
    this.applyTransform();
  }

  getViewState() {
    return {
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      collapsedNodeIds: [...this.collapsedNodes],
    };
  }

  focusNode(nodeId) {
    const node = this.nodeMap.get(nodeId);
    if (!node?.visible) return;
    this.selectedNode = nodeId;
    this.panX = this.width / 2 - node.x * this.zoom;
    this.panY = this.height / 2 - node.y * this.zoom;
    this.applyTransform();
    this.render();
  }

  setupInteractions() {
    this.teardownInteractions();
    if (!this.svg || !this.g) return;

    this.svg.addEventListener('mousedown', this.handleMouseDown);
    this.svg.addEventListener('wheel', this.handleWheel, { passive: false });
    this.g.addEventListener('click', this.handleNodeClick);
    this.g.addEventListener('mouseover', this.handleMouseOver);
    this.g.addEventListener('mouseout', this.handleMouseOut);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);

    this.boundSvg = this.svg;
    this.boundGraph = this.g;
  }

  teardownInteractions() {
    if (this.boundSvg) {
      this.boundSvg.removeEventListener('mousedown', this.handleMouseDown);
      this.boundSvg.removeEventListener('wheel', this.handleWheel);
    }
    if (this.boundGraph) {
      this.boundGraph.removeEventListener('click', this.handleNodeClick);
      this.boundGraph.removeEventListener('mouseover', this.handleMouseOver);
      this.boundGraph.removeEventListener('mouseout', this.handleMouseOut);
    }

    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.boundSvg = null;
    this.boundGraph = null;
  }

  exportAsSVG() {
    const svgEl = this.svg.cloneNode(true);
    svgEl.setAttribute('xmlns', SVG_NS);
    return new XMLSerializer().serializeToString(svgEl);
  }

  exportAsPNG() {
    return new Promise((resolve) => {
      const svgData = this.exportAsSVG();
      const canvas = document.createElement('canvas');
      canvas.width = this.width * 2;
      canvas.height = this.height * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);

      const img = new Image();
      const blob = new Blob([svgData], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);

      img.onload = () => {
        ctx.fillStyle = cssVar('--bg-primary', '#ffffff');
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, this.width, this.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = url;
    });
  }

  destroy() {
    this.teardownInteractions();
    this.isPanning = false;
    this.lastPanPos = null;
    this.svg = null;
    this.g = null;
    this.childrenMap = new Map();
    this.nodeMap = new Map();
    this.container.innerHTML = '';
  }
}

function getNodeFill(node) {
  if (node.type === 'root') return node.color || COLORS.ROOT;
  if (node.type === 'category') return node.color || COLORS.CATEGORIES[1];
  if (node.type === 'action') return node.color || cssVar('--bg-secondary', COLORS.ACTION.fill);
  return node.color || cssVar('--accent-light', COLORS.NEUTRAL.nodeFill);
}

function getNodeStroke(node, isSelected) {
  if (isSelected) return cssVar('--bg-card', '#ffffff');
  if (node.type === 'root') return 'rgba(255,255,255,0.45)';
  if (node.type === 'category') return 'rgba(255,255,255,0.35)';
  return node.textColor || cssVar('--border-color', COLORS.NEUTRAL.edge);
}

function getTextColor(node) {
  if (node.type === 'root' || node.type === 'category') return cssVar('--text-on-accent', '#ffffff');
  return node.textColor || cssVar('--text-primary', COLORS.NEUTRAL.text);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function wrapText(text, maxCharsPerLine) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [''];

  const words = cleaned.split(' ');
  const lines = [];
  let current = '';

  words.forEach((word) => {
    if (word.length > maxCharsPerLine) {
      if (current) {
        lines.push(current);
        current = '';
      }
      chunkLongWord(word, maxCharsPerLine).forEach((chunk) => lines.push(chunk));
      return;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  });

  if (current) lines.push(current);
  return lines;
}

function chunkLongWord(word, size) {
  const parts = [];
  for (let index = 0; index < word.length; index += size) {
    parts.push(word.slice(index, index + size));
  }
  return parts;
}
