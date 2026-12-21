/** Return corner classes for the first and last item in a flat list. */
export const getListEdgeRounding = (index: number, itemCount: number) =>
  `${index === 0 ? 'rounded-t-2xl' : ''} ${index === itemCount - 1 ? 'rounded-b-2xl' : ''}`;
