// Content published before a field was added does not have it. This fills those gaps from the starting content.
export function fillGaps(content, starting) {
  const photoOf = (machine, model) => starting.machines.find(m => m.id === machine.id)?.models.find(d => d.name === model.name)?.img ?? '';
  return {
    ...content,
    home: { ...starting.home, ...content.home },
    machines: content.machines.map(m => ({ ...m, models: m.models.map(d => ({ ...d, img: d.img ?? photoOf(m, d) })) })),
  };
}
