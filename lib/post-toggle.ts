type Row = Record<string, any>;

// Change only this member's selection; retain unrelated concurrent edits.
export function setPostToggle(records: Row[], kind: string, owner: string, post: string, selection: Row | null): Row[] {
  const matches = (row: Row) => row.kind === kind && row.owner === owner && row.post === post;
  const wasSelected = records.some(matches);
  const delta = Number(!!selection) - Number(wasSelected);
  const next = records.filter(row => !matches(row)).map(row =>
    kind === 'reaction' && row.kind === 'post' && row.id === post
      ? {...row, like_count: Math.max(0, Number(row.like_count || 0) + delta)}
      : row
  );
  if (selection) next.push(selection);
  return next;
}
