import { COLORS } from './constants.js';

/**
 * Convert AI processed data to mindmap node/edge structure for rendering
 */
export function buildMindmapData(processedData, whiteboardTitle, options = {}) {
  if (!processedData) return null;

  const colorMode = options.colorMode || 'category';
  const nodes = [];
  const edges = [];
  let nodeId = 0;

  const nextId = () => `n${++nodeId}`;

  // Root node
  const rootId = nextId();
  nodes.push({
    id: rootId,
    label: processedData.title || whiteboardTitle || 'Ideas',
    type: 'root',
    level: 0,
    color: COLORS.ROOT,
    size: 48,
  });

  // Category nodes
  (processedData.categories || []).forEach((cat, catIdx) => {
    const catId = cat.id || `cat_${catIdx + 1}`;
    const catColor = cat.color || COLORS.CATEGORIES[catIdx % COLORS.CATEGORIES.length];

    nodes.push({
      id: catId,
      label: cat.name,
      description: cat.description,
      type: 'category',
      level: 1,
      color: catColor,
      size: 36,
      categoryIndex: catIdx,
    });

    edges.push({
      id: `e_${rootId}_${catId}`,
      source: rootId,
      target: catId,
      weight: 2,
      color: catColor,
    });

    // Idea nodes
    (cat.ideas || []).forEach((idea, ideaIdx) => {
      const ideaId = idea.id || nextId();
      const ideaText = idea.expanded || idea.original || 'Idea';
      const priorityColor = getPriorityColor(idea.priority);
      const ideaColor = colorMode === 'priority' ? lightenColor(priorityColor, 0.82) : lightenColor(catColor, 0.35);
      const ideaTextColor = colorMode === 'priority' ? priorityColor : catColor;

      nodes.push({
        id: ideaId,
        label: ideaText,
        fullText: ideaText,
        original: idea.original,
        tags: idea.tags || [],
        priority: idea.priority || 'medium',
        nextSteps: idea.nextSteps || [],
        type: 'idea',
        level: 2,
        color: ideaColor,
        textColor: ideaTextColor,
        size: getPrioritySize(idea.priority),
        categoryId: catId,
      });

      edges.push({
        id: `e_${catId}_${ideaId}`,
        source: catId,
        target: ideaId,
        weight: 1,
        color: lightenColor(catColor, 0.5),
      });

      // Sub-idea nodes from nextSteps (optional, max 2)
      if (idea.nextSteps?.length > 0 && idea.nextSteps.length <= 3) {
        idea.nextSteps.slice(0, 2).forEach((step, stepIdx) => {
          const stepId = nextId();
          nodes.push({
            id: stepId,
            label: step,
            fullText: step,
            type: 'action',
            level: 3,
            color: COLORS.ACTION.fill,
            textColor: COLORS.ACTION.text,
            size: 22,
          });

          edges.push({
            id: `e_${ideaId}_${stepId}`,
            source: ideaId,
            target: stepId,
            weight: 0.5,
            color: COLORS.ACTION.edge,
            dashed: true,
          });
        });
      }
    });
  });

  // Add relationship edges (cross-category)
  if (processedData.relationships?.length) {
    processedData.relationships.forEach((rel, idx) => {
      const sourceNode = nodes.find((n) => n.id === rel.from);
      const targetNode = nodes.find((n) => n.id === rel.to);
      if (sourceNode && targetNode) {
        edges.push({
          id: `rel_${idx}`,
          source: rel.from,
          target: rel.to,
          weight: 0.5,
          color: COLORS.ACTION.relationship,
          dashed: true,
          label: rel.connection || undefined,
          isRelationship: true,
        });
      }
    });
  }

  return { nodes, edges };
}

function getPrioritySize(priority) {
  switch (priority) {
    case 'high': return 32;
    case 'medium': return 28;
    case 'low': return 24;
    default: return 28;
  }
}

function getPriorityColor(priority) {
  switch (priority) {
    case 'high': return COLORS.PRIORITY.high;
    case 'medium': return COLORS.PRIORITY.medium;
    case 'low': return COLORS.PRIORITY.low;
    default: return COLORS.PRIORITY.default;
  }
}

function lightenColor(hex, amount) {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round((num >> 16) + (255 - (num >> 16)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 0xff) + (255 - ((num >> 8) & 0xff)) * amount));
  const b = Math.min(255, Math.round((num & 0xff) + (255 - (num & 0xff)) * amount));
  return `rgb(${r}, ${g}, ${b})`;
}
