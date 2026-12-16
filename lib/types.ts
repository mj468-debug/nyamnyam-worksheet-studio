export type WorksheetBlock = {
  type: "paragraph" | "question" | "writing" | "checklist" | "table" | "callout";
  title?: string;
  text?: string;
  lines?: number;
  items?: string[];
  rows?: string[][];
};

export type WorksheetPlan = {
  title: string;
  subtitle: string;
  blocks: WorksheetBlock[];
  closing?: string;
};
