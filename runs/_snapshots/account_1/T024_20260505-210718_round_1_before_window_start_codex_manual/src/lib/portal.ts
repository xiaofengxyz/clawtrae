export type PortalState = {
  tickets: number;
  disputes: number;
};

export function summarizePortalState(state: PortalState) {
  return {
    label: `${state.tickets} tickets, ${state.disputes} disputes`,
    hasWork: state.tickets + state.disputes > 0,
  };
}
