/** Run one read and hand back its error instead of throwing, so a brief that
 *  joins several sources can say which ones it could not read. */
export async function attempt<T>(read: () => Promise<T>): Promise<T | Error> {
  try {
    return await read();
  } catch (error) {
    return error instanceof Error ? error : new Error("Could not read it.");
  }
}
