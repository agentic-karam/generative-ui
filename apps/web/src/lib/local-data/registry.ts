type Purge = () => Promise<void> | void;

const purges = new Set<Purge>();

/** Everything kept on this device registers how to remove itself, so signing out can leave nothing behind. */
export function registerLocalData(purge: Purge): void {
  purges.add(purge);
}

export async function purgeLocalData(): Promise<void> {
  await Promise.allSettled([...purges].map((purge) => purge()));
}
