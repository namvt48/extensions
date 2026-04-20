/**
 * Generate Obsidian-compatible Markdown from whiteboard data
 */
export function generateMarkdown(whiteboard) {
  const now = new Date().toISOString();
  const { title, rawIdeas, processedData } = whiteboard;

  let md = `---
type: whiteboard
id: ${whiteboard.id}
title: ${title || 'Untitled'}
createdAt: ${whiteboard.createdAt || now}
updatedAt: ${now}
tags: [whiteboard, ideas, brainstorm]
---

# ${title || 'Untitled'}

## Raw Ideas (Original Input)

${rawIdeas || '_No raw ideas_'}

`;

  if (processedData) {
    md += `## Summary\n\n${processedData.summary || ''}\n\n`;

    if (processedData.insights?.length) {
      md += `## Key Insights\n\n`;
      processedData.insights.forEach((insight) => {
        md += `- ${insight}\n`;
      });
      md += '\n';
    }

    if (processedData.categories?.length) {
      md += `## Organized Ideas\n\n`;
      processedData.categories.forEach((cat) => {
        md += `### ${cat.name}\n\n`;
        if (cat.description) md += `> ${cat.description}\n\n`;

        (cat.ideas || []).forEach((idea) => {
          md += `#### ${idea.expanded || idea.original}\n\n`;
          md += `- **Original:** ${idea.original}\n`;
          md += `- **Priority:** ${idea.priority || 'medium'}\n`;

          if (idea.tags?.length) {
            md += `- **Tags:** ${idea.tags.map((t) => `\`${t}\``).join(', ')}\n`;
          }

          if (idea.nextSteps?.length) {
            md += `- **Next Steps:**\n`;
            idea.nextSteps.forEach((step) => {
              md += `  - [ ] ${step}\n`;
            });
          }

          md += '\n';
        });
      });
    }

    if (processedData.relationships?.length) {
      md += `## Relationships\n\n`;
      processedData.relationships.forEach((rel) => {
        md += `- ${rel.from} → ${rel.to}: ${rel.connection}\n`;
      });
      md += '\n';
    }
  }

  md += `---\n*Synced from AI Whiteboard Extension - ${now}*\n`;
  return md;
}

/**
 * Generate JSON export
 */
export function generateJSON(whiteboard) {
  return JSON.stringify(
    {
      id: whiteboard.id,
      title: whiteboard.title,
      rawIdeas: whiteboard.rawIdeas,
      processedData: whiteboard.processedData,
      mindmap: whiteboard.mindmap,
      createdAt: whiteboard.createdAt,
      updatedAt: whiteboard.updatedAt,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    },
    null,
    2
  );
}

/**
 * Generate plain text summary
 */
export function generateTextSummary(whiteboard) {
  if (!whiteboard.processedData) return whiteboard.rawIdeas || '';

  const { processedData } = whiteboard;
  let text = `${whiteboard.title || 'Untitled'}\n${'='.repeat(40)}\n\n`;

  if (processedData.summary) {
    text += `Summary:\n${processedData.summary}\n\n`;
  }

  (processedData.categories || []).forEach((cat) => {
    text += `[ ${cat.name} ]\n`;
    (cat.ideas || []).forEach((idea) => {
      text += `  • ${idea.expanded || idea.original}\n`;
    });
    text += '\n';
  });

  return text;
}
